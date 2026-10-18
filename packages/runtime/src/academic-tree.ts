// Tree helpers for the academic pass (academic-pass.ts): an in-order walk
// that can replace a node, and builders for the core nodes the pass lowers
// to (`a`, `sup`, `span`, `ol`, …). Renderers already draw those, so the
// pass needs no renderer support of its own.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import type { Block, Inline, Loc, NodeUse, Param, Text } from '@witlang/parser';

export type Item = Block | Inline;

// `visit` sees each node with the nodes it sits inside (outermost first)
// and returns a replacement list, or undefined to keep it and descend.
export type Visit = (node: Item, ancestors: readonly Item[]) => Item[] | undefined;

export function rewrite(items: Item[], visit: Visit, ancestors: Item[] = []): void {
  for (let i = 0; i < items.length; i += 1) {
    const node = items[i]!;
    const replaced = visit(node, ancestors);
    if (replaced !== undefined) {
      items.splice(i, 1, ...replaced);
      i += replaced.length - 1;
      continue;
    }
    for (const list of childLists(node)) rewrite(list, visit, [...ancestors, node]);
  }
}

function childLists(node: Item): Item[][] {
  const n = node as unknown as Record<string, unknown>;
  if (node.kind === 'nodeUse' && (node as NodeUse).raw === true) return [];
  return ['children', 'body', 'then', 'else']
    .map((k) => n[k])
    .filter((v): v is Item[] => Array.isArray(v));
}

export function isUse(node: Item, name?: string): node is NodeUse {
  return node.kind === 'nodeUse' && (name === undefined || (node as NodeUse).name === name);
}

// A parameter's value, read through a data reference (`id: @p.id`) the
// expander resolved.
export function param(use: NodeUse, name: string): string | undefined {
  const p = use.params.find((q) => q.name === name);
  return p === undefined ? undefined : valueOf(p);
}

export function positional(use: NodeUse): string[] {
  return use.params.filter((p) => p.name === null).map(valueOf);
}

function valueOf(p: Param): string {
  const v = p.typedValue;
  if (v?.kind === 'stringValue' || v?.kind === 'numberValue' || v?.kind === 'booleanValue') return String(v.value).trim();
  return p.value.trim();
}

export function setParam(use: NodeUse, name: string, value: string): void {
  const at = use.params.findIndex((p) => p.name === name);
  const p: Param = { name, value, loc: use.loc };
  if (at === -1) use.params.push(p);
  else use.params[at] = { ...use.params[at]!, value, typedValue: undefined };
}

// A core use to emit. Inline unless the name is a block (`nav`, `ol`, …).
export function use(
  name: string, params: Record<string, string>, body: Item[] | null, loc: Loc, inline = true,
): NodeUse {
  return {
    kind: 'nodeUse', name, inline, body, closeStyle: 'named', paramsSource: 'parens',
    params: Object.entries(params).map(([k, v]) => ({ name: k, value: v, loc })),
    loc,
  };
}

export function text(value: string, loc: Loc): Text {
  return { kind: 'text', value, loc };
}

// The words of a node, for a heading's link text and its slug.
export function plainText(items: readonly Item[]): string {
  let out = '';
  for (const item of items) {
    if (item.kind === 'text') out += item.value;
    else for (const list of childLists(item)) out += plainText(list);
  }
  return out.replace(/\s+/g, ' ').trim();
}

// A body as inline content: a single paragraph's children, or the body.
export function inlineBody(body: readonly Item[] | null): Item[] {
  const content = (body ?? []).filter((b) => !isBlank(b));
  if (content.length === 1 && content[0]!.kind === 'paragraph') return [...content[0]!.children];
  return [...(body ?? [])];
}

function isBlank(item: Item): boolean {
  if (item.kind === 'text') return item.value.trim() === '';
  return item.kind === 'paragraph' && item.children.every(isBlank);
}

export function hasClass(node: Item, test: (cls: string) => boolean): boolean {
  if (!isUse(node)) return false;
  return (param(node, 'class') ?? '').split(/\s+/).some((c) => c !== '' && test(c));
}
