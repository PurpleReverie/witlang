// Parser driver for Wit. Given a source string, lexes it into tokens
// and drives a recursive-descent walk over the token stream, producing
// a Document AST node.
//
// Block kinds recognized at the top-level loop:
// - Paragraph (delegates to parser-inline for child Inline[]).
// - Comment (standalone line / block comments between paragraph breaks).
// - NodeUse `@name ...` (block form).
// - NodeDef `#name ...` (block form, single-line, or value-block).
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import { lex, normalizeNewlines } from './lexer.js';
import { LexerError } from './lexer-internals.js';
import { parseNodeDef } from './parser-defs.js';
import { ParseError } from './parser-errors.js';
import { TokenCursor } from './parser-cursor.js';
import { parseInline, parseInlineComment } from './parser-inline.js';
import { parseNodeUse } from './parser-nodes.js';
import { parseRawNodeUse } from './parser-raw.js';
import { parseScriptBlock } from './parser-script.js';
import { demoteStrayTokens } from './parser-stray.js';
import {
  isStatementStart,
  parseStatementAfterParen,
  type BlockStopFn,
} from './parser-statements.js';
import type {
  Block,
  Comment,
  Document,
  Inline,
  NodeUse,
  ReferenceDirective,
} from './ast.js';
import type { Loc } from './loc.js';
import type { ReferenceDirectiveToken, Token, TokenKind } from './tokens.js';

export { ParseError };

export interface ParseOptions {
  // Names defined without a body slot in other files of the reference
  // graph (see @witlang/runtime scanCloseless): their uses need no close.
  closeless?: Iterable<string>;
  // Names defined anywhere in the reference graph: `(name … name)` opens
  // for them, as it does for a name defined in this file.
  names?: Iterable<string>;
}

export function parse(
  rawSource: string, file: string = '<inline>', options: ParseOptions = {},
): Document {
  // Token offsets index the newline-normalized text, so the cursor's
  // raw-source slices must use the same text.
  const source = normalizeNewlines(rawSource);
  const cursor = new TokenCursor(parserTokens(source, file, options.closeless, options.names), source);
  const children: Block[] = [];
  while (!cursor.isAtEnd()) {
    skipParagraphBreaks(cursor);
    if (cursor.isAtEnd()) break;
    const before = cursor.position();
    const block = parseBlock(cursor);
    if (block !== null) children.push(block);
    if (cursor.position() === before) {
      cursor.advance(); // bail safety — never spin on a stuck token.
    }
  }
  return makeDocument(children, source, file);
}

// The token stream the parser walks: lexed from newline-normalized
// source, with stray structural markers demoted back to prose.
export function parserTokens(
  rawSource: string, file: string = '<inline>', closeless: Iterable<string> = [],
  names: Iterable<string> = [],
): Token[] {
  const source = normalizeNewlines(rawSource);
  const known = [...closeless, ...names];
  return demoteStrayTokens(lexOrThrow(source, file, known), source, closeless);
}

function lexOrThrow(source: string, file: string, names: Iterable<string>): Token[] {
  try {
    return lex(source, file, names);
  } catch (err) {
    if (err instanceof LexerError) {
      throw new ParseError(err.code, err.message, err.loc);
    }
    throw err;
  }
}

function skipParagraphBreaks(cursor: TokenCursor): void {
  while (cursor.match('paragraphBreak') !== null) {
    // consume runs of paragraph breaks between blocks.
  }
}

function parseBlock(cursor: TokenCursor): Block | null {
  const tok = cursor.current();
  if (tok.kind === 'referenceDirective') return parseReferenceDirective(cursor);
  if (tok.kind === 'scriptOpen' && isBlockLevelScript(cursor)) {
    return parseScriptBlock(cursor, false);
  }
  if (tok.kind === 'rawNode' && !tok.inline) return parseRawNodeUse(cursor);
  if (isDefStart(tok.kind)) return parseDefBlock(cursor);
  if (tok.kind === 'nodeOpen' && isBlockBodiedOpen(cursor)) {
    return parseUseBlock(cursor);
  }
  if (isStatementStart(cursor) && headerEndsLine(cursor)) return parseStatementBlock(cursor);
  if (isStandaloneComment(cursor)) return parseStandaloneComment(cursor);
  return parseParagraph(cursor);
}

