// Which node names can never take a body, so their uses need no closing
// tag: the void core names, and every definition whose body has no slot
// (`::body::`, or the 0.2 `...`). Computed from a file's tokens before
// parsing; definitions from referenced files arrive via `extra`.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import type { Token } from './tokens.js';

export const VOID_NAMES: ReadonlySet<string> = new Set([
  'br', 'hr', 'img', 'ref', 'contents', 'footnotes', 'bibliography',
]);

export function closelessNames(tokens: Token[], extra: Iterable<string> = []): Set<string> {
  const out = new Set<string>([...VOID_NAMES, ...extra]);
  tokens.forEach((tok, i) => {
    if (tok.kind !== 'hashOpen') return;
    const end = defEnd(tokens, i, tok.name);
    if (!hasBodySlot(tokens, i + 1, end)) out.add(tok.name);
  });
  return out;
}

// Index just past a definition's body: its `name#` close, or for the
// `#name: … !!` shapes the `!!` (or the paragraph end of a one-liner).
export function defEnd(tokens: Token[], from: number, name: string): number {
  const close = tokens.findIndex((t, k) => k > from && t.kind === 'hashClose' && t.name === name);
  if (close !== -1) return close;
  for (let k = from + 1; k < tokens.length; k += 1) {
    const t = tokens[k]!;
    if (t.kind === 'bangBang' || t.kind === 'hashOpen' || t.kind === 'eof') return k;
  }
  return tokens.length;
}

// True when tokens[from..to) use `::body::` — the 0.3 body slot. In such a
// definition a `...` is ordinary prose.
export function usesBodyCapture(tokens: Token[], from: number, to: number): boolean {
  for (let k = from; k < to; k += 1) {
    const t = tokens[k]!;
    if (t.kind === 'interpolationName' && t.name === 'body') return true;
  }
  return false;
}

function hasBodySlot(tokens: Token[], from: number, to: number): boolean {
  for (let k = from; k < to; k += 1) {
    const t = tokens[k]!;
    if (t.kind === 'bodySlotMarker') return true;
    if (t.kind === 'interpolationName' && t.name === 'body') return true;
  }
  return false;
}
