// Stray pass: node uses and definitions — open scopes, their closers,
// and `!!`. See parser-stray.ts.

import {
  demote, findScope, hasCloserAfter, keep, startsLine,
  type Scope, type StrayState,
} from './parser-stray-state.js';
import type { NodeOpen } from './tokens.js';
import { defEnd, usesBodyCapture } from './parser-closeless.js';
import { endLineDefAtLineEnd } from './parser-stray-line-def.js';
import { demoteInlineMark, isCitation, isStrayInlineMark } from './parser-stray-inline.js';

// Every open is a candidate for the next `name@` close (nearest open wins).
// Closeless names (void core names, definitions without a body slot) still
// pair, so a close given to one is reported (E_BODY_WITHOUT_SLOT) instead
// of becoming stray text; an empty `@hr hr@` is harmless.
export function onNodeOpen(st: StrayState, i: number, name: string): number {
  const tok = st.tokens[i] as NodeOpen;
  if (isCitation(st, i)) tok.closeless = true;
  else if (isStrayInlineMark(st, i)) return demoteInlineMark(st, i);
  if (st.closeless.has(name)) tok.closeless = true;
  const valueBlock = opensValueBlock(st, i);
  st.scopes.push({
    type: 'node', name, line: tok.loc.line, index: i, valueBlock,
    inline: !startsLine(st, i),
    closable: !valueBlock && hasCloserAfter(st, `node:${name}`, i), singleLine: false,
  });
  return keep(st, i);
}

// `@name(…):` ending its line, with a `!!` alone on a later line, opens a
// value block. The `:` is dropped here; the `!!` becomes the use's `name@`
// close.
function opensValueBlock(st: StrayState, i: number): boolean {
  const colon = st.tokens[i + 2];
  if (st.tokens[i + 1]?.kind !== 'parenArgs' || colon?.kind !== 'textRun') return false;
  const m = /^:[ \t]*(?=\n|$)/.exec(colon.value);
  if (m === null || !startsLine(st, i)) return false;
  if (!st.tokens.some((t, k) => k > i && t.kind === 'bangBang' && ownLine(st, k))) {
    return false;
  }
  const cut = m[0].length;
  st.tokens[i + 2] = {
    kind: 'textRun', value: colon.value.slice(cut),
    loc: { ...colon.loc, col: colon.loc.col + cut, offset: colon.loc.offset + cut,
      length: colon.loc.length - cut },
  };
  return true;
}

export function onAdditive(st: StrayState, i: number): number {
  const next = st.tokens[i + 1];
  if (next?.kind === 'hashOpen' && isDefHeader(st, i + 1)) return keep(st, i);
  return demote(st, i, next?.kind === 'hashOpen' ? i + 1 : i);
}

export function onHashOpen(st: StrayState, i: number): number {
  const tok = st.tokens[i];
  if (tok.kind !== 'hashOpen' || !isDefHeader(st, i)) return demote(st, i, i);
  const singleLine = isSingleLineHeader(st, i);
  if (singleLine) endLineDefAtLineEnd(st, i);
  st.scopes.push({
    type: 'def', name: tok.name, line: tok.loc.line,
    closable: hasCloserAfter(st, `def:${tok.name}`, i),
    singleLine,
    bodyCapture: usesBodyCapture(st.tokens, i + 1, defEnd(st.tokens, i, tok.name)),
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

// `#x: value` on one line. A `#x:` ending its line opens a value block;
// read the source, since a line break before a structure (`(h2 …`) is
// lexed as a block boundary, not kept in the colon's text.
function isSingleLineHeader(st: StrayState, i: number): boolean {
  const j = st.tokens[i + 1]?.kind === 'parenArgs' ? i + 2 : i + 1; // `#x(a):`
  const next = st.tokens[j];
  if (next?.kind !== 'textRun') return false;
  const written = st.source.slice(next.loc.offset, next.loc.offset + next.loc.length);
  return /^:(?![ \t]*(\n|$))/.test(written);
}

// `name@` / `name#` close the nearest open scope of that name; with none
// open they are prose — an email address, "C#", a URL fragment.
export function onClose(st: StrayState, i: number, type: Scope['type'], name: string): number {
  const at = findScope(st, (s) => s.type === type && s.name === name);
  if (at >= 0) {
    markPaired(st, st.scopes[at]!, i);
    st.scopes.length = at;
    return keep(st, i);
  }
  return looksLikeTypoClose(st, i, type) ? keep(st, i) : demote(st, i, i);
}

// Inside an open node, a free-standing `wrong@` is a mistyped closer —
// keep it so the parser reports E_MISMATCHED_CLOSE — when the open is
// waiting for a close, or the `wrong@` stands alone on its line. Mid-line
// after an open that never closes (`the @code style@ block`), or glued to
// more text (`jane@uni.edu`), it is prose.
function looksLikeTypoClose(st: StrayState, i: number, type: Scope['type']): boolean {
  if (type !== 'node' || !st.scopes.some((s) => s.type === 'node')) return false;
  const loc = st.tokens[i].loc;
  const rest = st.source.slice(loc.offset + loc.length);
  if (rest !== '' && !/^\s/.test(rest)) return false;
  const ownLine = startsLine(st, i) && /^[ \t]*(\n|$)/.test(rest);
  return ownLine || st.scopes.some((s) => s.type === 'node' && s.closable);
}

// `!!` closes value blocks only: the innermost definition without its own
// `name#` closer, or a `@name(…):` value-block use. It never closes an
// ordinary node use — elsewhere it is two exclamation marks. A scope with
// its own closer stops the search.
export function onBangBang(st: StrayState, i: number): number {
  const line = st.tokens[i].loc.line;
  for (let k = st.scopes.length - 1; k >= 0; k -= 1) {
    const s = st.scopes[k];
    if (s.type === 'node') {
      if (s.valueBlock) return ownLine(st, i) ? closeValueBlock(st, i, k) : demote(st, i, i);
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

function ownLine(st: StrayState, i: number): boolean {
  const loc = st.tokens[i].loc;
  const rest = st.source.slice(loc.offset + loc.length);
  return startsLine(st, i) && /^[ \t]*(\n|$)/.test(rest);
}

function closeValueBlock(st: StrayState, i: number, k: number): number {
  const scope = st.scopes[k]!;
  st.tokens[i] = { kind: 'nodeClose', name: scope.name, loc: st.tokens[i].loc };
  markPaired(st, scope, i);
  return closeScope(st, i, k);
}

function closeScope(st: StrayState, i: number, k: number): number {
  st.scopes.length = k;
  return keep(st, i);
}

function markPaired(st: StrayState, scope: Scope, closeAt: number): void {
  if (scope.index === undefined) return;
  const open = st.tokens[scope.index] as NodeOpen;
  const close = st.tokens[closeAt]!.loc;
  open.paired = true;
  open.closeEnd = close.offset + close.length;
}

// A paragraph break ends one-line definitions and node uses opened
// mid-line: their closers can't be in a later paragraph.
export function endParagraphScopes(st: StrayState): void {
  st.scopes = st.scopes.filter((s) =>
    !(s.type === 'def' && s.singleLine) && !(s.type === 'node' && s.inline));
}