// A statement is a block only when its header ends its line — `(if @x)`
// with the body below. `(if @draft)Draft.(end)` on one line is inline
// prose and parses as part of a paragraph.
function headerEndsLine(cursor: TokenCursor): boolean {
  for (let i = 0; ; i += 1) {
    const t = cursor.peek(i);
    if (t.kind === 'eof' || t.kind === 'paragraphBreak') return true;
    if (t.kind === 'parenClose') return endsLine(cursor.source(), t.loc.offset + t.loc.length);
  }
}

function isBlockLevelScript(cursor: TokenCursor): boolean {
  // A scriptOpen at the start of a block is a block-level ScriptBlock
  // when nothing follows it on the same paragraph (next non-script
  // tokens are paragraphBreak or EOF). Inline `<% %>` mid-prose is
  // dispatched from parser-inline instead.
  let i = 0;
  while (true) {
    const tok = cursor.peek(i);
    if (tok.kind === 'scriptClose') {
      const after = cursor.peek(i + 1);
      return after.kind === 'paragraphBreak' || after.kind === 'eof';
    }
    if (tok.kind === 'eof' || tok.kind === 'paragraphBreak') return true;
    i += 1;
  }
}

function parseReferenceDirective(cursor: TokenCursor): ReferenceDirective {
  const tok = cursor.advance() as ReferenceDirectiveToken;
  return {
    kind: 'reference',
    path: tok.path,
    loc: tok.loc,
  };
}

function parseStatementBlock(cursor: TokenCursor): Block {
  return parseStatementAfterParen(cursor, { parseBlocks: collectBlocksUntil });
}

function collectBlocksUntil(
  cursor: TokenCursor,
  stop: BlockStopFn,
): Block[] {
  const out: Block[] = [];
  while (!cursor.isAtEnd() && !stop(cursor)) {
    skipParagraphBreaks(cursor);
    if (cursor.isAtEnd() || stop(cursor)) break;
    const before = cursor.position();
    const block = parseBlock(cursor);
    if (block !== null) out.push(block);
    if (cursor.position() === before) break;
  }
  return out;
}

// A `@name` at the start of a block is a block-level use when it fills
// its own lines: its paired close ends a line, or it stands alone on its
// line with a body below (no close → parseNodeUse reports
// E_UNCLOSED_NODE). Otherwise it starts a paragraph and stays inline —
// `@em Crucially em@, the results hold.` A closeless name (void, or a
// definition without a body slot) is always inline content.
function isBlockBodiedOpen(cursor: TokenCursor): boolean {
  const tok = cursor.current();
  if (tok.kind !== 'nodeOpen' || tok.closeless) return false;
  if (tok.paired) return endsLine(cursor.source(), tok.closeEnd ?? 0);
  const next = cursor.peek(1);
  if (next.kind === 'paragraphBreak' || next.kind === 'eof') return true;
  return next.loc.line > tok.loc.line;
}

function endsLine(source: string, offset: number): boolean {
  return /^[ \t]*(\n|$)/.test(source.slice(offset));
}

function isDefStart(kind: TokenKind): boolean {
  return kind === 'hashOpen' || kind === 'additivePrefix';
}

function parseDefBlock(cursor: TokenCursor): Block {
  return parseNodeDef(cursor, {
    parseBlocks: parseDefBlocks,
    parseInline: parseInline,
  });
}

function parseUseBlock(cursor: TokenCursor): Block {
  return parseNodeUse(cursor, {
    inline: false,
    parseBodyInline: parseInline,
    parseBodyBlocks: parseUseBodyBlocks,
  });
}

function parseUseBodyBlocks(
  cursor: TokenCursor,
  stopName: string,
): (Block | Inline)[] {
  return collectBlocksUntilNodeClose(cursor, stopName);
}

function collectBlocksUntilNodeClose(
  cursor: TokenCursor,
  stopName: string,
): (Block | Inline)[] {
  const out: (Block | Inline)[] = [];
  while (!cursor.isAtEnd() && !isMatchingClose(cursor, stopName)) {
    skipParagraphBreaks(cursor);
    if (cursor.isAtEnd() || isMatchingClose(cursor, stopName)) break;
    const before = cursor.position();
    const block = parseBlock(cursor);
    if (block !== null) out.push(block);
    if (cursor.position() === before) break; // no progress — let caller diagnose.
  }
  return out;
}

function isMatchingClose(cursor: TokenCursor, name: string): boolean {
  const tok = cursor.current();
  return tok.kind === 'nodeClose' && tok.name === name;
}

