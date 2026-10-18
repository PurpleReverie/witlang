// A definition header: `#cite(author, year)`, `#link(literal href, label)`.
// It names the definition's parameters in order — positional values bind
// in this order — and marks the ones whose values are used exactly as
// written (`literal`). `body` is reserved for the body slot `::body::`.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import type { HeaderParam } from './ast.js';
import { ErrorCode } from './errors.js';
import type { TokenCursor } from './parser-cursor.js';
import { ParseError } from './parser-errors.js';
import type { ParenArgs } from './tokens.js';

export function consumeHeader(cursor: TokenCursor): HeaderParam[] | null {
  const tok = cursor.current();
  if (tok.kind !== 'parenArgs') return null;
  cursor.advance();
  return tok.raw.split(/[,\n]/)
    .map((s) => s.trim())
    .filter((s) => s !== '' && !s.startsWith('~'))
    .map((entry) => headerParam(entry, tok));
}

function headerParam(entry: string, tok: ParenArgs): HeaderParam {
  const m = /^(?:(literal)\s+)?([A-Za-z_][\w-]*)$/.exec(entry);
  if (m === null) {
    throw new ParseError(
      ErrorCode.E_MALFORMED_HEADER,
      `malformed parameter "${entry}" — write a name, optionally "literal name"`,
      tok.loc,
    );
  }
  if (m[2] === 'body') {
    throw new ParseError(
      ErrorCode.E_RESERVED_PARAM,
      '`body` is reserved for the body slot ::body:: — name the parameter differently',
      tok.loc,
    );
  }
  return { name: m[2]!, literal: m[1] === 'literal' };
}
