// NodeDef parsing. Shapes: 'block' (`#x body x#`), 'single-line'
// (`#x: value !!`), 'value-block' (`#x:\n...\n!!`); `+#x` is additive.
// Optional capture list `||a, b, c||` follows the hash-open. Body is
// parsed via caller-provided helpers to avoid a parser.ts import cycle.

import { ErrorCode } from './errors.js';
import {
  formFillToRecord,
  isFormFillRawText,
} from './parser-body-forms.js';
import { resolveCaptures, type CaptureList } from './parser-captures.js';
import { consumeHeader } from './parser-def-header.js';
import { parseSingleLineDef, parseValueBlockDef, stripLeadingColon } from './parser-defs-value.js';
import { ParseError } from './parser-errors.js';
import { pipeSyntaxRemoved } from './removed-syntax.js';
import type { Block, DataDef, HeaderParam, Inline, NodeDef } from './ast.js';
import type { Loc } from './loc.js';
import type { TokenCursor } from './parser-cursor.js';
import type { HashClose, HashOpen } from './tokens.js';

export interface NodeDefOptions {
  parseBlocks: (c: TokenCursor, stopHash: string) => (Block | Inline)[];
  parseInline: (c: TokenCursor) => Inline[];
}

// ---------------------------------------------------------------------------
// Entry.
// ---------------------------------------------------------------------------

export function parseNodeDef(
  cursor: TokenCursor,
  opts: NodeDefOptions,
): NodeDef | DataDef {
  const additive = consumeAdditive(cursor);
  const open = cursor.advance() as HashOpen;
  const header = consumeHeader(cursor);
  const def = parseDefAfterHeader(cursor, open, additive, opts, header);
  if (header !== null && def.kind === 'nodeDef') def.header = header;
  return def;
}

function parseDefAfterHeader(
  cursor: TokenCursor, open: HashOpen, additive: boolean,
  opts: NodeDefOptions, header: HeaderParam[] | null,
): NodeDef | DataDef {
  let captures = header?.map((h) => h.name) ?? consumeCaptures(cursor);
  const shape = detectDefShape(cursor, open);
  // W-1: single-line / value-block defs can write `#name: ||a, b|| body !!`
  // — the capture list comes AFTER the leading colon. consumeCaptures
  // already ran with the colon in the way, so try again past it.
  if (captures === null && shape !== 'block') {
    captures = consumeCapturesAfterColon(cursor);
  }
  if (shape === 'single-line') {
    return parseSingleLineDef(cursor, open, captures, additive, opts);
  }
  if (shape === 'value-block') {
    return parseValueBlockDef(cursor, open, captures, additive, opts);
  }
  return parseBlockDef(cursor, open, captures, additive, opts);
}

// W-1: a single-line / value-block def can place its capture list after
// the leading colon: `#name: ||a, b|| body !!`. Peek past the colon
// text-run and try consumeCaptures there. On match, rewrite the leading
// colon token so the body parser sees only the post-colon, post-captures
// remainder.
function consumeCapturesAfterColon(cursor: TokenCursor): CaptureList {
  const saved = cursor.position();
  const tok = cursor.current();
  if (tok.kind !== 'textRun') return null;
  const m = /^[ \t]*:[ \t]*/.exec(tok.value);
  if (m === null) return null;
  const afterColon = tok.value.slice(m[0].length);
  // Need the post-colon residue to be empty (the captures are the next
  // token) before we advance past the colon.
  if (afterColon.length > 0) return null;
  cursor.advance(); // consume the colon text-run
  if (cursor.current().kind !== 'captureOpen') {
    cursor.reset(saved);
    return null;
  }
  throw pipeSyntaxRemoved(cursor.current().loc, true);
}


function consumeAdditive(cursor: TokenCursor): boolean {
  if (cursor.current().kind !== 'additivePrefix') return false;
  cursor.advance();
  return true;
}

// ---------------------------------------------------------------------------
// Captures `||a, b, c||`.
// ---------------------------------------------------------------------------

function consumeCaptures(cursor: TokenCursor): CaptureList {
  const saved = cursor.position();
  skipInlineWhitespace(cursor);
  if (cursor.current().kind !== 'captureOpen') {
    cursor.reset(saved);
    return null;
  }
  throw pipeSyntaxRemoved(cursor.current().loc, true);
}

function skipInlineWhitespace(cursor: TokenCursor): void {
  while (true) {
    const tok = cursor.current();
    if (tok.kind !== 'textRun') return;
    if (!/^[ \t]+$/.test(tok.value)) return;
    cursor.advance();
  }
}

// ---------------------------------------------------------------------------
// Shape detection.
// ---------------------------------------------------------------------------

type DefShape = 'block' | 'single-line' | 'value-block';

