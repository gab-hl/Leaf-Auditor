export function traverse(roots: readonly SceneNode[], visit: (n: SceneNode) => void) {
  const stack: SceneNode[] = [...roots];
  while (stack.length) {
    const n = stack.pop()!;
    visit(n);
    if ('children' in n) {
      const kids = (n as unknown as { children?: readonly SceneNode[] }).children || [];
      for (let i = kids.length - 1; i >= 0; i--) stack.push(kids[i]);
    }
  }
}

export function hasVariableBinding(node: SceneNode, key: string): boolean {
  const anyNode = node as unknown as { boundVariables?: Record<string, unknown> };
  const bv = anyNode.boundVariables;
  return !!(bv && Object.prototype.hasOwnProperty.call(bv, key) && bv[key]);
}

export function hasStyleId(val: unknown): boolean {
  if (val === figma.mixed) return false;
  return typeof val === 'string' && val.length > 0;
}

export function isSolidPaint(p: Paint): p is SolidPaint {
  return p.type === 'SOLID';
}

export function getSolidPaintCount(paints: readonly Paint[] | PluginAPI['mixed'] | undefined): number {
  if (!paints || paints === figma.mixed) return 0;
  let c = 0;
  for (const p of paints) if (isSolidPaint(p)) c++;
  return c;
}

export function isAutoLayout(node: SceneNode): boolean {
  const anyNode = node as unknown as { layoutMode?: unknown };
  return anyNode.layoutMode === 'HORIZONTAL' || anyNode.layoutMode === 'VERTICAL';
}

export function getAutoLayoutSpacingProps(node: SceneNode): Array<{ key: string; value: number }> {
  const anyNode = node as unknown as Partial<{
    itemSpacing: number | PluginAPI['mixed'];
    paddingLeft: number | PluginAPI['mixed'];
    paddingRight: number | PluginAPI['mixed'];
    paddingTop: number | PluginAPI['mixed'];
    paddingBottom: number | PluginAPI['mixed'];
  }>;

  const out: Array<{ key: string; value: number }> = [];
  const pushNum = (key: string, v: unknown) => {
    if (typeof v === 'number' && Number.isFinite(v)) out.push({ key, value: v });
  };

  pushNum('itemSpacing', anyNode.itemSpacing);
  pushNum('paddingLeft', anyNode.paddingLeft);
  pushNum('paddingRight', anyNode.paddingRight);
  pushNum('paddingTop', anyNode.paddingTop);
  pushNum('paddingBottom', anyNode.paddingBottom);
  return out;
}

