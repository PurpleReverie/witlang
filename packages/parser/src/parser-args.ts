// Split the raw text of `(…)` params into Param[].
//
//   @cite(Weil, 1952, page: 117)
//   @img(src: a.png, alt: Note: a ruler, 12 inches long)
//
// Pieces are separated by top-level commas and line breaks (brackets,
// braces and parens nest; `\` escapes). Positional values come first. A
// piece that starts `key:` (colon then space or end) starts a named param
// when `key` is one of the node's declared parameters — or, when the node's
// parameters aren't known (`declared` null), any identifier. Every other
// piece continues the previous named value, separator included, so a value
// runs until the next declared `key:` and needs no quoting.
//
// The parser splits with `declared` null; the expander re-splits with the
// definition's parameters once it knows them.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import type { Param } from './ast.js';
import type { Loc } from './loc.js';
import { probeParamValue } from './parser-data.js';

interface Piece { start: number; end: number; text: string; }

const KEY_RE = /^([A-Za-z_][\w-]*):(?:\s|$)/;

export function splitArgs(
  raw: string, declared: readonly string[] | null, loc: Loc,
): Param[] {
  const out: Param[] = [];
  let named: { name: string; start: number } | null = null;
  const flush = (end: number): void => {
    if (named === null) return;
    out.push(param(named.name, raw.slice(named.start, end), loc));
    named = null;
  };
  let lastEnd = 0;
  for (const piece of pieces(raw)) {
    const key = keyOf(piece, declared);
    if (key !== null) {
      flush(lastEnd);
      named = { name: key, start: piece.start + key.length + 1 };
    } else if (named === null) {
      out.push(param(null, piece.text, loc));
    }
    lastEnd = piece.end;
  }
  flush(lastEnd);
  return out;
}

function keyOf(piece: Piece, declared: readonly string[] | null): string | null {
  const m = KEY_RE.exec(piece.text);
  if (m === null) return null;
  return declared === null || declared.includes(m[1]!) ? m[1]! : null;
}

function param(name: string | null, rawValue: string, loc: Loc): Param {
  const raw = rawValue.trim();
  const p: Param = { name, value: unescape(raw), loc };
  // A list or record is read from the text as written, so an escaped comma
  // (`[Weil\, S., 1952]`) stays inside its item.
  const typed = probeParamValue(/^[[{]/.test(raw) ? raw : p.value, loc);
  if (typed !== null) p.typedValue = typed;
  return p;
}

// `\` before punctuation is that character; before anything else it stays.
function unescape(s: string): string {
  return s.replace(/\\([!-/:-@[-`{-~])/g, '$1');
}

// ---------------------------------------------------------------------------
// Top-level pieces.
// ---------------------------------------------------------------------------

// Non-empty, non-comment pieces between top-level `,` / line breaks, with
// their offsets in `raw` (leading/trailing whitespace excluded).
function pieces(raw: string): Piece[] {
  const out: Piece[] = [];
  let start = 0;
  let depth = 0;
  for (let i = 0; i <= raw.length; i += 1) {
    const c = raw.charAt(i);
    if (c === '\\') { i += 1; continue; }
    if ('([{'.includes(c) && c !== '') depth += 1;
    else if (')]}'.includes(c) && c !== '') depth -= 1;
    if (i === raw.length || (depth === 0 && (c === ',' || c === '\n'))) {
      pushPiece(out, raw, start, i);
      start = i + 1;
    }
  }
  return out;
}

function pushPiece(out: Piece[], raw: string, from: number, to: number): void {
  const slice = raw.slice(from, to);
  const text = slice.trim();
  if (text === '' || /^~(\s|$)/.test(text)) return;
  const start = from + slice.indexOf(text);
  out.push({ start, end: start + text.length, text });
}
