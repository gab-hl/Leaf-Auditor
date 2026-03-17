import { uiHtml } from './ui-inline';
import { runAudit } from './audit/runAudit';
import type { AuditResult, LeafIndexCache, LeafIndexMeta } from './shared/types';
import type { FixSuggestion } from './fix/types';
import { applyFixSuggestion } from './fix/applyFix';
import { suggestNearestColorVariable } from './fix/colorProximity';
import { suggestNearestSpacingVariable } from './fix/spacingProximity';
import { getLeafIndexMeta as getLeafIndexMetaFromRest, refreshLeafIndex as refreshLeafIndexFromRest } from './rest/leafIndex';

const UI_W = 520;
const UI_H = 640;

const STORAGE_TOKEN_KEY = 'leafAuditor.figmaPat';
const STORAGE_LEAF_INDEX_KEY = 'leafAuditor.leafIndexCache.v1';

type LeafRegistry = {
  webComponentsFileKey?: string;
  mobileComponentsFileKey?: string;
  tokensFileKey: string;
  assetsFileKey: string;
  componentDocBaseUrl?: string;
};

// TODO: confirm actual file keys (some URLs provided repeat Leaf-Design-Tokens)
const LEAF: LeafRegistry = {
  // Using the file key found in your figma-metrics reference README as a default.
  tokensFileKey: 'xWbrD1zk78k5t5CUJ8A9ls',
  mobileComponentsFileKey: 'vQbp3rwFU2lhKbuun2Rp8T',
  assetsFileKey: 'Q6C1PB09TVRjnBhAZ7j0dt',
  componentDocBaseUrl: undefined,
};

let lastAudit: AuditResult | null = null;
const suggestionsByIssueId = new Map<string, FixSuggestion>();

function isWithinScope(node: BaseNode | null): node is SceneNode {
  return !!node && (node as SceneNode).type != null;
}

function getAuditScope(): { scope: { label: string; hint?: string }; roots: SceneNode[] } {
  const sel = figma.currentPage.selection;
  if (sel && sel.length > 0) {
    return {
      scope: { label: 'Selection', hint: `${sel.length} item(s)` },
      roots: [...sel],
    };
  }
  return {
    scope: { label: 'Current page', hint: figma.currentPage.name },
    roots: figma.currentPage.children as SceneNode[],
  };
}

async function getSavedToken(): Promise<string | null> {
  const val = await figma.clientStorage.getAsync(STORAGE_TOKEN_KEY);
  return typeof val === 'string' && val.trim() ? val.trim() : null;
}

async function setSavedToken(token: string) {
  await figma.clientStorage.setAsync(STORAGE_TOKEN_KEY, token);
}

async function clearSavedToken() {
  await figma.clientStorage.setAsync(STORAGE_TOKEN_KEY, '');
}

async function getLeafIndexMeta(): Promise<LeafIndexMeta> {
  const token = await getSavedToken();
  return await getLeafIndexMetaFromRest({ token, storageKey: STORAGE_LEAF_INDEX_KEY });
}

function respond(type: string, payload: unknown) {
  figma.ui.postMessage({ type, payload });
}

