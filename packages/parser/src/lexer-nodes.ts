// Node-use recognizers: NodeOpen (`@name`), NodeClose (`name@`),
// dotted access path (`.y.z`), parens (`(`, `)`), and pipes (`|`).
// Pipes and `{…}` calls are 0.2 forms: still lexed so the parser can
// name the error and `wit migrate` can rewrite them.
//
// All recognizers operate on the shared LexState and obey the lexer's
// recognizer contract: return true when consumed, false otherwise.
//
// I.36: handle class is `[A-Za-z0-9_-]`, MUST start with an ASCII letter.
// I.6:  `@name` ends at the first non-handle byte.
// AccessSegment continuation accepts the handle class plus pure-numeric
// segments (`.0` valid).

import { isAsciiLetter, isHandleChar } from './char.js';
import { lexParamState } from './lexer-params.js';
import { findArgsEnd, isGluedStatement, lexParenArgs } from './lexer-args.js';
import {
  advance,
  bufHasAnyContent,
  bufHasMidLineContent,
  flushTextRun,
  flushTextRunBeforeInline,
  hasUnclosedEmphasisInParagraph,
  locFrom,
  snapshot,
} from './lexer-internals.js';
import type { LexState, RunBuf } from './lexer-internals.js';
import type {
  AccessSegment,
  Dot,
  NodeClose,
  NodeOpen,
  PipeOpen,
  RecordArg,
} from './tokens.js';

// ---------------------------------------------------------------------------
// NodeOpen + access path.
// ---------------------------------------------------------------------------

export function tryNodeOpen(state: LexState, buf: RunBuf): boolean {
  const { src, cur } = state;
  const paren = src.charAt(cur.offset) === '(';
  if (paren ? !parenFormOpens(state) : src.charAt(cur.offset) !== '@') return false;
  if (!isAsciiLetter(src.charAt(cur.offset + 1))) return false;
  // Peek-ahead: the char immediately after the full @-construct tells
  // us inline-form (prose follows) vs block-form (newline ⇒ body).
  // Only inline-form preserves newlines as spaces around the splice.
  const inline = inlineFormLookahead(src, cur.offset);
  // A reference ending a prose line (`as argued by @weil\nis …`) is still
  // inline: the line break after it must read as a space. Unless a close
  // follows — then it opens a block body on the next line.
  const afterProse = bufHasMidLineContent(buf) &&
    !hasCloseAhead(src, cur.offset + 1, openName(src, cur.offset));
  if (inline && bufHasAnyContent(buf)) flushTextRunBeforeInline(state, buf);
  else flushTextRun(state, buf);
  emitNodeOpen(state);
  if (paren) (state.tokens[state.tokens.length - 1] as NodeOpen).parenForm = true;
  consumeAccessPath(state);
  tryAttachParens(state);
  tryAttachRecordArg(state);
  if (inline || afterProse) state.afterInline = true;
  return true;
}

function inlineFormLookahead(src: string, atOffset: number): boolean {
  // Walk past `@name(.seg)*(...)?` without mutating state, then peek
  // the next char. Returns true when that char is NOT a newline (or
  // EOF) — i.e. prose continues on the same line.
  let i = atOffset + 1; // past `@`
  while (isHandleChar(src.charAt(i))) i += 1;
  while (src.charAt(i) === '.' && isHandleChar(src.charAt(i + 1))) {
    i += 1;
    while (isHandleChar(src.charAt(i))) i += 1;
  }
  if (src.charAt(i) === '(' && !isGluedStatement(src, i)) {
    const end = findArgsEnd(src, i);
    i = end === -1 ? i : end;
  }
  // Skip optional whitespace + balanced `{...}` (record-arg form M13).
  let j = i;
  while (src.charAt(j) === ' ' || src.charAt(j) === '\t') j += 1;
  if (src.charAt(j) === '{') i = scanBalancedBrace(src, j);
  const next = src.charAt(i);
  return next !== '\n' && next !== '';
}

