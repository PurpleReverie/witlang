// `!!` definitions: single-line `#x: value !!` and value-block
// `#x:\n…\n!!`. Split from parser-defs.ts; a pure data value (record,
// collection, scalar) becomes a DataDef.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import { ErrorCode } from './errors.js';
import {
  formFillToRecord,
  isFormFillRawText,
} from './parser-body-forms.js';
import { resolveCaptures, type CaptureList } from './parser-captures.js';
import {
  maybeAsDataValue,
  tryParseCollectionFromText,
  tryParseRecordFromText,
} from './parser-data.js';
import { ParseError } from './parser-errors.js';
import {
  isStatementStart,
  parseStatementAfterParen,
} from './parser-statements.js';
import type {
  Block, Collection as CollectionNode, DataDef, Inline, NodeDef, Record as RecordNode,
} from './ast.js';
import type { Loc } from './loc.js';
import type { TokenCursor } from './parser-cursor.js';
import type { HashOpen, Token } from './tokens.js';

import { spanLoc, type NodeDefOptions } from './parser-defs.js';

// ---------------------------------------------------------------------------
// Single-line `#x: value !!`.
// ---------------------------------------------------------------------------

export function parseSingleLineDef(
  cursor: TokenCursor, open: HashOpen, captures: CaptureList,
  additive: boolean, opts: NodeDefOptions,
): NodeDef | DataDef {
  return parseBangBangDef(cursor, open, captures, additive, opts, 'single-line');
}

export function parseValueBlockDef(
  cursor: TokenCursor, open: HashOpen, captures: CaptureList,
  additive: boolean, opts: NodeDefOptions,
): NodeDef {
  return parseBangBangDef(cursor, open, captures, additive, opts, 'value-block') as NodeDef;
}

function parseBangBangDef(
  cursor: TokenCursor, open: HashOpen, captures: CaptureList,
  additive: boolean, opts: NodeDefOptions,
  shape: 'single-line' | 'value-block',
): NodeDef | DataDef {
  stripLeadingColon(cursor);
  // M15 form-fill bypass (value-block only): probe the raw source span
  // between the colon and the matching `!!` before parsing. See
  // parser-nodes.ts peekRawBody for rationale.
  const rawValBlock = shape === 'value-block'
    ? peekRawBangBangBody(cursor, open) : null;
  const fastFillRec = rawValBlock !== null && !additive && captures === null &&
    isFormFillRawText(rawValBlock)
    ? formFillToRecord(rawValBlock, open.loc) : null;
  // W-19: raw-text probe for `#name: [ ... ] !!` / `#name: { ... } !!`
  // BEFORE the inline parser runs. Applies to both single-line and
  // value-block shapes — a multi-line collection literal `[\n  { ... }\n]`
  // classifies as value-block due to the newline. Without this probe,
  // a `_x_` inside a collection / record value gets parsed as italic
  // and splits the body's single Text node — silently downgrading
  // what should be a dataDef(value=collection) into a nodeDef.
  const rawForData = rawValBlock ?? (shape === 'single-line'
    ? peekRawBangBangBody(cursor, open, true) : null);
  const rawDataValue = rawForData !== null && !additive && captures === null
    ? probeRawDataValue(rawForData, open.loc) : null;
  const raw = shape === 'single-line'
    ? collectSingleLineValue(cursor, opts) : collectValueBlock(cursor, opts);
  // A value block's first line break (after `#x:`) is not content.
  const trimmed = shape === 'single-line' ? trimTrailingTextWs(raw) : trimLeadingBreak(raw);
  // The raw probe read the value from source (escapes intact); the token
  // body has `\,` / `\:` already unescaped, so don't re-read it as data.
  const body: (Block | Inline | RecordNode | CollectionNode)[] =
    shape === 'single-line' && rawDataValue === null ? maybeAsDataValue(trimmed) : trimmed;
  const closeLoc = expectBangBang(cursor, open);
  const loc = spanLoc(open.loc, closeLoc);
  if (rawDataValue !== null) {
    return { kind: 'dataDef', name: open.name, value: rawDataValue, loc };
  }
  if (shape === 'single-line' && !additive) {
    const dataValue = extractPureDataValue(body);
    if (dataValue !== null) {
      return { kind: 'dataDef', name: open.name, value: dataValue, loc };
    }
  }
  if (fastFillRec !== null) {
    return { kind: 'dataDef', name: open.name, value: fastFillRec, loc };
  }
  return {
    kind: 'nodeDef', name: open.name,
    captures: resolveCaptures(captures, body),
    shape, body, additive, loc,
  };
}

