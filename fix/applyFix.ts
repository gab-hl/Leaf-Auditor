import type { FixSuggestion } from './types';

export function applyFixSuggestion(args: { node: SceneNode; fix: FixSuggestion }) {
  if (!figma.variables?.getVariableByIdAsync) {
    throw new Error('Variables API not available in this Figma environment.');
  }

  const bindable = args.node as unknown as {
    setBoundVariable?: (field: string, variable: Variable) => void;
  };

  if (typeof bindable.setBoundVariable !== 'function') {
    throw new Error('This node does not support variable binding via setBoundVariable.');
  }

  return figma.variables.getVariableByIdAsync(args.fix.variableId).then((variable) => {
    if (!variable) throw new Error('Variable not found.');
    try {
      bindable.setBoundVariable!(args.fix.property, variable);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      throw new Error(`Failed to bind variable: ${msg}`);
    }
  });
}

