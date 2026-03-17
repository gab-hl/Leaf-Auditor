function unwrapVariableValue(v) {
    var _a;
    if (!v)
        return null;
    const asObj = v;
    if (asObj && 'value' in asObj)
        return (_a = asObj.value) !== null && _a !== void 0 ? _a : null;
    return v;
}
export async function suggestNearestSpacingVariable(args) {
    var _a;
    if (!((_a = figma.variables) === null || _a === void 0 ? void 0 : _a.getLocalVariablesAsync))
        return null;
    const vars = await figma.variables.getLocalVariablesAsync();
    const candidates = vars.filter((v) => v.resolvedType === 'FLOAT');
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
        if (typeof value !== 'number') {
            const values = Object.values(v.valuesByMode || {});
            value = unwrapVariableValue(values.length ? values[0] : null);
        }
        if (typeof value !== 'number' || !Number.isFinite(value))
            continue;
        const d = Math.abs(args.target - value);
        if (!best || d < best.d)
            best = { v, d, value };
    }
    if (!best)
        return null;
    const confidence = best.d === 0 ? 'high' : best.d <= 2 ? 'medium' : 'low';
    return {
        id: `fix_${Math.random().toString(16).slice(2)}_${Date.now()}`,
        type: 'bind_spacing_variable',
        nodeId: args.node.id,
        property: args.property,
        variableId: best.v.id,
        variableName: best.v.name,
        confidence,
        message: `Bind ${args.property} to variable ${best.v.name || best.v.id} (≈${best.value}, confidence: ${confidence}).`,
    };
}
