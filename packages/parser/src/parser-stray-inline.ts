// Stray pass: an inline mark (`@code`, `@em`, …) opened inside a line with
// no close later in its paragraph can't be a use — `Use @code accent @ here`
// would render an empty <code> and the words beside it. It goes back to
// its source text. See parser-stray.ts.

import { demote, type StrayState } from './parser-stray-state.js';
import type { NodeOpen } from './tokens.js';

const INLINE_MARKS = new Set([
  'em', 'strong', 'code', 'u', 's', 'sub', 'sup', 'mark', 'small', 'a', 'span', 'cite', 'fn',
]);

// `@cite(weil, p. 117)` with no `cite@` in its paragraph is a citation,
// which takes no body; `@cite Gravity and Grace cite@` is the <cite> mark.
export function isCitation(st: StrayState, i: number): boolean {
  const tok = st.tokens[i] as NodeOpen;
  return tok.name === 'cite' && st.tokens[i + 1]?.kind === 'parenArgs' && !closesInParagraph(st, i, 'cite');
}

export function isStrayInlineMark(st: StrayState, i: number): boolean {
  const tok = st.tokens[i] as NodeOpen;
  if (!INLINE_MARKS.has(tok.name) || tok.parenForm !== undefined || st.closeless.has(tok.name)) return false;
  if (localNames(st).has(tok.name)) return false; // `(each @xs as a)@a(end)`
  const next = st.tokens[i + 1];
  if (next?.kind === 'dot' || next?.kind === 'accessSegment') return false; // `@em.x` is data
  if (removedFormFollows(st, argsEnd(st, i))) return false;   // reported as removed syntax
  if (restOfLineEmpty(st, argsEnd(st, i))) return false;      // a block body below
  return !closesInParagraph(st, i, tok.name);
}

export function demoteInlineMark(st: StrayState, i: number): number {
  return demote(st, i, argsEnd(st, i));
}

// A 0.2 `|k v|` or `{ … }` call after the name is reported, not demoted.
function removedFormFollows(st: StrayState, k: number): boolean {
  let j = k + 1;
  while (st.tokens[j]?.kind === 'textRun' && /^[ \t]+$/.test((st.tokens[j] as { value: string }).value)) j += 1;
  const kind = st.tokens[j]?.kind;
  return kind === 'pipeOpen' || kind === 'captureOpen' || kind === 'recordArg';
}

// Names this file gives a meaning: definitions, their header parameters,
// and loop variables. `@a` there is that name, not a stray link.
const LOCAL_NAMES = new WeakMap<StrayState, Set<string>>();

function localNames(st: StrayState): Set<string> {
  const cached = LOCAL_NAMES.get(st);
  if (cached !== undefined) return cached;
  const names = new Set<string>();
  st.tokens.forEach((t, k) => {
    if (t.kind === 'hashOpen') names.add(t.name);
    const prev = st.tokens[k - 1];
    if (t.kind === 'parenArgs' && prev?.kind === 'hashOpen') {
      for (const p of t.raw.split(',')) names.add(p.trim().replace(/^literal\s+/, ''));
    }
    if (t.kind === 'textRun' && prev?.kind === 'keyword' && prev.name === 'as') names.add(t.value.trim());
  });
  LOCAL_NAMES.set(st, names);
  return names;
}

function argsEnd(st: StrayState, i: number): number {
  return st.tokens[i + 1]?.kind === 'parenArgs' ? i + 1 : i;
}

function restOfLineEmpty(st: StrayState, k: number): boolean {
  const loc = st.tokens[k]!.loc;
  return /^[ \t]*(\n|$)/.test(st.source.slice(loc.offset + loc.length));
}

function closesInParagraph(st: StrayState, i: number, name: string): boolean {
  for (let k = i + 1; k < st.tokens.length; k += 1) {
    const t = st.tokens[k]!;
    if (t.kind === 'paragraphBreak' || t.kind === 'eof') return false;
    if (t.kind === 'nodeClose' && t.name === name) return true;
  }
  return false;
}
