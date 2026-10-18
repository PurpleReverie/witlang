// Shape of a node use: bodied, self-closing (`@x(…)`), or bare (`@x`),
// and the constructors for the two body-less shapes. See parser-nodes.ts.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import type { NodeUse, Param } from './ast.js';
import type { TokenCursor } from './parser-cursor.js';
import type { NodeOpen, Token } from './tokens.js';

// ---------------------------------------------------------------------------
// Shape detection.
// ---------------------------------------------------------------------------

export type Shape = 'self' | 'bare' | 'bodied';

// The stray pass pairs every `name@` with the nearest open of that name
// (parser-stray-scopes.ts). A paired open has a body; an unpaired one has
// none — unless it opens a block whose body follows on the next lines, in
// which case parseBodied reports E_UNCLOSED_NODE. A closeless name (void
// core name, or a definition without a body slot) never opens a block.
export function detectShape(
  cursor: TokenCursor,
  open: NodeOpen,
  paramsSource: NodeUse['paramsSource'],
  inline: boolean,
): Shape {
  if (open.paired) return 'bodied';
  if (open.closeless) return 'bare';
  if (paramsSource !== 'none') return 'self';
  if (inline) return 'bare';
  return atParagraphEnd(cursor) ? 'bare' : 'bodied';
}

function atParagraphEnd(cursor: TokenCursor): boolean {
  const tok = cursor.current();
  // W-15: a bare `@name` at end of a def body should self-close. The
  // surrounding closer (`name#` hash-close, `!!`, next def opener) is
  // an implicit paragraph boundary for shape-detection purposes.
  // C11: so does the close of an enclosing node (`@div\n@bib\ndiv@`) and
  // the `(end)` / `(else)` of an enclosing statement.
  return tok.kind === 'paragraphBreak' ||
         tok.kind === 'eof' ||
         tok.kind === 'hashClose' ||
         tok.kind === 'bangBang' ||
         tok.kind === 'hashOpen' ||
         tok.kind === 'additivePrefix' ||
         tok.kind === 'nodeClose' ||
         (tok.kind === 'parenStatementOpen' && endsStatement(cursor.peek(1)));
}

function endsStatement(tok: Token): boolean {
  return tok.kind === 'keyword' && (tok.name === 'end' || tok.name === 'else');
}

// ---------------------------------------------------------------------------
// Self-closing / bare construction.
// ---------------------------------------------------------------------------

export function makeSelfClosing(
  open: NodeOpen,
  access: string[] | undefined,
  params: Param[],
  paramsSource: NodeUse['paramsSource'],
  inline: boolean,
): NodeUse {
  return {
    kind: 'nodeUse',
    name: open.name,
    access,
    params,
    paramsSource,
    body: null,
    inline,
    closeStyle: 'parens',
    loc: open.loc,
  };
}

export function makeBare(
  open: NodeOpen,
  access: string[] | undefined,
  params: Param[],
  paramsSource: NodeUse['paramsSource'],
): NodeUse {
  return {
    kind: 'nodeUse',
    name: open.name,
    access,
    params,
    paramsSource,
    body: null,
    inline: true,
    closeStyle: 'bare',
    loc: open.loc,
  };
}

