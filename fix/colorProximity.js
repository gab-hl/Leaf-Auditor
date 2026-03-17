function distRgb(a, b) {
    const dr = a.r - b.r;
    const dg = a.g - b.g;
    const db = a.b - b.b;
    return Math.sqrt(dr * dr + dg * dg + db * db);
}
function unwrapVariableValue(v) {
    var _a;
    if (!v)
        return null;
    // Some environments return { value, resolvedType }
    const asObj = v;
    if (asObj && 'value' in asObj)
        return (_a = asObj.value) !== null && _a !== void 0 ? _a : null;
    return v;
}
export async function suggestNearestColorVariable(args) {
    var _a;
    if (!((_a = figma.variables) === null || _a === void 0 ? void 0 : _a.getLocalVariablesAsync))
        return null;
    const vars = await figma.variables.getLocalVariablesAsync();
    const candidates = vars.filter((v) => v.resolvedType === 'COLOR');
    if (candidates.length === 0)
        return null;
    let best = null;
    for (const v of candidates) {
        let value = null;
        try {
            value = unwrapVariableValue(v.resolveForConsumer(args.node));
        }
        catch (_b) {
            value = null;
        }
        if (!value) {
            // Fallback: first mode
            const values = Object.values(v.valuesByMode || {});
            value = unwrapVariableValue(values.length ? values[0] : null);
        }
        if (!value || typeof value.r !== 'number')
            continue;
        const d = distRgb(args.target, value);
        if (!best || d < best.d)
            best = { v, d };
    }
    if (!best)
        return null;
    const confidence = best.d < 0.001 ? 'high' : best.d < 0.03 ? 'medium' : 'low';
    return {
        id: `fix_${Math.random().toString(16).slice(2)}_${Date.now()}`,
        type: 'bind_color_variable',
        nodeId: args.node.id,
        property: args.property,
        variableId: best.v.id,
        variableName: best.v.name,
        confidence,
        message: `Bind ${args.property} to variable ${best.v.name || best.v.id} (confidence: ${confidence}).`,
    };
}