function scanBalancedBrace(src: string, openAt: number): number {
  // Skip balanced `{...}` including newlines (records may span lines).
  // Stops at EOF (unclosed; parser diagnoses). Returns position past `}`.
  let i = openAt + 1;
  let depth = 1;
  while (i < src.length && depth > 0) {
    const c = src.charAt(i);
    if (c === '{') depth += 1;
    else if (c === '}') depth -= 1;
    i += 1;
  }
  return i;
}

function emitNodeOpen(state: LexState): void {
  const start = snapshot(state.cur);
  advance(state); // `@`
  const nameStart = state.cur.offset;
  advanceHandle(state);
  const name = state.src.slice(nameStart, state.cur.offset);
  const tok: NodeOpen = {
    kind: 'nodeOpen',
    name,
    loc: locFrom(state.file, start, state.cur),
  };
  state.tokens.push(tok);
}

// A handle; inside an open `_…_` its trailing `_` is the italic's close,
// not part of the name — `_@r.title_` (C7).
function advanceHandle(state: LexState, isChar: (c: string) => boolean = isHandleChar): void {
  let end = state.cur.offset;
  while (isChar(state.src.charAt(end))) end += 1;
  const closesItalic = end - 1 > state.cur.offset && state.src.charAt(end - 1) === '_' &&
    !(state.src.charAt(end) === '.' && isHandleChar(state.src.charAt(end + 1))) &&
    hasUnclosedEmphasisInParagraph(state, '_');
  if (closesItalic) end -= 1;
  while (state.cur.offset < end) advance(state);
}

function consumeAccessPath(state: LexState): void {
  while (peekDotSegment(state)) emitDotThenSegment(state);
}

// A field name may use any script's letters (`@r.名前`, `@p.café`); node
// names stay ASCII handles.
function isSegmentChar(c: string): boolean {
  return c !== '' && (isHandleChar(c) || /[\p{L}\p{N}]/u.test(c));
}

function peekDotSegment(state: LexState): boolean {
  const { src, cur } = state;
  if (src.charAt(cur.offset) !== '.') return false;
  return isSegmentChar(src.charAt(cur.offset + 1));
}

function emitDotThenSegment(state: LexState): void {
  const dotStart = snapshot(state.cur);
  advance(state);
  const dot: Dot = {
    kind: 'dot',
    loc: locFrom(state.file, dotStart, state.cur),
  };
  state.tokens.push(dot);
  emitSegment(state);
}

function emitSegment(state: LexState): void {
  const start = snapshot(state.cur);
  const nameStart = state.cur.offset;
  advanceHandle(state, isSegmentChar);
  const tok: AccessSegment = {
    kind: 'accessSegment',
    name: state.src.slice(nameStart, state.cur.offset),
    loc: locFrom(state.file, start, state.cur),
  };
  state.tokens.push(tok);
}

function tryAttachParens(state: LexState): void {
  // `@name(...)` form — parens directly adjacent to NodeOpen / AccessSegment.
  // A glued statement (`@a(if @a.last)`) is left to the statement lexer.
  const at = state.cur.offset;
  if (state.src.charAt(at) !== '(' || isGluedStatement(state.src, at)) return;
  lexParenArgs(state);
}

export function tryAttachRecordArg(state: LexState): void {
  // `@name {...}` (optional whitespace before `{`) — the 0.2 record-arg
  // call. Still lexed so the parser can raise E_REMOVED_SYNTAX and
  // `wit migrate` can rewrite it. Balanced on `{`/`}`, tolerates newlines.
  const { src } = state;
  let i = state.cur.offset;
  while (src.charAt(i) === ' ' || src.charAt(i) === '\t') i += 1;
  if (src.charAt(i) !== '{') return;
  const startCur = snapshot(state.cur);
  while (state.cur.offset < i) advance(state);
  const textStart = state.cur.offset;
  let depth = 0;
  while (state.cur.offset < src.length) {
    const c = src.charAt(state.cur.offset);
    if (c === '{') depth += 1;
    else if (c === '}') depth -= 1;
    advance(state);
    if (depth === 0) break;
  }
  const text = src.slice(textStart, state.cur.offset);
  const tok: RecordArg = {
    kind: 'recordArg',
    text,
    loc: locFrom(state.file, startCur, state.cur),
  };
  state.tokens.push(tok);
}

