import type { LeafIndexCache, LeafIndexMeta } from '../shared/types';
import { figmaRest } from './figmaRest';

export type LeafRegistryForIndex = {
  webComponentsFileKey?: string;
  mobileComponentsFileKey?: string;
  tokensFileKey: string;
  assetsFileKey: string;
};

export async function refreshLeafIndex(args: {
  token: string;
  registry: LeafRegistryForIndex;
  storageKey: string;
}): Promise<LeafIndexCache> {
  const fileKeys = [
    args.registry.webComponentsFileKey,
    args.registry.mobileComponentsFileKey,
    args.registry.tokensFileKey,
    args.registry.assetsFileKey,
  ].filter(Boolean) as string[];

  const files: LeafIndexCache['files'] = [];
  const components: LeafIndexCache['components'] = [];
  const componentSets: LeafIndexCache['componentSets'] = [];

  for (const key of fileKeys) {
    const file = await figmaRest(args.token, `files/${key}`, { depth: '0' }).catch(() => null);
    files.push({ key, name: file?.name, lastModified: file?.lastModified });

    const compRes = await figmaRest(args.token, `files/${key}/components`, {}).catch(() => null);
    const setRes = await figmaRest(args.token, `files/${key}/component_sets`, {}).catch(() => null);

    const comps = (compRes?.meta?.components || []) as Array<{ key?: string; node_id?: string; name?: string }>;
    for (const c of comps) {
      const ck = c.key || c.node_id;
      if (!ck) continue;
      components.push({ key: ck, name: c.name || ck });
    }

    const sets = (setRes?.meta?.component_sets || []) as Array<{ key?: string; node_id?: string; name?: string }>;
    for (const s of sets) {
      const sk = s.key || s.node_id;
      if (!sk) continue;
      componentSets.push({ key: sk, name: s.name || sk });
    }
  }

  const cache: LeafIndexCache = {
    updatedAt: Date.now(),
    files,
    components,
    componentSets,
  };
  await figma.clientStorage.setAsync(args.storageKey, cache);
  return cache;
}

export async function getLeafIndexMeta(args: {
  token: string | null;
  storageKey: string;
}): Promise<LeafIndexMeta> {
  if (!args.token) return { status: 'missing_token' };
  const cached = (await figma.clientStorage.getAsync(args.storageKey)) as LeafIndexCache | undefined;
  if (!cached || typeof cached.updatedAt !== 'number') return { status: 'ok' };
  return {
    status: 'ok',
    updatedAt: cached.updatedAt,
    components: (cached.components?.length || 0) + (cached.componentSets?.length || 0),
  };
}

