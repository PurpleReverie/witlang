// Stray pass: statements, parens, pipes and capture lists.
// See parser-stray.ts.

import type { TokenKind } from './tokens.js';
import {
  demote, findInParagraph, findOnLine, keep, keepThrough, lastSignificant,
  startsLine, type StrayState,
} from './parser-stray-state.js';

export function onStatementOpen(st: StrayState, i: number): number {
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

export function onParenClose(st: StrayState, i: number): number {
  if (st.parens === 0) return demote(st, i, i);
  st.parens -= 1;
  return keep(st, i);
}

export function onDelimited(
  st: StrayState, i: number, closer: TokenKind, legit: boolean,
): number {
  const end = findInParagraph(st, i, closer);
  if (legit) return keepThrough(st, i, end);
  return demote(st, i, end ?? i);
}

// Pipe params follow their node (`@x |…|`, `@x |…| |…|`), or sit at the
// start of a line inside an open node's body (mid-body scatter).
export function isPipeParam(st: StrayState, i: number): boolean {
  const prev = lastSignificant(st);
  if (prev === 'nodeOpen' || prev === 'pipeClose' || prev === 'accessSegment') return true;
  return startsLine(st, i) && st.scopes.some((s) => s.type === 'node');
}

// `||captures||` follow a def header (`#x ||a||`, `#x: ||a||`); an empty
// `||` may also follow a node.
export function isCaptureList(st: StrayState): boolean {
  const prev = lastSignificant(st, /^:?\s*$/);
  return prev === 'hashOpen' || prev === 'nodeOpen';
}
