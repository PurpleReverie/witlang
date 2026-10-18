// Errors for 0.2 forms removed in 0.3. `wit migrate <file>` rewrites them.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import { ErrorCode } from './errors.js';
import type { Loc } from './loc.js';
import { ParseError } from './parser-errors.js';
import type { TokenCursor } from './parser-cursor.js';

// `@x |k v|` params or a `#x ||a, b||` capture list.
export function pipeSyntaxRemoved(loc: Loc, captureList: boolean): ParseError {
  return new ParseError(
    ErrorCode.E_PIPE_SYNTAX_REMOVED,
    captureList
      ? 'capture lists `||a, b||` were removed — write a header: `#name(a, b)` (wit migrate rewrites it)'
      : 'pipe params `|k v|` were removed — write `@name(k: v)` (wit migrate rewrites it)',
    loc,
  );
}

// `@x { k: v }` used as a call.
export function recordArgRemoved(loc: Loc): ParseError {
  return new ParseError(
    ErrorCode.E_REMOVED_SYNTAX,
    'a `{ … }` call was removed — write `@name(k: v)` (wit migrate rewrites it)',
    loc,
  );
}

// After a use's name (and parens): a pipe run or a `{ … }` call is the
// removed 0.2 form. (Pipes in prose never get here — the stray pass
// demoted them to text.)
export function rejectRemovedParams(cursor: TokenCursor): void {
  let i = 0;
  while (isBlank(cursor, i)) i += 1;
  const tok = cursor.peek(i);
  if (tok.kind === 'pipeOpen' || tok.kind === 'captureOpen') throw pipeSyntaxRemoved(tok.loc, false);
  if (cursor.current().kind !== 'recordArg') return;
  const loc = cursor.current().loc;
  const lead = /^[ \t]*/.exec(cursor.source().slice(loc.offset))![0].length;
  throw recordArgRemoved({ ...loc, col: loc.col + lead, offset: loc.offset + lead });
}

function isBlank(cursor: TokenCursor, i: number): boolean {
  const tok = cursor.peek(i);
  return tok.kind === 'textRun' && /^\s+$/.test(tok.value);
}
