// Stray-token demotion — keep ordinary prose verbatim.
//
// The lexer recognises structural markers anywhere (`name@`, `C#`, `!!`,
// `...`, `(if`, `|`, `||`), so prose such as an email address, "C#",
// "Wow!!", an elided quotation or "(if any)" arrives as structure. A marker
// that no open construct can use is demoted here, before parsing, to a
// textRun holding its exact source text. Without this pass the parser
// dropped such tokens and split the paragraph around them.

import type { TextRun, Token, TokenKind } from './tokens.js';

// An open node use or definition. `closable` means an explicit closer
// (`name@` / `name#`) follows, so a `!!` cannot be the thing that closes it.
interface Scope {
  type: 'node' | 'def';
  name: string;
  line: number;
  closable: boolean;
  singleLine: boolean; // `#name: text …` — also ends at a paragraph break
  valueBlock?: boolean; // `@name(…):` use, closed by `!!`
}

interface StrayState {
  tokens: Token[];
  source: string;
  out: Token[];
  scopes: Scope[];
  statements: number;
  parens: number;
  closers: Map<string, number[]>; // `node:name` / `def:name` → token indices
}

export function demoteStrayTokens(tokens: Token[], source: string): Token[] {
  const st = initialState(tokens, source);
  let i = 0;
  while (i < tokens.length) i = step(st, i);
  return mergeTextRuns(st.out);
}

function initialState(tokens: Token[], source: string): StrayState {
  return {
    tokens, source, out: [], scopes: [],
    statements: 0, parens: 0, closers: indexClosers(tokens),
  };
}

function indexClosers(tokens: Token[]): Map<string, number[]> {
  const map = new Map<string, number[]>();
  tokens.forEach((t, i) => {
    const key = closerKey(t);
    if (key !== null) map.set(key, [...(map.get(key) ?? []), i]);
  });
  return map;
}

function closerKey(t: Token): string | null {
  if (t.kind === 'nodeClose' && t.name !== null) return `node:${t.name}`;
  if (t.kind === 'hashClose') return `def:${t.name}`;
  return null;
}

// Each handler returns the index of the next token to examine.
function step(st: StrayState, i: number): number {
  const tok = st.tokens[i];
  switch (tok.kind) {
    case 'nodeOpen': return onNodeOpen(st, i, tok.name);
    case 'nodeClose': return tok.name === null ? keep(st, i) : onClose(st, i, 'node', tok.name);
    case 'additivePrefix': return onAdditive(st, i);
    case 'hashOpen': return onHashOpen(st, i);
    case 'hashClose': return onClose(st, i, 'def', tok.name);
    case 'bangBang': return onBangBang(st, i);
    case 'bodySlotMarker': return insideDef(st) ? keep(st, i) : demote(st, i, i);
    case 'paragraphBreak': endSingleLineDefs(st); return keep(st, i);
    case 'parenStatementOpen': return onStatementOpen(st, i);
    case 'parenOpen': st.parens += 1; return keep(st, i);
    case 'parenClose': return onParenClose(st, i);
    case 'pipeOpen': return onDelimited(st, i, 'pipeClose', isPipeParam(st, i));
    case 'captureOpen': return onDelimited(st, i, 'captureClose', isCaptureList(st));
    default: return keep(st, i);
  }
}

function keep(st: StrayState, i: number): number {
  st.out.push(st.tokens[i]);
  return i + 1;
}

