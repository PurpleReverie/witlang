// Errors for 0.2 forms removed in 0.3. `wit migrate <file>` rewrites them.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import { ErrorCode } from './errors.js';
import type { Loc } from './loc.js';
import { ParseError } from './parser-errors.js';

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