async function handleMessage(msg: { type: string; payload?: unknown }) {
  try {
    const payload = (msg.payload && typeof msg.payload === 'object') ? (msg.payload as Record<string, unknown>) : {};
    if (msg.type === 'ui:ready') {
      const meta = await getLeafIndexMeta();
      respond('leaf:meta', meta);
      return;
    }

    if (msg.type === 'token:set') {
      const token = String(payload.token || '').trim();
      if (!token) throw new Error('Token is empty');
      await setSavedToken(token);
      const meta = await getLeafIndexMeta();
      respond('leaf:meta', meta);
      return;
    }

    if (msg.type === 'token:clear') {
      await clearSavedToken();
      respond('leaf:meta', { status: 'missing_token' } satisfies LeafIndexMeta);
      return;
    }

    if (msg.type === 'leaf:refresh') {
      const token = await getSavedToken();
      if (!token) {
        respond('leaf:meta', { status: 'missing_token' } satisfies LeafIndexMeta);
        return;
      }
      const cache = await refreshLeafIndexFromRest({
        token,
        registry: {
          webComponentsFileKey: LEAF.webComponentsFileKey,
          mobileComponentsFileKey: LEAF.mobileComponentsFileKey,
          tokensFileKey: LEAF.tokensFileKey,
          assetsFileKey: LEAF.assetsFileKey,
        },
        storageKey: STORAGE_LEAF_INDEX_KEY,
      });
      respond('leaf:meta', { status: 'ok', updatedAt: cache.updatedAt, components: cache.components.length + cache.componentSets.length } satisfies LeafIndexMeta);
      return;
    }

    if (msg.type === 'audit:run') {
      const { scope, roots } = getAuditScope();
      const leafIndex = (await figma.clientStorage.getAsync(STORAGE_LEAF_INDEX_KEY)) as LeafIndexCache | undefined;
      const leafIndexCache = leafIndex && typeof leafIndex.updatedAt === 'number' ? leafIndex : null;
      const leafIndexMeta = await getLeafIndexMeta();
      const result: AuditResult = await runAudit({
        roots,
        scope,
        leafIndexCache,
        leafIndexMeta,
        leafRegistry: { componentDocBaseUrl: LEAF.componentDocBaseUrl },
      });
      lastAudit = result;
      suggestionsByIssueId.clear();
      respond('audit:result', result);
      return;
    }

    if (msg.type === 'node:select') {
      const nodeId = String(payload.nodeId || '');
      const node = await figma.getNodeByIdAsync(nodeId);
      if (!isWithinScope(node)) return;
      figma.currentPage.selection = [node];
      figma.viewport.scrollAndZoomIntoView([node]);
      return;
    }

    if (msg.type === 'fix:suggest') {
      const issueId = String(payload.issueId || '');
      if (!lastAudit) throw new Error('Run an audit first.');
      const issue = lastAudit.issues.find((i) => i.id === issueId);
      if (!issue) throw new Error('Issue not found.');
      const node = await figma.getNodeByIdAsync(issue.nodeId);
      if (!isWithinScope(node)) throw new Error('Node not found.');

      let suggestion: FixSuggestion | null = null;
      if (issue.type === 'hardcoded_color') {
        const prop = (issue.property === 'strokes' ? 'strokes' : 'fills') as 'fills' | 'strokes';
        const nAny = node as unknown as Partial<Record<'fills' | 'strokes', readonly Paint[] | PluginAPI['mixed']>>;
        const paints = nAny[prop];
        if (!paints || paints === figma.mixed) throw new Error('Paints not available.');
        const solid = paints.find((p) => p.type === 'SOLID') as SolidPaint | undefined;
        if (!solid) throw new Error('No solid paint found.');
        suggestion = await suggestNearestColorVariable({ node, property: prop, target: solid.color });
      } else if (issue.type === 'hardcoded_spacing') {
        const prop = String(issue.property || '');
        if (!prop) throw new Error('Spacing property missing.');
        const nAny = node as unknown as Record<string, unknown>;
        const v = nAny[prop];
        if (typeof v !== 'number') throw new Error('Spacing value not available.');
        suggestion = await suggestNearestSpacingVariable({ node, property: prop, target: v });
      }

      if (!suggestion) throw new Error('No token suggestion available (ensure variables exist in this file).');
      suggestionsByIssueId.set(issueId, suggestion);

      // Mark issue as having a suggestion so UI enables Apply
      issue.suggestionId = suggestion.id;
      issue.message = `${issue.message || ''} ${suggestion.message}`.trim();

      respond('audit:result', lastAudit);
      return;
    }

    if (msg.type === 'fix:apply') {
      const issueId = String(payload.issueId || '');
      if (!lastAudit) throw new Error('Run an audit first.');
      const issue = lastAudit.issues.find((i) => i.id === issueId);
      if (!issue) throw new Error('Issue not found.');
      const fix = suggestionsByIssueId.get(issueId);
      if (!fix) throw new Error('No suggestion for this issue. Click Suggest fix first.');
      const node = await figma.getNodeByIdAsync(issue.nodeId);
      if (!isWithinScope(node)) throw new Error('Node not found.');

      await applyFixSuggestion({ node, fix });

      // Re-run audit after applying fix
      const { scope, roots } = getAuditScope();
      const leafIndex = (await figma.clientStorage.getAsync(STORAGE_LEAF_INDEX_KEY)) as LeafIndexCache | undefined;
      const leafIndexCache = leafIndex && typeof leafIndex.updatedAt === 'number' ? leafIndex : null;
      const leafIndexMeta = await getLeafIndexMeta();
      const updated: AuditResult = await runAudit({
        roots,
        scope,
        leafIndexCache,
        leafIndexMeta,
        leafRegistry: { componentDocBaseUrl: LEAF.componentDocBaseUrl },
      });
      lastAudit = updated;
      suggestionsByIssueId.clear();
      respond('fix:updated', updated);
      return;
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    respond('error', { message });
  }
}

figma.showUI(uiHtml, { width: UI_W, height: UI_H, title: 'Leaf Auditor' });
figma.ui.onmessage = handleMessage;
