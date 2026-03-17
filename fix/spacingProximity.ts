import type { FixSuggestion } from './types';

function unwrapVariableValue(v: unknown): VariableValue | null {
  if (!v) return null;
  const asObj = v as { value?: unknown };
  if (asObj && 'value' in asObj) return (asObj.value as VariableValue) ?? null;
  return v as VariableValue;
}

export async function suggestNearestSpacingVariable(args: {
  node: SceneNode;
  property: string;
  target: number;
}): Promise<FixSuggestion | null> {
  if (!figma.variables?.getLocalVariablesAsync) return null;

  const vars = await figma.variables.getLocalVariablesAsync();
  const candidates = vars.filter((v) => v.resolvedType === 'FLOAT');
  if (candidates.length === 0) return null;

  let best: { v: Variable; d: number; value: number } | null = null;
  for (const v of candidates) {
    let value: VariableValue | null = null;
    try {
      value = unwrapVariableValue(v.resolveForConsumer(args.node));
    } catch {
      value = null;
    }
    if (typeof value !== 'number') {
      const values = Object.values(v.valuesByMode || {});
      value = unwrapVariableValue(values.length ? values[0] : null);
    }
    if (typeof value !== 'number' || !Number.isFinite(value)) continue;
    const d = Math.abs(args.target - value);
    if (!best || d < best.d) best = { v, d, value };
  }

  if (!best) return null;

  const confidence: FixSuggestion['confidence'] =
    best.d === 0 ? 'high' : best.d <= 2 ? 'medium' : 'low';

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