function detectDefShape(cursor: TokenCursor, open: HashOpen): DefShape {
  const name = open.name;
  // `name#` before `!!` ⇒ block. Otherwise `!!` over a line break ⇒
  // value-block; same-line or absent `!!` ⇒ single-line (rule (b)).
  const terminator = lookaheadTerminator(cursor, name);
  if (terminator === 'hashClose') return 'block';
  if (terminator === 'eof' && colonEndsLine(cursor)) {
    // `#name:` ending its line opens a value block; without `!!` its text
    // used to be read up to the blank line and silently kept from view.
    throw new ParseError(ErrorCode.E_UNCLOSED_DEFINITION,
      `unclosed #${name}: a value block needs !! on its own line`, open.loc);
  }
  if (terminator === 'bangBang' && scansAcrossBreak(cursor)) return 'value-block';
  return 'single-line';
}

function lookaheadTerminator(
  cursor: TokenCursor, name: string,
): 'hashClose' | 'bangBang' | 'eof' {
  // Subsequent def-start (`#x`, `+#x`) is a hard boundary.
  let i = 0;
  while (true) {
    const tok = cursor.peek(i);
    if (tok.kind === 'eof') return 'eof';
    if (tok.kind === 'hashClose' && tok.name === name) return 'hashClose';
    if (tok.kind === 'bangBang') return 'bangBang';
    if (i > 0 && (tok.kind === 'hashOpen' || tok.kind === 'additivePrefix')) {
      return 'eof';
    }
    i += 1;
  }
}

function colonEndsLine(cursor: TokenCursor): boolean {
  const tok = cursor.current();
  if (tok.kind !== 'textRun') return false;
  return /^[ \t]*:[ \t]*\n/.test(cursor.sliceSource(tok.loc.offset, tok.loc.offset + tok.loc.length + 1));
}

function scansAcrossBreak(cursor: TokenCursor): boolean {
  // Paragraph break OR multi-line text before next BangBang? Stops at next def.
  let i = 0;
  while (true) {
    const tok = cursor.peek(i);
    if (tok.kind === 'bangBang') return false;
    if (tok.kind === 'paragraphBreak') return true;
    if (tok.kind === 'eof') return false;
    if (i > 0 && (tok.kind === 'hashOpen' || tok.kind === 'additivePrefix')) {
      return false;
    }
    if (tok.kind === 'textRun' && tok.value.includes('\n')) return true;
    i += 1;
  }
}

// ---------------------------------------------------------------------------
// Block `#name body name#`.
// ---------------------------------------------------------------------------

function parseBlockDef(
  cursor: TokenCursor, open: HashOpen, captures: CaptureList,
  additive: boolean, opts: NodeDefOptions,
): NodeDef | DataDef {
  // `#aside:` ending its line but closed by `aside#` is a block
  // definition; the colon is header punctuation, not body text.
  const tok = cursor.current();
  if (tok.kind === 'textRun' && /^[ \t]*:[ \t]*\n/.test(tok.value)) stripLeadingColon(cursor);
  // M15 form-fill bypass (mirrors parser-nodes.ts): probe the raw source
  // span between the hash-open and its matching `name#` close before
  // invoking the body parser. Form-fill bodies are parsed line-shaped
  // off the raw text so emphasis markers survive in values.
  const rawBody = peekRawHashBody(cursor, open);
  const fastFillRec = rawBody !== null && !additive && captures === null &&
    isFormFillRawText(rawBody)
    ? formFillToRecord(rawBody, open.loc) : null;
  const body = opts.parseBlocks(cursor, open.name);
  const closeLoc = expectHashClose(cursor, open);
  const loc = spanLoc(open.loc, closeLoc);
  if (fastFillRec !== null) {
    return { kind: 'dataDef', name: open.name, value: fastFillRec, loc };
  }
  return {
    kind: 'nodeDef', name: open.name,
    captures: resolveCaptures(captures, body),
    shape: 'block', body, additive, loc,
  };
}

// Peek the raw source substring between `#name` opener and matching
// `name#` closer without consuming any tokens. Returns null when there's
// no matching close in scope (the caller still proceeds to parse and
// surface a normal unclosed-definition diagnostic).
function peekRawHashBody(cursor: TokenCursor, open: HashOpen): string | null {
  let i = 0;
  while (true) {
    const tok = cursor.peek(i);
    if (tok.kind === 'eof') return null;
    if (tok.kind === 'hashClose' && tok.name === open.name) {
      const start = open.loc.offset + open.loc.length;
      const end = tok.loc.offset;
      return cursor.sliceSource(start, end);
    }
    i += 1;
  }
}

function expectHashClose(cursor: TokenCursor, open: HashOpen): Loc {
  const tok = cursor.current();
  if (tok.kind !== 'hashClose') {
    throw new ParseError(
      ErrorCode.E_UNCLOSED_DEFINITION, `unclosed #${open.name}`, open.loc,
    );
  }
  const close = tok as HashClose;
  if (close.name !== open.name) {
    throw new ParseError(
      ErrorCode.E_MISMATCHED_CLOSE,
      `expected ${open.name}# but got ${close.name}#`, close.loc,
    );
  }
  cursor.advance();
  return close.loc;
}

export function spanLoc(start: Loc, end: Loc): Loc {
  return {
    file: start.file, line: start.line, col: start.col,
    offset: start.offset, length: end.offset + end.length - start.offset,
  };
}