// ---------------------------------------------------------------------------
// NodeClose (`name@`).
// ---------------------------------------------------------------------------

export function tryNodeClose(state: LexState, buf: RunBuf): boolean {
  if (!isCloseStart(state)) return false;
  const { src, cur } = state;
  let i = cur.offset;
  while (isHandleChar(src.charAt(i))) i += 1;
  if (i === cur.offset) return false;
  const closer = src.charAt(i);
  if (closer === ')' ? !closesParenForm(state, src.slice(cur.offset, i)) : closer !== '@') return false;
  if (!isAsciiLetter(src.charAt(cur.offset))) return false;
  if (gluedOpenFollows(state, i)) return false;
  // NodeClose is structural — strip surrounding newlines normally. Use
  // BeforeInline only to absorb a trailing newline when the close sits
  // mid-line right after prose on a prior line; otherwise plain strip
  // suffices and avoids introducing trailing whitespace.
  const midLine = bufHasMidLineContent(buf);
  if (midLine) flushTextRunBeforeInline(state, buf);
  else flushTextRun(state, buf);
  const name = src.slice(cur.offset, i);
  const wholeLine = lineOpensWith(src, cur.offset, name);
  emitNodeClose(state, i);
  // A close ending a prose line (`@em z em@\nword`) borders inline
  // content, so the following line break reads as a space. A use that
  // fills its own line (`@paren aside paren@`) is block-level.
  if (midLine && !wholeLine) state.afterInline = true;
  return true;
}

// `H@sub 2 sub@O`: a known node name right after the `@`, not followed by
// `.` (`jane@uni.edu`), opens that node; the word before is prose.
function gluedOpenFollows(state: LexState, at: number): boolean {
  const name = openName(state.src, at);
  if (name === '' || !isAsciiLetter(name.charAt(0))) return false;
  return state.known.has(name) && state.src.charAt(at + 1 + name.length) !== '.';
}

// ---------------------------------------------------------------------------
// Parenthesis form `(name … name)` — `@name … name@` for a known node.
// ---------------------------------------------------------------------------

const STATEMENT_WORDS = new Set(['if', 'each', 'else', 'end']);

// `(name` opens when: not glued to a word, `name` is a known node, a space,
// line break or its `(params)` follows, and `name)` closes it in the same paragraph.
// Anything else — `(see figure 2)`, `(a) first`, `(a few notes)` — is prose.
function parenFormOpens(state: LexState): boolean {
  const { src, cur } = state;
  // Glued to a word or `@x` it is a call's params; after `)` it may follow
  // a statement or another use: `(each @xs as x)(em @x em)(end)`.
  if (cur.offset > state.paragraphStart && /[\w@\]]/.test(src.charAt(cur.offset - 1))) return false;
  const name = openName(src, cur.offset);
  if (name === '' || STATEMENT_WORDS.has(name) || !state.known.has(name)) return false;
  const after = src.charAt(cur.offset + 1 + name.length);
  if (after !== ' ' && after !== '\t' && after !== '\n' && after !== '(') return false;
  return closeInParagraph(src, cur.offset + 1 + name.length, name);
}

function closeInParagraph(src: string, from: number, name: string): boolean {
  const blank = /\n[ \t]*\n/g;
  blank.lastIndex = from;
  const end = blank.exec(src)?.index ?? src.length;
  const close = new RegExp(`(^|[^A-Za-z0-9_-])${name.replace(/-/g, '\\-')}\\)`);
  return close.test(src.slice(from, end));
}