// Replace tokens[from..to] (inclusive) with one textRun of their text.
// Existing textRuns keep their value (escapes already stripped); every
// other token contributes its exact source slice.
function demote(st: StrayState, from: number, to: number): number {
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

// ---------------------------------------------------------------------------
// Node uses and definitions.
// ---------------------------------------------------------------------------

function onNodeOpen(st: StrayState, i: number, name: string): number {
  st.scopes.push({
    type: 'node', name, line: st.tokens[i].loc.line,
    closable: hasCloserAfter(st, `node:${name}`, i), singleLine: false,
  });
  return keep(st, i);
}

function onAdditive(st: StrayState, i: number): number {
  const next = st.tokens[i + 1];
  if (next?.kind === 'hashOpen' && isDefHeader(st, i + 1)) return keep(st, i);
  return demote(st, i, next?.kind === 'hashOpen' ? i + 1 : i);
}

function onHashOpen(st: StrayState, i: number): number {
  const tok = st.tokens[i];
  if (tok.kind !== 'hashOpen' || !isDefHeader(st, i)) return demote(st, i, i);
  st.scopes.push({
    type: 'def', name: tok.name, line: tok.loc.line,
    closable: hasCloserAfter(st, `def:${tok.name}`, i),
    singleLine: isSingleLineHeader(st, i),
  });
  return keep(st, i);
}

// `#name` opens a definition when it is closed later (`name#`), or is
// followed by `:`, a capture list, or the end of its line. Otherwise it is
// prose — a hashtag such as "#MeToo".
function isDefHeader(st: StrayState, i: number): boolean {
  const tok = st.tokens[i];
  if (tok.kind === 'hashOpen' && hasCloserAfter(st, `def:${tok.name}`, i)) return true;
  const next = st.tokens[i + 1];
  if (next === undefined || next.kind !== 'textRun') return true;
  if (/^[ \t]*\n/.test(next.value) || next.value.startsWith(':')) return true;
  return /^[ \t]*$/.test(next.value) && st.tokens[i + 2]?.kind === 'captureOpen';
}

function isSingleLineHeader(st: StrayState, i: number): boolean {
  const next = st.tokens[i + 1];
  return next?.kind === 'textRun' && /^:(?![ \t]*\n)/.test(next.value);
}

function hasCloserAfter(st: StrayState, key: string, i: number): boolean {
  return (st.closers.get(key) ?? []).some((at) => at > i);
}

function insideDef(st: StrayState): boolean {
  return st.scopes.some((s) => s.type === 'def');
}

// `name@` / `name#` close the nearest open scope of that name; with none
// open they are prose — an email address, "C#", a URL fragment.
function onClose(st: StrayState, i: number, type: Scope['type'], name: string): number {
  const at = findScope(st, (s) => s.type === type && s.name === name);
  if (at >= 0) {
    st.scopes.length = at;
    return keep(st, i);
  }
  return looksLikeTypoClose(st, i, type) ? keep(st, i) : demote(st, i, i);
}

// Inside an open node, a free-standing `wrong@` is a mistyped closer —
// keep it so the parser reports E_MISMATCHED_CLOSE. Glued to more text
// (`jane@uni.edu`) it is prose.
function looksLikeTypoClose(st: StrayState, i: number, type: Scope['type']): boolean {
  if (type !== 'node' || !st.scopes.some((s) => s.type === 'node')) return false;
  const loc = st.tokens[i].loc;
  const after = st.source.charAt(loc.offset + loc.length);
  return after === '' || /\s/.test(after);
}

function findScope(st: StrayState, match: (s: Scope) => boolean): number {
  for (let k = st.scopes.length - 1; k >= 0; k -= 1) {
    if (match(st.scopes[k])) return k;
  }
  return -1;
}

// `!!` closes value blocks only: the innermost definition without its own
// `name#` closer, or a `@name(…):` value-block use. It never closes an
// ordinary node use — elsewhere it is two exclamation marks. A scope with
// its own closer stops the search.
function onBangBang(st: StrayState, i: number): number {
  const line = st.tokens[i].loc.line;
  for (let k = st.scopes.length - 1; k >= 0; k -= 1) {
    const s = st.scopes[k];
    if (s.type === 'node') {
      if (s.valueBlock) return closeScope(st, i, k);
      // A node opened on this line can't be closed by `!!`, and its closer
      // may belong to a later use (`+#bib: @cite(…) !!`): look past it.
      if (s.closable && s.line !== line) break;
      continue;
    }
    if (s.closable) break;
    return closeScope(st, i, k);
  }
  return demote(st, i, i);
}

function closeScope(st: StrayState, i: number, k: number): number {
  st.scopes.length = k;
  return keep(st, i);
}

function endSingleLineDefs(st: StrayState): void {
  st.scopes = st.scopes.filter((s) => !(s.type === 'def' && s.singleLine));
}

// ---------------------------------------------------------------------------
// Statements and parens.
// ---------------------------------------------------------------------------

function onStatementOpen(st: StrayState, i: number): number {
  const kw = st.tokens[i + 1];
  const name = kw?.kind === 'keyword' ? kw.name : '';
  if ((name === 'if' || name === 'each') && isStatementHeader(st, i + 2)) {
    st.statements += 1;
    return keepThrough(st, i, findOnLine(st, i, 'parenClose'));
  }
  if ((name === 'else' || name === 'end') && st.statements > 0 &&
      st.tokens[i + 2]?.kind === 'parenClose') {
    if (name === 'end') st.statements -= 1;
    return keepThrough(st, i, i + 2);
  }
  return demote(st, i, findOnLine(st, i, 'parenClose') ?? i);
}

// A real header names its subject straight away: `(if @x …)`,
// `(each @xs …)`, or a capture `(if ::met:: …)` (lexed as text here).
function isStatementHeader(st: StrayState, i: number): boolean {
  let j = i;
  const t = st.tokens[j];
  if (t?.kind === 'textRun' && /^[ \t]*::\w/.test(t.value)) return true;
  if (t?.kind === 'textRun' && /^[ \t]+$/.test(t.value)) j += 1;
  const subject = st.tokens[j]?.kind;
  return subject === 'nodeOpen' || subject === 'interpolationOpen';
}

function keepThrough(st: StrayState, from: number, to: number | null): number {
  const last = to ?? from;
  for (let k = from; k <= last; k += 1) st.out.push(st.tokens[k]);
  return last + 1;
}

function onParenClose(st: StrayState, i: number): number {
  if (st.parens === 0) return demote(st, i, i);
  st.parens -= 1;
  return keep(st, i);
}

// ---------------------------------------------------------------------------
// Pipes and capture lists.
// ---------------------------------------------------------------------------

function onDelimited(
  st: StrayState, i: number, closer: TokenKind, legit: boolean,
): number {
  const end = findInParagraph(st, i, closer);
  if (legit) return keepThrough(st, i, end);
  return demote(st, i, end ?? i);
}

// Pipe params follow their node (`@x |…|`, `@x |…| |…|`), or sit at the
// start of a line inside an open node's body (mid-body scatter).
function isPipeParam(st: StrayState, i: number): boolean {
  const prev = lastSignificant(st);
  if (prev === 'nodeOpen' || prev === 'pipeClose' || prev === 'accessSegment') return true;
  return startsLine(st, i) && st.scopes.some((s) => s.type === 'node');
}

function startsLine(st: StrayState, i: number): boolean {
  const before = st.source.slice(0, st.tokens[i].loc.offset);
  return /(^|\n)[ \t]*$/.test(before);
}

// `||captures||` follow a def header (`#x ||a||`, `#x: ||a||`); an empty
// `||` may also follow a node.
function isCaptureList(st: StrayState): boolean {
  const prev = lastSignificant(st, /^:?\s*$/);
  return prev === 'hashOpen' || prev === 'nodeOpen';
}

function lastSignificant(st: StrayState, skip = /^\s*$/): TokenKind | undefined {
  for (let k = st.out.length - 1; k >= 0; k -= 1) {
    const t = st.out[k];
    if (t.kind !== 'textRun' || !skip.test(t.value)) return t.kind;
  }
  return undefined;
}

function findOnLine(st: StrayState, i: number, kind: TokenKind): number | null {
  const line = st.tokens[i].loc.line;
  for (let k = i + 1; k < st.tokens.length; k += 1) {
    const t = st.tokens[k];
    if (t.kind === kind) return k;
    if (t.kind === 'paragraphBreak' || t.loc.line !== line) return null;
  }
  return null;
}

function findInParagraph(st: StrayState, i: number, kind: TokenKind): number | null {
  for (let k = i + 1; k < st.tokens.length; k += 1) {
    const t = st.tokens[k];
    if (t.kind === kind) return k;
    if (t.kind === 'paragraphBreak' || t.kind === 'eof') return null;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Merge adjacent textRuns left behind by demotion.
// ---------------------------------------------------------------------------

function mergeTextRuns(tokens: Token[]): Token[] {
  const out: Token[] = [];
  for (const tok of tokens) {
    const prev = out[out.length - 1];
    if (tok.kind === 'textRun' && prev?.kind === 'textRun' && touches(prev, tok)) {
      out[out.length - 1] = joinRuns(prev, tok);
    } else {
      out.push(tok);
    }
  }
  return out;
}

function touches(a: Token, b: Token): boolean {
  return a.loc.offset + a.loc.length === b.loc.offset;
}

function joinRuns(a: TextRun, b: TextRun): TextRun {
  return {
    kind: 'textRun',
    value: a.value + b.value,
    loc: { ...a.loc, length: b.loc.offset + b.loc.length - a.loc.offset },
  };
}
