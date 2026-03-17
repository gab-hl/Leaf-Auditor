import type { FixSuggestion } from './types';

function distRgb(a: RGB, b: RGB) {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function unwrapVariableValue(v: unknown): VariableValue | null {
  if (!v) return null;
  // Some environments return { value, resolvedType }
  const asObj = v as { value?: unknown };
  if (asObj && 'value' in asObj) return (asObj.value as VariableValue) ?? null;
  return v as VariableValue;
}

export async function suggestNearestColorVariable(args: {
  node: SceneNode;
  property: 'fills' | 'strokes';
  target: RGB;
}): Promise<FixSuggestion | null> {
  if (!figma.variables?.getLocalVariablesAsync) return null;

  const vars = await figma.variables.getLocalVariablesAsync();
  const candidates = vars.filter((v) => v.resolvedType === 'COLOR');
  if (candidates.length === 0) return null;

  let best: { v: Variable; d: number } | null = null;
  for (const v of candidates) {
    let value: VariableValue | null = null;
    try {
      value = unwrapVariableValue(v.resolveForConsumer(args.node));
    } catch {
      value = null;
    }
    if (!value) {
      // Fallback: first mode
      const values = Object.values(v.valuesByMode || {});
      value = unwrapVariableValue(values.length ? values[0] : null);
    }
    if (!value || typeof (value as RGB).r !== 'number') continue;
    const d = distRgb(args.target, value as RGB);
    if (!best || d < best.d) best = { v, d };
  }

  if (!best) return null;

  const confidence: FixSuggestion['confidence'] =
    best.d < 0.001 ? 'high' : best.d < 0.03 ? 'medium' : 'low';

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