// W-19: probe the raw single-line body text for `[ … ]` / `{ … }`. If the
// whole body (after trimming whitespace and the trailing `!!`) is a
// well-formed collection or record literal, return it. Underscores or
// asterisks inside the values stay as content; no inline emphasis runs.
// Parse errors from the data parser are absorbed (return null) so the
// regular inline-parsing path kicks in for genuine non-literal bodies.
function probeRawDataValue(
  rawBody: string,
  loc: Loc,
): RecordNode | CollectionNode | null {
  const text = rawBody.replace(/[ \t\n]+$/, '');
  if (text.length === 0) return null;
  if (text.charAt(0) !== '[' && text.charAt(0) !== '{') return null;
  try {
    if (text.charAt(0) === '[') {
      const c = tryParseCollectionFromText(text, loc);
      if (c === null || text.slice(c.endPos).trim().length !== 0) return null;
      return c.collection;
    }
    const r = tryParseRecordFromText(text, loc);
    if (r === null || text.slice(r.endPos).trim().length !== 0) return null;
    return r.record;
  } catch {
    return null;
  }
}

// Peek raw source between the value-block opener and its closing `!!`
// (or the implicit end: the next definition, the end of the file, or —
// for a single-line definition — the end of its paragraph)
// without consuming tokens. The returned
// substring has the leading `:` and inline whitespace stripped (those
// are the value-block opener punctuation, not body content), so form-
// fill detection sees the first real content line.
function peekRawBangBangBody(
  cursor: TokenCursor, open: HashOpen, singleLine = false,
): string | null {
  for (let i = 0; ; i += 1) {
    const tok = cursor.peek(i);
    const implicit = tok.kind === 'eof' || (singleLine && tok.kind === 'paragraphBreak') ||
      (i > 0 && (tok.kind === 'hashOpen' || tok.kind === 'additivePrefix'));
    if (implicit || tok.kind === 'bangBang') {
      const raw = cursor.sliceSource(open.loc.offset + open.loc.length, tok.loc.offset);
      return raw.replace(/^[ \t]*:[ \t]*/, '');
    }
  }
}

// A single-line def whose body collapsed to exactly a Record or
// Collection (no surrounding text) is data, not a node template.
function extractPureDataValue(
  body: (Block | Inline | RecordNode | CollectionNode)[],
): RecordNode | CollectionNode | null {
  if (body.length !== 1) return null;
  const only = body[0]!;
  if (only.kind === 'record' || only.kind === 'collection') return only;
  return null;
}

// Trim trailing whitespace from the last Text node in a single-line def
// body (M7.fix-whitespace) so `@year` splices `1923` not `1923 `.
function trimLeadingBreak(body: (Block | Inline)[]): (Block | Inline)[] {
  const first = body[0];
  if (first === undefined || first.kind !== 'text') return body;
  const value = first.value.replace(/^[ \t]*\n+/, '');
  if (value === first.value) return body;
  return value === '' ? body.slice(1) : [{ ...first, value }, ...body.slice(1)];
}

function trimTrailingTextWs(body: (Block | Inline)[]): (Block | Inline)[] {
  if (body.length === 0) return body;
  const last = body[body.length - 1];
  if (last === undefined || last.kind !== 'text') return body;
  const trimmed = last.value.replace(/[ \t\n]+$/, '');
  if (trimmed === last.value) return body;
  if (trimmed.length === 0) return body.slice(0, -1);
  const newLast = { ...last, value: trimmed,
    loc: { ...last.loc, length: last.loc.length - (last.value.length - trimmed.length) } };
  return [...body.slice(0, -1), newLast];
}

export function stripLeadingColon(cursor: TokenCursor): void {
  const tok = cursor.current();
  if (tok.kind !== 'textRun') return;
  const m = /^[ \t]*:[ \t]*/.exec(tok.value);
  if (m === null) return;
  const remainder = tok.value.slice(m[0].length);
  rewriteCurrentText(cursor, remainder, tok.loc, m[0].length);
}

function rewriteCurrentText(
  cursor: TokenCursor, newValue: string, oldLoc: Loc, stripped: number,
): void {
  // Mutate current token in place to advance past the colon.
  if (newValue.length === 0) { cursor.advance(); return; }
  const tokens = cursorTokens(cursor);
  tokens[cursor.position()] = {
    kind: 'textRun', value: newValue, loc: shiftLoc(oldLoc, stripped),
  };
}

function shiftLoc(loc: Loc, n: number): Loc {
  return {
    file: loc.file, line: loc.line, col: loc.col + n,
    offset: loc.offset + n, length: loc.length - n,
  };
}

function cursorTokens(cursor: TokenCursor): Token[] {
  // Reach into cursor for in-place rewrite. See parser-cursor.ts.
  return (cursor as unknown as { tokens: Token[] }).tokens;
}

function collectSingleLineValue(
  cursor: TokenCursor, opts: NodeDefOptions,
): (Block | Inline)[] {
  // Terminated by `!!`, next def start, paragraph break, or EOF.
  return collectDefValue(cursor, opts, true);
}

