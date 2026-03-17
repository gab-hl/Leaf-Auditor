export function traverse(roots, visit) {
    const stack = [...roots];
    while (stack.length) {
        const n = stack.pop();
        visit(n);
        if ('children' in n) {
            const kids = n.children || [];
            for (let i = kids.length - 1; i >= 0; i--)
                stack.push(kids[i]);
        }
    }
}
export function hasVariableBinding(node, key) {
    const anyNode = node;
    const bv = anyNode.boundVariables;
    return !!(bv && Object.prototype.hasOwnProperty.call(bv, key) && bv[key]);
}
export function hasStyleId(val) {
    if (val === figma.mixed)
        return false;
    return typeof val === 'string' && val.length > 0;
}
export function isSolidPaint(p) {
    return p.type === 'SOLID';
}
export function getSolidPaintCount(paints) {
    if (!paints || paints === figma.mixed)
        return 0;
    let c = 0;
    for (const p of paints)
        if (isSolidPaint(p))
            c++;
    return c;
}
export function isAutoLayout(node) {
    const anyNode = node;
    return anyNode.layoutMode === 'HORIZONTAL' || anyNode.layoutMode === 'VERTICAL';
}
export function getAutoLayoutSpacingProps(node) {
    const anyNode = node;
    const out = [];
    const pushNum = (key, v) => {
        if (typeof v === 'number' && Number.isFinite(v))
            out.push({ key, value: v });
    };
    pushNum('itemSpacing', anyNode.itemSpacing);
    pushNum('paddingLeft', anyNode.paddingLeft);
    pushNum('paddingRight', anyNode.paddingRight);
    pushNum('paddingTop', anyNode.paddingTop);
    pushNum('paddingBottom', anyNode.paddingBottom);
    return out;
}
