import { figmaRest } from './figmaRest';
export async function refreshLeafIndex(args) {
    var _a, _b;
    const fileKeys = [
        args.registry.webComponentsFileKey,
        args.registry.mobileComponentsFileKey,
        args.registry.tokensFileKey,
        args.registry.assetsFileKey,
    ].filter(Boolean);
    const files = [];
    const components = [];
    const componentSets = [];
    for (const key of fileKeys) {
        const file = await figmaRest(args.token, `files/${key}`, { depth: '0' }).catch(() => null);
        files.push({ key, name: file === null || file === void 0 ? void 0 : file.name, lastModified: file === null || file === void 0 ? void 0 : file.lastModified });
        const compRes = await figmaRest(args.token, `files/${key}/components`, {}).catch(() => null);
        const setRes = await figmaRest(args.token, `files/${key}/component_sets`, {}).catch(() => null);
        const comps = (((_a = compRes === null || compRes === void 0 ? void 0 : compRes.meta) === null || _a === void 0 ? void 0 : _a.components) || []);
        for (const c of comps) {
            const ck = c.key || c.node_id;
            if (!ck)
                continue;
            components.push({ key: ck, name: c.name || ck });
        }
        const sets = (((_b = setRes === null || setRes === void 0 ? void 0 : setRes.meta) === null || _b === void 0 ? void 0 : _b.component_sets) || []);
        for (const s of sets) {
            const sk = s.key || s.node_id;
            if (!sk)
                continue;
            componentSets.push({ key: sk, name: s.name || sk });
        }
    }
    const cache = {
        updatedAt: Date.now(),
        files,
        components,
        componentSets,
    };
    await figma.clientStorage.setAsync(args.storageKey, cache);
    return cache;
}
export async function getLeafIndexMeta(args) {
    var _a, _b;
    if (!args.token)
        return { status: 'missing_token' };
    const cached = (await figma.clientStorage.getAsync(args.storageKey));
    if (!cached || typeof cached.updatedAt !== 'number')
        return { status: 'ok' };
    return {
        status: 'ok',
        updatedAt: cached.updatedAt,
        components: (((_a = cached.components) === null || _a === void 0 ? void 0 : _a.length) || 0) + (((_b = cached.componentSets) === null || _b === void 0 ? void 0 : _b.length) || 0),
    };
}