function parseDefBlocks(
  cursor: TokenCursor,
  stopHash: string,
): (Block | Inline)[] {
  const out: (Block | Inline)[] = [];
  while (!cursor.isAtEnd() && !isMatchingHashClose(cursor, stopHash)) {
    skipParagraphBreaks(cursor);
    if (cursor.isAtEnd() || isMatchingHashClose(cursor, stopHash)) break;
    const before = cursor.position();
    const block = parseBlock(cursor);
    if (block !== null) out.push(block);
    if (cursor.position() === before) break;
  }
  return out;
}

function isMatchingHashClose(cursor: TokenCursor, name: string): boolean {
  const tok = cursor.current();
  return tok.kind === 'hashClose' && tok.name === name;
}

// A comment at the start of a block stands alone when nothing follows it
// in the paragraph, or when it is a `~` line: what comes on the next line
// then starts a block of its own (`~ note` above `@aside … aside@`).
function isStandaloneComment(cursor: TokenCursor): boolean {
  const tok = cursor.current();
  if (tok.kind === 'lineComment') return true;
  if (tok.kind !== 'blockCommentOpen') return false;
  return commentRunEndsParagraph(cursor);
}

function commentRunEndsParagraph(cursor: TokenCursor): boolean {
  // A comment is "standalone" when nothing follows it on the same
  // paragraph: peek past the comment's full token span and check that
  // the next non-comment token is a paragraph break or EOF.
  let i = 0;
  while (true) {
    const tok = cursor.peek(i);
    if (tok.kind === 'lineComment') {
      i += 1;
      continue;
    }
    if (tok.kind === 'blockCommentOpen') {
      i = skipBlockCommentTokens(cursor, i);
      continue;
    }
    return tok.kind === 'paragraphBreak' || tok.kind === 'eof';
  }
}

function skipBlockCommentTokens(cursor: TokenCursor, fromIdx: number): number {
  let i = fromIdx + 1;
  while (true) {
    const tok = cursor.peek(i);
    if (tok.kind === 'blockCommentContent') {
      i += 1;
      continue;
    }
    if (tok.kind === 'blockCommentClose') return i + 1;
    return i;
  }
}

function parseStandaloneComment(cursor: TokenCursor): Comment {
  const node = parseInlineComment(cursor);
  return { ...node, inline: false };
}

// A paragraph — or, when a use fills it on its own (`@img(src: a.png)`,
// `@chapter_one`), that use as a block in its own right.
function parseParagraph(cursor: TokenCursor): Block | null {
  const startLoc = cursor.current().loc;
  const inlines: Inline[] = parseInline(cursor);
  if (inlines.length === 0) return null;
  const lone = loneUse(inlines);
  if (lone !== null) return { ...lone, inline: false };
  return {
    kind: 'paragraph',
    children: liftOwnLineUses(inlines, cursor.source()),
    loc: spanLoc(startLoc, inlines[inlines.length - 1].loc),
  };
}

function loneUse(inlines: Inline[]): NodeUse | null {
  const content = inlines.filter((n) => !(n.kind === 'text' && n.value.trim() === ''));
  const only = content.length === 1 ? content[0] : undefined;
  return only?.kind === 'nodeUse' ? only : null;
}

// A paragraph made only of uses, each on its own line (`@chapter_one` /
// `@chapter_two`), is a sequence of blocks: every line is a lone use.
function liftOwnLineUses(inlines: Inline[], source: string): Inline[] {
  const content = inlines.filter((n) => !(n.kind === 'text' && n.value.trim() === ''));
  if (!content.every((n) => n.kind === 'nodeUse' && fillsLines(n.loc, source))) return inlines;
  return inlines.map((n) => (n.kind === 'nodeUse' ? { ...n, inline: false } : n));
}

function fillsLines(loc: Loc, source: string): boolean {
  const before = source.slice(source.lastIndexOf('\n', loc.offset - 1) + 1, loc.offset);
  const end = loc.offset + loc.length;
  const lineEnd = source.indexOf('\n', end);
  const after = source.slice(end, lineEnd === -1 ? source.length : lineEnd);
  return before.trim() === '' && after.trim() === '';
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

function makeDocument(
  children: Block[],
  source: string,
  file: string,
): Document {
  return {
    kind: 'document',
    children,
    loc: documentLoc(source, file),
  };
}

function documentLoc(source: string, file: string): Loc {
  return {
    file,
    line: 1,
    col: 1,
    offset: 0,
    length: source.length,
  };
}
