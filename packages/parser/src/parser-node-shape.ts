// Shape of a node use: bodied, self-closing (`@x(…)`), or bare (`@x`),
// and the constructors for the two body-less shapes. See parser-nodes.ts.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import type { NodeUse, Param } from './ast.js';
import type { TokenCursor } from './parser-cursor.js';
import type { NodeOpen } from './tokens.js';

// ---------------------------------------------------------------------------
// Shape detection.
// ---------------------------------------------------------------------------

export type Shape = 'self' | 'bare' | 'bodied';

export function detectShape(
  cursor: TokenCursor,
  name: string,
  paramsSource: NodeUse['paramsSource'],
  inline: boolean,
): Shape {
  // Structural shape wins over the downstream closer-search.
  //   - parens form: self-closing per 05-nodes-parens spec (parens
  //     close the node at `)`). The only exception is the
  //     parens-then-body shape (`@x(p) body x@` on one paragraph),
  //     pinned by fixture 05-nodes-parens/parens-then-body.wit: a
  //     matching close in the SAME paragraph promotes to bodied.
  //   - pipes form (inline) self-closes when no closer is present.
  //   - otherwise: a matching `name@` in scope means bodied. A bare
  //     `@name` with no close is a bare reference both inline and at
  //     block position when nothing follows on the paragraph; a block
  //     `@name` followed by body bytes with no close stays bodied so
  //     parseBodied can diagnose the unclosed error.
  // Parens are self-closing by default (`@img(src x)`), and promote to
  // bodied when a matching close exists. Inline: only within the paragraph.
  // Block: anywhere ahead — so a `@div(class x) … div@` container may span
  // blank lines between its children, like any other block-form node.
  if (paramsSource === 'parens') {
    return hasMatchingClose(cursor, name, inline) ? 'bodied' : 'self';
  }
  if (paramsSource === 'pipes' && inline) {
    return hasMatchingClose(cursor, name, true) ? 'bodied' : 'self';
  }
  // W-5: block-position pipe-form `@x |a v|` followed by a paragraph
  // break and ANOTHER `@x ...` use of the same name — the later close
  // (`x@`) belongs to the next invocation, not this one. The pipe-form
  // should self-close here.
  if (paramsSource === 'pipes' && atParagraphEnd(cursor) &&
      nextParagraphStartsWithSameNodeOpen(cursor, name)) {
    return 'bare';
  }
  if (hasMatchingClose(cursor, name, inline)) return 'bodied';
  if (inline) return 'bare';
  return atParagraphEnd(cursor) ? 'bare' : 'bodied';
}

function atParagraphEnd(cursor: TokenCursor): boolean {
  const tok = cursor.current();
  // W-15: a bare `@name` at end of a def body should self-close. The
  // surrounding closer (`name#` hash-close, `!!`, next def opener) is
  // an implicit paragraph boundary for shape-detection purposes — it
  // ends the containing context so the bare ref can't possibly have
  // a body within the def.
  return tok.kind === 'paragraphBreak' ||
         tok.kind === 'eof' ||
         tok.kind === 'hashClose' ||
         tok.kind === 'bangBang' ||
         tok.kind === 'hashOpen' ||
         tok.kind === 'additivePrefix';
}

// W-5: peek past the upcoming paragraphBreak and check whether the
// first content token is another nodeOpen of the same name.
function nextParagraphStartsWithSameNodeOpen(
  cursor: TokenCursor, name: string,
): boolean {
  let i = 0;
  // Skip the current paragraphBreak run.
  while (cursor.peek(i).kind === 'paragraphBreak') i += 1;
  const tok = cursor.peek(i);
  return tok.kind === 'nodeOpen' && tok.name === name;
}

function hasMatchingClose(
  cursor: TokenCursor,
  name: string,
  inline: boolean,
): boolean {
  // Block context: search through the entire remaining stream.
  // Inline context: limit search to the current paragraph.
  let i = 0;
  while (true) {
    const tok = cursor.peek(i);
    if (tok.kind === 'eof') return false;
    if (inline && tok.kind === 'paragraphBreak') return false;
    if (tok.kind === 'nodeClose' && tok.name === name) return true;
    i += 1;
  }
}

// ---------------------------------------------------------------------------
// Self-closing / bare construction.
// ---------------------------------------------------------------------------

export function makeSelfClosing(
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
    inline: false,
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

