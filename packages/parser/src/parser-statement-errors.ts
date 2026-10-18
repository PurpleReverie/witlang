// Errors for `(if …)` / `(each …)` statements.
//
// Both used to be silent: a header the parser could not read leaked its
// leftover tokens into the body, and a missing `(end)` swallowed the rest
// of the document. Either way the eventual error (if any) pointed far from
// the cause.

import { ErrorCode } from './errors.js';
import type { Loc } from './loc.js';
import { ParseError } from './parser-errors.js';
import type { Block } from './ast.js';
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
  if (next.kind === 'keyword' && next.name === 'equals') {
    return new ParseError(
      ErrorCode.E_MALFORMED_STATEMENT,
      '`equals` was removed — write `is` (wit migrate rewrites it)',
      openLoc,
    );
  }
  const capture = next.kind === 'textRun' && next.value.includes('::');
  return new ParseError(
    ErrorCode.E_MALFORMED_STATEMENT,
    capture
      ? 'a condition cannot test a capture (`::name::`) yet — test a data path like `@x.y`'
      : 'malformed statement header — expected `(if @path …)` or `(each @path as name)`',
    openLoc,
  );
}

// Definitions are collected, and referenced files read, before anything is
// evaluated, so one inside a conditional or loop would apply whatever the
// condition said. Reject it; the condition belongs inside the definition.
export function noDefinitions(blocks: Block[]): Block[] {
  const def = blocks.find((b) => b.kind === 'nodeDef' || b.kind === 'dataDef' || b.kind === 'reference');
  if (def === undefined) return blocks;
  throw new ParseError(
    ErrorCode.E_CONDITIONAL_DEFINITION,
    def.kind === 'reference'
      ? 'a reference cannot sit inside (if …) or (each …) — referenced files are read before any condition'
      : 'a definition cannot sit inside (if …) or (each …) — put the condition inside the definition',
    def.loc,
  );
}
