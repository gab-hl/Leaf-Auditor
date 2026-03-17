import type { AuditIssue, AuditResult, ComponentUsage, LeafIndexCache, LeafIndexMeta } from '../shared/types';
import { getAutoLayoutSpacingProps, getSolidPaintCount, hasStyleId, hasVariableBinding, isAutoLayout, traverse } from './traverse';

type LeafRegistry = {
  componentDocBaseUrl?: string;
};

function uuid(prefix: string) {
  return `${prefix}_${Math.random().toString(16).slice(2)}_${Date.now()}`;
}

function clampPct(x: number) {
  if (!Number.isFinite(x)) return 0;
  return Math.max(0, Math.min(100, x));
}

function isTokenizedColor(node: SceneNode, prop: 'fills' | 'strokes'): boolean {
  const styleIdKey = prop === 'fills' ? 'fillStyleId' : 'strokeStyleId';
  const anyNode = node as unknown as Record<string, unknown>;
  if (hasStyleId(anyNode[styleIdKey])) return true;
  if (hasVariableBinding(node, prop)) return true;
  return false;
}

function isTokenizedSpacing(node: SceneNode, key: string): boolean {
  return hasVariableBinding(node, key);
}

function computeCoverage(args: {
  totalInstances: number;
  leafInstances: number;
  totalColorSlots: number;
  tokenizedColorSlots: number;
  totalSpacingSlots: number;
  tokenizedSpacingSlots: number;
}) {
  const componentsPct =
    args.totalInstances === 0 ? 100 : clampPct((args.leafInstances / args.totalInstances) * 100);
  const colorTokensPct =
    args.totalColorSlots === 0 ? 100 : clampPct((args.tokenizedColorSlots / args.totalColorSlots) * 100);
  const spacingTokensPct =
    args.totalSpacingSlots === 0 ? 100 : clampPct((args.tokenizedSpacingSlots / args.totalSpacingSlots) * 100);
  const overallPct = clampPct(0.5 * componentsPct + 0.25 * colorTokensPct + 0.25 * spacingTokensPct);
  return {
    overallPct,
    componentsPct,
    colorTokensPct,
    spacingTokensPct,
    label: 'Leaf coverage (weighted)',
  };
}

function getComponentDocUrl(registry: LeafRegistry, componentKey: string) {
  if (!registry.componentDocBaseUrl) return undefined;
  const base = registry.componentDocBaseUrl;
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}component=${encodeURIComponent(componentKey)}`;
}

function isLeafComponentKey(key: string, cache: LeafIndexCache | null): boolean {
  if (!key) return false;
  if (!cache) return false;
  return cache.components.some((c) => c.key === key) || cache.componentSets.some((s) => s.key === key);
}

export async function runAudit(args: {
  roots: readonly SceneNode[];
  scope: { label: string; hint?: string };
  leafIndexCache: LeafIndexCache | null;
  leafIndexMeta?: LeafIndexMeta;
  leafRegistry: LeafRegistry;
}): Promise<AuditResult> {
  const issues: AuditIssue[] = [];
  const componentsUsedMap = new Map<string, ComponentUsage>();

  let nodesCount = 0;
  let instancesCount = 0;
  let leafInstances = 0;

  let totalColorSlots = 0;
  let tokenizedColorSlots = 0;

  let totalSpacingSlots = 0;
  let tokenizedSpacingSlots = 0;

  const instances: InstanceNode[] = [];

  traverse(args.roots, (n) => {
    nodesCount++;

    if (n.type === 'INSTANCE') {
      instancesCount++;
      instances.push(n as InstanceNode);
    }

    if ('fills' in n) {
      const anyNode = n as unknown as { fills?: readonly Paint[] | PluginAPI['mixed'] };
      const solidCount = getSolidPaintCount(anyNode.fills);
      if (solidCount > 0) {
        totalColorSlots += solidCount;
        const tokenized = isTokenizedColor(n, 'fills');
        if (tokenized) tokenizedColorSlots += solidCount;
        else {
          issues.push({
            id: uuid('iss'),
            type: 'hardcoded_color',
            severity: 'warn',
            title: 'Hardcoded fill color',
            message: 'Fill uses a raw color. Use Leaf tokens (variables/styles) instead.',
            nodeId: n.id,
            nodeName: n.name,
            property: 'fills',
          });
        }
      }
    }

    if ('strokes' in n) {
      const anyNode = n as unknown as { strokes?: readonly Paint[] | PluginAPI['mixed'] };
      const solidCount = getSolidPaintCount(anyNode.strokes);
      if (solidCount > 0) {
        totalColorSlots += solidCount;
        const tokenized = isTokenizedColor(n, 'strokes');
        if (tokenized) tokenizedColorSlots += solidCount;
        else {
          issues.push({
            id: uuid('iss'),
            type: 'hardcoded_color',
            severity: 'warn',
            title: 'Hardcoded stroke color',
            message: 'Stroke uses a raw color. Use Leaf tokens (variables/styles) instead.',
            nodeId: n.id,
            nodeName: n.name,
            property: 'strokes',
          });
        }
      }
    }

    if (isAutoLayout(n)) {
      const props = getAutoLayoutSpacingProps(n);
      for (const p of props) {
        totalSpacingSlots += 1;
        if (isTokenizedSpacing(n, p.key)) tokenizedSpacingSlots += 1;
        else {
          issues.push({
            id: uuid('iss'),
            type: 'hardcoded_spacing',
            severity: 'warn',
            title: 'Hardcoded spacing',
            message: `Auto-layout ${p.key} is a raw value (${p.value}). Use Leaf spacing tokens.`,
            nodeId: n.id,
            nodeName: n.name,
            property: p.key,
          });
        }
      }
    }
  });

  for (const inst of instances) {
    let main: ComponentNode | null = null;
    try {
      main = await inst.getMainComponentAsync();
    } catch {
      main = null;
    }
    const key = main?.key || '';
    const isLeaf = key ? isLeafComponentKey(key, args.leafIndexCache) : false;
    if (isLeaf) leafInstances++;

    if (key && !componentsUsedMap.has(key)) {
      componentsUsedMap.set(key, {
        key,
        name: main?.name || key,
        isLeaf,
        docUrl: getComponentDocUrl(args.leafRegistry, key),
      });
    }

    if (!isLeaf) {
      issues.push({
        id: uuid('iss'),
        type: 'non_leaf_component',
        severity: 'info',
        title: 'Non-Leaf component instance',
        message: 'This instance is not recognized as a Leaf library component (based on current Leaf index).',
        nodeId: inst.id,
        nodeName: inst.name,
      });
    }
  }

  const coverage = computeCoverage({
    totalInstances: instancesCount,
    leafInstances,
    totalColorSlots,
    tokenizedColorSlots,
    totalSpacingSlots,
    tokenizedSpacingSlots,
  });

  const componentsUsed = [...componentsUsedMap.values()].sort((a, b) => (a.name || '').localeCompare(b.name || ''));

  return {
    scope: args.scope,
    counts: { nodes: nodesCount, instances: instancesCount },
    coverage,
    issues,
    componentsUsed,
    leafIndexMeta: args.leafIndexMeta,
  };
}

