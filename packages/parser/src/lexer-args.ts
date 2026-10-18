// Parameters glued to a name — `@name(…)`, `#name(…)` — lexed as ONE raw
// token. Splitting into params needs to know the node's declared
// parameters (a value runs until the next `key:` the node declares), which
// the lexer can't see; parser-args.ts splits the raw text.
//
// Inside the parens, parentheses balance (`href: …/Mercury_(planet)`),
// `\` escapes the next character, and params may span lines. A blank line
// before the closing `)` is E_UNCLOSED_PAREN at the `(`, so a forgotten
// `)` can never swallow the rest of the document.
//
// A glued `(` that starts a statement — `@a(if @a.last)`, `@x(end)` — is
// not parameters; the statement lexer takes it.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import { ErrorCode } from './errors.js';
import { advance, LexerError, locFrom, snapshot } from './lexer-internals.js';
import type { LexState } from './lexer-internals.js';
import type { ParenArgs } from './tokens.js';

export function isGluedStatement(src: string, openAt: number): boolean {
  return /^\((?:(?:if|each)[ \t]|(?:else|end)\))/.test(src.slice(openAt, openAt + 6));
}

// Offset just past the `)` matching the `(` at `openAt`, or -1 when a
// blank line or the end of input comes first.
export function findArgsEnd(src: string, openAt: number): number {
  let depth = 1;
  for (let i = openAt + 1; i < src.length; i += 1) {
    const c = src.charAt(i);
    if (c === '\\') { i += 1; continue; }
    if (c === '(') depth += 1;
    else if (c === ')' && --depth === 0) return i + 1;
    else if (c === '\n' && /^[ \t]*(\n|$)/.test(src.slice(i + 1))) return -1;
  }
  return -1;
}

// Consume `(…)` at the cursor and push a parenArgs token.
export function lexParenArgs(state: LexState): void {
  const openAt = state.cur.offset;
  const end = findArgsEnd(state.src, openAt);
  const start = snapshot(state.cur);
  if (end === -1) throwUnclosed(state, start);
  while (state.cur.offset < end) advance(state);
  const tok: ParenArgs = {
    kind: 'parenArgs',
    raw: state.src.slice(openAt + 1, end - 1),
    rawOffset: openAt + 1,
    loc: locFrom(state.file, start, state.cur),
  };
  state.tokens.push(tok);
}

function throwUnclosed(state: LexState, start: ReturnType<typeof snapshot>): never {
  throw new LexerError(
    ErrorCode.E_UNCLOSED_PAREN,
    'unclosed `(` — close the parameters before the next blank line',
    locFrom(state.file, start, start),
  );
}
