// Errors for `(if …)` / `(each …)` statements.
//
// Both used to be silent: a header the parser could not read leaked its
// leftover tokens into the body, and a missing `(end)` swallowed the rest
// of the document. Either way the eventual error (if any) pointed far from
// the cause.

import { ErrorCode } from './errors.js';
import type { Loc } from './loc.js';
import { ParseError } from './parser-errors.js';
import type { Token } from './tokens.js';

export function unclosedStatement(openLoc: Loc): ParseError {
  return new ParseError(
    ErrorCode.E_UNCLOSED_STATEMENT,
    'missing (end) for the statement opened here',
    openLoc,
  );
}

// `next` is the token where the header stopped making sense.
export function malformedHeader(next: Token, openLoc: Loc): ParseError {
  const capture = next.kind === 'textRun' && next.value.includes('::');
  return new ParseError(
    ErrorCode.E_MALFORMED_STATEMENT,
    capture
      ? 'a condition cannot test a capture (`::name::`) yet — test a data path like `@x.y`'
      : 'malformed statement header — expected `(if @path …)` or `(each @path as name)`',
    openLoc,
  );
}
