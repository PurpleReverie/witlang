// Shared state and helpers for the stray-token pass (parser-stray.ts).

import type { Token, TokenKind } from './tokens.js';

// An open node use or definition. `closable` means an explicit closer
// (`name@` / `name#`) follows, so a `!!` cannot be the thing that closes it.
export interface Scope {
  type: 'node' | 'def';
  name: string;
  line: number;
  closable: boolean;
  singleLine: boolean; // `#name: text …` — also ends at a paragraph break
  valueBlock?: boolean; // `@name(…):` use, closed by `!!`
  index?: number; // node scopes: token index of the `@name` open
  inline?: boolean; // node scopes opened mid-line — end at a paragraph break
  bodyCapture?: boolean; // def scopes using `::body::` — there `...` is prose
}

export interface StrayState {
  tokens: Token[];
  source: string;
  out: Token[];
  scopes: Scope[];
  statements: number;
  parens: number;
  closers: Map<string, number[]>; // `node:name` / `def:name` → token indices
  closeless: ReadonlySet<string>; // names whose uses never take a body
}

export function keep(st: StrayState, i: number): number {
  st.out.push(st.tokens[i]);
  return i + 1;
}

// Replace tokens[from..to] (inclusive) with one textRun of their text.
// Existing textRuns keep their value (escapes already stripped); every
// other token contributes its exact source slice.
export function demote(st: StrayState, from: number, to: number): number {
  const parts = st.tokens.slice(from, to + 1).map((t) => tokenText(t, st.source));
  const first = st.tokens[from].loc;
  const last = st.tokens[to].loc;
  st.out.push({
    kind: 'textRun',
    value: parts.join(''),
    loc: { ...first, length: last.offset + last.length - first.offset },
  });
  return to + 1;
}

function tokenText(tok: Token, source: string): string {
  if (tok.kind === 'textRun') return tok.value;
  return source.slice(tok.loc.offset, tok.loc.offset + tok.loc.length);
}

export function keepThrough(st: StrayState, from: number, to: number | null): number {
  const last = to ?? from;
  for (let k = from; k <= last; k += 1) st.out.push(st.tokens[k]);
  return last + 1;
}

export function hasCloserAfter(st: StrayState, key: string, i: number): boolean {
  return (st.closers.get(key) ?? []).some((at) => at > i);
}

export function findScope(st: StrayState, match: (s: Scope) => boolean): number {
  for (let k = st.scopes.length - 1; k >= 0; k -= 1) {
    if (match(st.scopes[k])) return k;
  }
  return -1;
}

export function startsLine(st: StrayState, i: number): boolean {
  const before = st.source.slice(0, st.tokens[i].loc.offset);
  return /(^|\n)[ \t]*$/.test(before);
}

export function lastSignificant(st: StrayState, skip = /^\s*$/): TokenKind | undefined {
  for (let k = st.out.length - 1; k >= 0; k -= 1) {
    const t = st.out[k];
    if (t.kind !== 'textRun' || !skip.test(t.value)) return t.kind;
  }
  return undefined;
}

export function findOnLine(st: StrayState, i: number, kind: TokenKind): number | null {
  const line = st.tokens[i].loc.line;
  for (let k = i + 1; k < st.tokens.length; k += 1) {
    const t = st.tokens[k];
    if (t.kind === kind) return k;
    if (t.kind === 'paragraphBreak' || t.loc.line !== line) return null;
  }
  return null;
}

export function findInParagraph(st: StrayState, i: number, kind: TokenKind): number | null {
  for (let k = i + 1; k < st.tokens.length; k += 1) {
    const t = st.tokens[k];
    if (t.kind === kind) return k;
    if (t.kind === 'paragraphBreak' || t.kind === 'eof') return null;
  }
  return null;
}
