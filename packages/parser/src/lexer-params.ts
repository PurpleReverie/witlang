// Nested lexer state for param values inside `|...|` or `(...)`.
//
// Inside this state the only structural tokens are:
//   - Comma `,`           (separates positional/named params)
//   - HyphenSeparator `-` (key/value separator — only when surrounded
//                          by spaces; bare hyphens are literal text)
//   - Bang `!`            (flag marker — only at slot-end: immediately
//                          followed by the closer or a comma, optionally
//                          with trailing inline whitespace)
//   - Closer `)` or `|`   (pops the state)
//
// Everything else accumulates into TextRun tokens. I.4 backslash escapes
// (`\|`, `\,`, `\!`, `\\`) inside the state emit the literal char and
// consume the backslash. A line terminator pops the state without
// emitting a closer — parser will diagnose an unclosed slot.

import {
  advance,
  flushTextRun,
  locFrom,
  snapshot,
} from './lexer-internals.js';
import type { LexState, RunBuf } from './lexer-internals.js';
import { isAsciiPunctuation } from './char.js';
import type {
  Bang,
  Comma,
  HyphenSeparator,
  ParenClose,
  PipeClose,
} from './tokens.js';

type Closer = '|' | ')';

export function lexParamState(state: LexState, closer: Closer): void {
  const scan: ParamScan = { buf: freshBuf(state), depth: 0, separated: false, closer };
  while (state.cur.offset < state.src.length) {
    const c = state.src.charAt(state.cur.offset);
    if (c === '\n') break; // unclosed — parser diagnoses
    if (c === closer && scan.depth === 0) {
      flushTextRun(state, scan.buf); emitCloser(state, closer); return;
    }
    if (!stepSpecial(state, scan)) {
      scan.buf.value += c;
      advance(state);
    }
  }
  flushTextRun(state, scan.buf);
}

// Scan state for one `(…)` / `|…|` run.
interface ParamScan {
  buf: RunBuf;
  // M-W16: `[`/`{` nesting, so `,` inside a collection/record literal stays
  // content instead of splitting the param slot.
  depth: number;
  // One key/value separator per slot: in `href: https://x.org` only the
  // first `:` separates; the one after `https` is content.
  separated: boolean;
  closer: Closer;
}

// Consume one structural construct; false when the char is plain content.
function stepSpecial(state: LexState, scan: ParamScan): boolean {
  if (handleEscape(state, scan.buf) || handleQuotedString(state, scan.buf)) return true;
  const depth = { v: scan.depth };
  if (handleBracketDepth(state, scan.buf, depth)) {
    scan.depth = depth.v;
    return true;
  }
  return scan.depth === 0 && stepSeparator(state, scan);
}

function stepSeparator(state: LexState, scan: ParamScan): boolean {
  const { buf, closer } = scan;
  if (handleComma(state, buf, closer)) return nextSlot(state, scan, false);
  if (!scan.separated &&
      (handleHyphen(state, buf, closer) || handleColon(state, buf, closer))) {
    return nextSlot(state, scan, true);
  }
  if (handleBang(state, buf, closer)) return nextSlot(state, scan, scan.separated);
  return false;
}

function nextSlot(state: LexState, scan: ParamScan, separated: boolean): true {
  scan.buf = freshBuf(state);
  scan.separated = separated;
  return true;
}

// M-W16: track open/close of `[`/`]` and `{`/`}` so structural separators
// (`,`, ` - `, `:`, `!`) inside a nested literal stay content. The
// recognizer matches one byte at a time, increments/decrements depth, and
// always appends the char to the buf — at depth>0 the buf holds the raw
// nested literal so parser-data can re-parse it.
function handleBracketDepth(
  state: LexState,
  buf: RunBuf,
  depth: { v: number },
): boolean {
  const c = state.src.charAt(state.cur.offset);
  if (c === '[' || c === '{') {
    depth.v += 1;
    buf.value += c;
    advance(state);
    return true;
  }
  if ((c === ']' || c === '}') && depth.v > 0) {
    depth.v -= 1;
    buf.value += c;
    advance(state);
    return true;
  }
  return false;
}

function freshBuf(state: LexState): RunBuf {
  return { value: '', start: snapshot(state.cur) };
}

function handleEscape(state: LexState, buf: RunBuf): boolean {
  const { src, cur } = state;
  if (src.charAt(cur.offset) !== '\\') return false;
  const next = src.charAt(cur.offset + 1);
  if (!isEscapable(next)) return false;
  advance(state); // consume `\`
  buf.value += next;
  advance(state); // consume escaped char
  return true;
}

// Inside params every ASCII punctuation character is escapable.
function isEscapable(c: string): boolean {
  return isAsciiPunctuation(c);
}

function handleQuotedString(state: LexState, buf: RunBuf): boolean {
  // M15.form-fill: `"..."` inside a param slot consumes a literal string
  // value. Inside the quotes only \" and \\ escapes are recognized; other
  // bytes (commas, |, newlines) are content. The quotes ARE preserved in
  // the buf so downstream consumers (parser-params, scriptCall) can see
  // the quoted-string boundary and strip if desired.
  if (state.src.charAt(state.cur.offset) !== '"') return false;
  if (!opensQuotedValue(state)) return false; // a literal `"`, e.g. 12" ruler
  buf.value += '"';
  advance(state); // opening "
  while (state.cur.offset < state.src.length) {
    const c = state.src.charAt(state.cur.offset);
    if (c === '\\') {
      const next = state.src.charAt(state.cur.offset + 1);
      if (next === '"' || next === '\\') {
        buf.value += '\\' + next; advance(state); advance(state); continue;
      }
    }
    if (c === '"') { buf.value += '"'; advance(state); return true; }
    buf.value += c;
    advance(state);
  }
  return true;
}

