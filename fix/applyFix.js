export function applyFixSuggestion(args) {
    var _a;
    if (!((_a = figma.variables) === null || _a === void 0 ? void 0 : _a.getVariableByIdAsync)) {
        throw new Error('Variables API not available in this Figma environment.');
    }
    const bindable = args.node;
    if (typeof bindable.setBoundVariable !== 'function') {
        throw new Error('This node does not support variable binding via setBoundVariable.');
    }
    return figma.variables.getVariableByIdAsync(args.fix.variableId).then((variable) => {
        if (!variable)
            throw new Error('Variable not found.');
        try {
            bindable.setBoundVariable(args.fix.property, variable);
        }
        catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            throw new Error(`Failed to bind variable: ${msg}`);
        }
    });
}
