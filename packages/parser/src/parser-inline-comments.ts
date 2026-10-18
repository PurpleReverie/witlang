// Inline comments: `~ line` and `~~ block ~~/`. A stray block-comment
// closer or content token renders as its literal text.

import type { Comment, Text } from './ast.js';
import type { Loc } from './loc.js';
import type { TokenCursor } from './parser-cursor.js';
import type {
  BlockCommentClose, BlockCommentContent, BlockCommentOpen, LineComment,
} from './tokens.js';

export function parseInlineComment(cursor: TokenCursor): Comment {
  const tok = cursor.current();
  if (tok.kind === 'lineComment') return takeLineComment(cursor);
  return takeBlockComment(cursor);
}

export function takeLineComment(cursor: TokenCursor): Comment {
  const tok = cursor.advance() as LineComment;
  return { kind: 'comment', text: tok.text, inline: true, loc: tok.loc };
}

export function takeBlockComment(cursor: TokenCursor): Comment {
  const open = cursor.advance() as BlockCommentOpen;
  const text = consumeBlockBody(cursor);
  const closeLoc = consumeBlockClose(cursor, open.loc);
  return {
    kind: 'comment',
    text,
    inline: true,
    loc: spanLoc(open.loc, closeLoc),
  };
}

function consumeBlockBody(cursor: TokenCursor): string {
  let text = '';
  while (!cursor.isAtEnd()) {
    const tok = cursor.current();
    if (tok.kind === 'blockCommentContent') {
      cursor.advance();
      text += (tok as BlockCommentContent).text;
      continue;
    }
    return text;
  }
  return text;
}

function consumeBlockClose(cursor: TokenCursor, openLoc: Loc): Loc {
  const tok = cursor.current();
  if (tok.kind === 'blockCommentClose') {
    cursor.advance();
    return (tok as BlockCommentClose).loc;
  }
  // Unclosed at parser level should not happen (lexer raises first), but
  // be defensive — fall back to the open's loc.
  return openLoc;
}

export function contentAsText(cursor: TokenCursor): Text {
  // Stray BlockCommentContent without a preceding open — render literal.
  const tok = cursor.advance() as BlockCommentContent;
  return { kind: 'text', value: tok.text, loc: tok.loc };
}

export function closerAsText(cursor: TokenCursor): Text {
  // Stray BlockCommentClose token — render literal `~~/`.
  const tok = cursor.advance() as BlockCommentClose;
  return { kind: 'text', value: '~~/', loc: tok.loc };
}

function spanLoc(start: Loc, end: Loc): Loc {
  return {
    file: start.file,
    line: start.line,
    col: start.col,
    offset: start.offset,
    length: end.offset + end.length - start.offset,
  };
}