// A `"` opens a quoted value only at the start of a value (after a slot
// opener, separator or whitespace) and only when its closing quote comes
// before the next blank line. Otherwise it is a literal character — an
// inch mark or a stray quote must not swallow the rest of the document.
function opensQuotedValue(state: LexState): boolean {
  const { src, cur } = state;
  const prev = src.charAt(cur.offset - 1);
  if (!/[\s|(,:]/.test(prev)) return false;
  for (let i = cur.offset + 1; i < src.length; i += 1) {
    const c = src.charAt(i);
    if (c === '\\') { i += 1; continue; }
    if (c === '"') return true;
    if (c === '\n' && src.charAt(i + 1) === '\n') return false;
  }
  return false;
}

function handleColon(state: LexState, buf: RunBuf, _closer: Closer): boolean {
  // M15.form-fill: `:` as key-value separator inside param state. Only
  // fires when the buffer accumulated so far is a single bare identifier
  // (so `href https://example.org` keeps the `://` as content; the space
  // already split key/value).
  const { src, cur } = state;
  if (src.charAt(cur.offset) !== ':') return false;
  if (!isLeadingIdentifier(buf.value)) return false;
  flushTrimmedKey(state, buf);
  emitHyphenSeparator(state);
  return true;
}

function isLeadingIdentifier(s: string): boolean {
  return /^\s*[A-Za-z][A-Za-z0-9_-]*\s*$/.test(s);
}

function handleComma(
  state: LexState,
  buf: RunBuf,
  closer: Closer,
): boolean {
  // Comma is structural only inside parens; inside pipes it's literal.
  if (closer !== ')') return false;
  if (state.src.charAt(state.cur.offset) !== ',') return false;
  flushTextRun(state, buf);
  emitComma(state);
  return true;
}

function handleHyphen(
  state: LexState,
  buf: RunBuf,
  _closer: Closer,
): boolean {
  const { src, cur } = state;
  if (src.charAt(cur.offset) !== '-') return false;
  if (src.charAt(cur.offset + 1) !== ' ') return false;
  if (!buf.value.endsWith(' ')) return false;
  flushTrimmedKey(state, buf);
  emitHyphenSeparator(state);
  return true;
}

function flushTrimmedKey(state: LexState, buf: RunBuf): void {
  // Drop the trailing space the user typed before the separator — it's
  // part of the separator surface, not the key text. Emit a TextRun
  // whose end-loc lands before the spaces.
  const trimmed = buf.value.replace(/ +$/, '');
  const dropped = buf.value.length - trimmed.length;
  if (trimmed.length === 0) return;
  state.tokens.push({
    kind: 'textRun',
    value: trimmed,
    loc: {
      file: state.file,
      line: buf.start.line,
      col: buf.start.col,
      offset: buf.start.offset,
      length: state.cur.offset - dropped - buf.start.offset,
    },
  });
}

function handleBang(
  state: LexState,
  buf: RunBuf,
  closer: Closer,
): boolean {
  const { src, cur } = state;
  if (src.charAt(cur.offset) !== '!') return false;
  if (!isBangAtSlotEnd(state, closer)) return false;
  flushTextRun(state, buf);
  emitBang(state);
  return true;
}

function isBangAtSlotEnd(state: LexState, closer: Closer): boolean {
  // `!` is a Bang flag-marker only when followed (after optional inline
  // whitespace) by the closer or a comma — the param "ends" right after.
  let i = state.cur.offset + 1;
  while (state.src.charAt(i) === ' ' || state.src.charAt(i) === '\t') i += 1;
  const next = state.src.charAt(i);
  if (next === closer) return true;
  if (closer === ')' && next === ',') return true;
  return false;
}

// ---------------------------------------------------------------------------
// Token emitters.
// ---------------------------------------------------------------------------

function emitCloser(state: LexState, closer: Closer): void {
  const start = snapshot(state.cur);
  advance(state);
  if (closer === ')') {
    const tok: ParenClose = {
      kind: 'parenClose',
      loc: locFrom(state.file, start, state.cur),
    };
    state.tokens.push(tok);
  } else {
    const tok: PipeClose = {
      kind: 'pipeClose',
      loc: locFrom(state.file, start, state.cur),
    };
    state.tokens.push(tok);
  }
}

function emitComma(state: LexState): void {
  const start = snapshot(state.cur);
  advance(state);
  const tok: Comma = {
    kind: 'comma',
    loc: locFrom(state.file, start, state.cur),
  };
  state.tokens.push(tok);
}

function emitHyphenSeparator(state: LexState): void {
  const start = snapshot(state.cur);
  advance(state);
  const tok: HyphenSeparator = {
    kind: 'hyphenSeparator',
    loc: locFrom(state.file, start, state.cur),
  };
  state.tokens.push(tok);
}

function emitBang(state: LexState): void {
  const start = snapshot(state.cur);
  advance(state);
  const tok: Bang = {
    kind: 'bang',
    loc: locFrom(state.file, start, state.cur),
  };
  state.tokens.push(tok);
}
