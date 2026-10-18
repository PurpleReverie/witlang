// Semantic tokens for closes — `title)`, `title@` — which the TextMate
// grammar can colour only for core names: it can't know which names a
// document defines. A use's span ends at its close, so the close lexeme
// is the use's name plus `)` or `@` at the end of that span.

import type { Block, Inline, NodeUse } from '@witlang/parser';

import type { RawToken } from './semantic-tokens.js';

type Walkable = Block | Inline;

export function closeTokens(children: readonly Walkable[], source: string): RawToken[] {
  const starts = lineStarts(source);
  const out: RawToken[] = [];
  walk(children, (use) => {
    const end = use.loc.offset + use.loc.length;
    const close = `${use.name}${source.charAt(end - 1)}`;
    if (!/[)@]$/.test(close) || source.slice(end - close.length, end) !== close) return;
    if (end - close.length <= use.loc.offset) return; // the open itself
    out.push(token(starts, end - close.length, close.length));
  });
  return out;
}

function walk(items: readonly unknown[], visit: (use: NodeUse) => void): void {
  for (const raw of items) {
    const n = raw as Record<string, unknown> & { kind?: string };
    if (n === null || typeof n !== 'object' || typeof n.kind !== 'string') continue;
    if (n.kind === 'nodeUse' && n['raw'] !== true) visit(n as unknown as NodeUse);
    for (const key of ['children', 'body', 'then', 'else']) {
      const child = n[key];
      if (Array.isArray(child)) walk(child, visit);
    }
  }
}

function lineStarts(source: string): number[] {
  const out = [0];
  for (let i = 0; i < source.length; i += 1) if (source.charAt(i) === '\n') out.push(i + 1);
  return out;
}

function token(starts: number[], offset: number, length: number): RawToken {
  let line = 0;
  while (line + 1 < starts.length && starts[line + 1]! <= offset) line += 1;
  return { line, startChar: offset - starts[line]!, length, tokenType: 'tag', modifiers: 0 };
}