function collectValueBlock(
  cursor: TokenCursor, opts: NodeDefOptions,
): (Block | Inline)[] {
  // Spans paragraph breaks; ends only at `!!`, next def start, or EOF.
  // Each paragraph of a several-paragraph value stays a paragraph.
  const parts: (Block | Inline)[][] = [];
  do {
    while (cursor.current().kind === 'paragraphBreak') cursor.advance();
    parts.push(collectDefValue(cursor, opts, true));
  } while (cursor.current().kind === 'paragraphBreak');
  const filled = parts.filter((p) => p.some((x) => !(x.kind === 'text' && x.value.trim() === '')));
  return filled.length <= 1 ? filled[0] ?? [] : filled.flatMap(asParagraph);
}

// Inline runs become a Paragraph; block items (statements) stand alone.
function asParagraph(items: (Block | Inline)[]): Block[] {
  if (items.every((x) => !isInlineKind(x.kind))) return items as Block[];
  const inlines = trimTrailingTextWs(trimLeadingBreak(items)) as Inline[];
  return [{ kind: 'paragraph', children: inlines, loc: inlines[0]!.loc } as Block];
}

function isInlineKind(kind: string): boolean {
  return kind === 'text' || kind === 'italic' || kind === 'bold' || kind === 'interpolation' ||
    kind === 'nodeUse' || kind === 'bodySlot' || kind === 'scriptCall' || kind === 'comment';
}

function collectDefValue(
  cursor: TokenCursor, opts: NodeDefOptions, stopAtParaBreak: boolean,
): (Block | Inline)[] {
  const out: (Block | Inline)[] = [];
  while (!cursor.isAtEnd() && !isDefValueTerminator(cursor, stopAtParaBreak)) {
    if (!stopAtParaBreak && cursor.current().kind === 'paragraphBreak') {
      cursor.advance(); continue;
    }
    // W-17: paren-statements (`(each ...)`, `(if ...)`) are block-level
    // constructs that parseInline treats as inline-stops. In a def
    // value-block body, parse them directly so additive partials can
    // carry iteration / conditionals. `(end)` / `(else)` are not
    // top-level statements; let parseInline emit them as inline tokens.
    if (isStatementStart(cursor)) {
      const block = parseStatementAfterParen(cursor, {
        parseBlocks: (c, stop) => collectStatementBlocks(c, stop, opts),
      });
      out.push(block); continue;
    }
    const before = cursor.position();
    for (const child of opts.parseInline(cursor)) out.push(child);
    if (cursor.position() === before) break; // forward-progress safety.
  }
  return out;
}

// W-17: collect blocks inside a paren-statement body until the supplied
// stop predicate (typically isEndHere / isElseHere) fires. Inside the
// body, plain inlines are gathered into Paragraphs via opts.parseInline;
// nested (if)/(each) recurse here; def-value terminators (`!!`, `name#`,
// next def-open) terminate as a safety net.
function collectStatementBlocks(
  cursor: TokenCursor,
  stop: (c: TokenCursor) => boolean,
  opts: NodeDefOptions,
): Block[] {
  const out: Block[] = [];
  while (!cursor.isAtEnd() && !stop(cursor) && !isDefValueTerminator(cursor, false)) {
    if (cursor.current().kind === 'paragraphBreak') { cursor.advance(); continue; }
    if (isStatementStart(cursor)) {
      const block = parseStatementAfterParen(cursor, {
        parseBlocks: (c, s) => collectStatementBlocks(c, s, opts),
      });
      out.push(block);
      continue;
    }
    const before = cursor.position();
    const inlines = opts.parseInline(cursor);
    if (inlines.length > 0) {
      const first = inlines[0]!;
      out.push({ kind: 'paragraph', children: inlines as never, loc: first.loc });
    }
    if (cursor.position() === before) break;
  }
  return out;
}


function isDefValueTerminator(
  cursor: TokenCursor, stopAtParaBreak: boolean,
): boolean {
  const k = cursor.current().kind;
  if (k === 'bangBang' || k === 'hashOpen' || k === 'additivePrefix') return true;
  return stopAtParaBreak && k === 'paragraphBreak';
}

function expectBangBang(cursor: TokenCursor, open: HashOpen): Loc {
  const tok = cursor.current();
  if (tok.kind === 'bangBang') {
    cursor.advance();
    return tok.loc;
  }
  if (isImplicitDefTerminator(tok.kind)) return open.loc;
  throw new ParseError(
    ErrorCode.E_UNCLOSED_DEFINITION,
    `unclosed #${open.name}: missing !!`,
    open.loc,
  );
}

function isImplicitDefTerminator(kind: string): boolean {
  return kind === 'hashOpen' ||
         kind === 'additivePrefix' ||
         kind === 'eof' ||
         kind === 'paragraphBreak';
}