// `name)` closes only an open `(name` of this paragraph.
function closesParenForm(state: LexState, name: string): boolean {
  let depth = 0;
  for (let k = state.tokens.length - 1; k >= 0; k -= 1) {
    const t = state.tokens[k]!;
    if (t.kind === 'paragraphBreak') return false;
    if (t.kind === 'nodeClose' && t.name === name) depth += 1;
    if (t.kind === 'nodeOpen' && t.name === name && t.parenForm === true) {
      if (depth === 0) return true;
      depth -= 1;
    }
  }
  return false;
}

function openName(src: string, atOffset: number): string {
  let i = atOffset + 1;
  while (isHandleChar(src.charAt(i))) i += 1;
  return src.slice(atOffset + 1, i);
}

// True when a `name@` close appears later in the source.
function hasCloseAhead(src: string, from: number, name: string): boolean {
  let at = src.indexOf(`${name}@`, from);
  while (at !== -1) {
    if (at === 0 || !isHandleChar(src.charAt(at - 1))) return true;
    at = src.indexOf(`${name}@`, at + 1);
  }
  return false;
}

// True when the line holding `offset` starts (after indentation) with
// `@name` — the close belongs to a use that fills the whole line.
function lineOpensWith(src: string, offset: number, name: string): boolean {
  const lineStart = src.lastIndexOf('\n', offset - 1) + 1;
  const line = src.slice(lineStart, offset).trimStart();
  const opens = line.startsWith(`@${name}`) || line.startsWith(`(${name}`);
  return opens && !isHandleChar(line.charAt(name.length + 1));
}

function isCloseStart(state: LexState): boolean {
  // A close `name@` only matches when the run starts at a word boundary —
  // preceded by paragraph-start, whitespace, newline, or a non-handle byte.
  const { src, cur, paragraphStart } = state;
  if (cur.offset <= paragraphStart) return true;
  const prev = src.charAt(cur.offset - 1);
  return !isHandleChar(prev);
}

function emitNodeClose(state: LexState, atOffset: number): void {
  const start = snapshot(state.cur);
  const name = state.src.slice(state.cur.offset, atOffset);
  while (state.cur.offset < atOffset) advance(state);
  advance(state); // `@`
  const tok: NodeClose = {
    kind: 'nodeClose',
    name,
    loc: locFrom(state.file, start, state.cur),
  };
  state.tokens.push(tok);
}

// ---------------------------------------------------------------------------
// Pipe-open: every unescaped `|` enters param state. Parser disambiguates
// mid-prose `|` runs (lean (a), 06-parameters-pipes notes).
// ---------------------------------------------------------------------------

export function tryPipeOpen(state: LexState, buf: RunBuf): boolean {
  if (state.src.charAt(state.cur.offset) !== '|') return false;
  const inline = pipeInlineLookahead(state.src, state.cur.offset);
  if (inline && bufHasAnyContent(buf)) flushTextRunBeforeInline(state, buf);
  else flushTextRun(state, buf);
  emitPipeOpen(state);
  lexParamState(state, '|');
  tryAttachRecordArg(state);
  if (inline) state.afterInline = true;
  return true;
}

function pipeInlineLookahead(src: string, atOffset: number): boolean {
  // Pipe-slot is inline-form when prose follows the closing `|` on the
  // same line. Scan past `|...|` (lex-params semantics: stop at `\n`
  // or matching `|`, honoring `\|` escapes), then peek next char.
  let i = atOffset + 1;
  while (i < src.length) {
    const c = src.charAt(i);
    if (c === '\n') return false; // unclosed slot — treat as block
    if (c === '\\' && i + 1 < src.length) { i += 2; continue; }
    if (c === '|') break;
    i += 1;
  }
  const next = src.charAt(i + 1);
  return next !== '\n' && next !== '';
}

function emitPipeOpen(state: LexState): void {
  const start = snapshot(state.cur);
  advance(state);
  const tok: PipeOpen = {
    kind: 'pipeOpen',
    loc: locFrom(state.file, start, state.cur),
  };
  state.tokens.push(tok);
}

