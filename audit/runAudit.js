import { getAutoLayoutSpacingProps, getSolidPaintCount, hasStyleId, hasVariableBinding, isAutoLayout, traverse } from './traverse';
function uuid(prefix) {
    return `${prefix}_${Math.random().toString(16).slice(2)}_${Date.now()}`;
}
function clampPct(x) {
    if (!Number.isFinite(x))
        return 0;
    return Math.max(0, Math.min(100, x));
}
function isTokenizedColor(node, prop) {
    const styleIdKey = prop === 'fills' ? 'fillStyleId' : 'strokeStyleId';
    const anyNode = node;
    if (hasStyleId(anyNode[styleIdKey]))
        return true;
    if (hasVariableBinding(node, prop))
        return true;
    return false;
}
function isTokenizedSpacing(node, key) {
    return hasVariableBinding(node, key);
}
function computeCoverage(args) {
    const componentsPct = args.totalInstances === 0 ? 100 : clampPct((args.leafInstances / args.totalInstances) * 100);
    const colorTokensPct = args.totalColorSlots === 0 ? 100 : clampPct((args.tokenizedColorSlots / args.totalColorSlots) * 100);
    const spacingTokensPct = args.totalSpacingSlots === 0 ? 100 : clampPct((args.tokenizedSpacingSlots / args.totalSpacingSlots) * 100);
    const overallPct = clampPct(0.5 * componentsPct + 0.25 * colorTokensPct + 0.25 * spacingTokensPct);
    return {
        overallPct,
        componentsPct,
        colorTokensPct,
        spacingTokensPct,
        label: 'Leaf coverage (weighted)',
    };
}
function getComponentDocUrl(registry, componentKey) {
    if (!registry.componentDocBaseUrl)
        return undefined;
    const base = registry.componentDocBaseUrl;
    const sep = base.includes('?') ? '&' : '?';
    return `${base}${sep}component=${encodeURIComponent(componentKey)}`;
}
function isLeafComponentKey(key, cache) {
    if (!key)
        return false;
    if (!cache)
        return false;
    return cache.components.some((c) => c.key === key) || cache.componentSets.some((s) => s.key === key);
}
export async function runAudit(args) {
    const issues = [];
    const componentsUsedMap = new Map();
    let nodesCount = 0;
    let instancesCount = 0;
    let leafInstances = 0;
    let totalColorSlots = 0;
    let tokenizedColorSlots = 0;
    let totalSpacingSlots = 0;
    let tokenizedSpacingSlots = 0;
    const instances = [];
    traverse(args.roots, (n) => {
        nodesCount++;
        if (n.type === 'INSTANCE') {
            instancesCount++;
            instances.push(n);
        }
        if ('fills' in n) {
            const anyNode = n;
            const solidCount = getSolidPaintCount(anyNode.fills);
            if (solidCount > 0) {
                totalColorSlots += solidCount;
                const tokenized = isTokenizedColor(n, 'fills');
                if (tokenized)
                    tokenizedColorSlots += solidCount;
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
            const anyNode = n;
            const solidCount = getSolidPaintCount(anyNode.strokes);
            if (solidCount > 0) {
                totalColorSlots += solidCount;
                const tokenized = isTokenizedColor(n, 'strokes');
                if (tokenized)
                    tokenizedColorSlots += solidCount;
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
                if (isTokenizedSpacing(n, p.key))
                    tokenizedSpacingSlots += 1;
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
        let main = null;
        try {
            main = await inst.getMainComponentAsync();
        }
        catch (_a) {
            main = null;
        }
        const key = (main === null || main === void 0 ? void 0 : main.key) || '';
        const isLeaf = key ? isLeafComponentKey(key, args.leafIndexCache) : false;
        if (isLeaf)
            leafInstances++;
        if (key && !componentsUsedMap.has(key)) {
            componentsUsedMap.set(key, {
                key,
                name: (main === null || main === void 0 ? void 0 : main.name) || key,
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
