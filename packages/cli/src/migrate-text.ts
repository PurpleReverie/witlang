// Text helpers for `wit migrate`: edits, top-level splitting, and writing
// a value so 0.3 parens read it back unchanged.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

export interface Edit { start: number; end: number; text: string; }

// Apply non-overlapping edits (any order) to `src`.
export function applyEdits(src: string, edits: readonly Edit[]): string {
  const sorted = [...edits].sort((a, b) => b.start - a.start || b.end - a.end);
  let out = src;
  let limit = Infinity;
  for (const e of sorted) {
    if (e.end > limit) continue; // overlaps a later edit: keep the first
    out = out.slice(0, e.start) + e.text + out.slice(e.end);
    limit = e.start;
  }
  return out;
}

export interface Piece { start: number; end: number; text: string; }

// Non-empty pieces of `raw` between top-level `,` / line breaks (brackets,
// braces, parens and quotes nest; `\` escapes), trimmed, with offsets.
export function splitPieces(raw: string, newlines = true): Piece[] {
  const out: Piece[] = [];
  let start = 0;
  let depth = 0;
  let quote = false;
  for (let i = 0; i <= raw.length; i += 1) {
    const c = raw.charAt(i);
    if (c === '\\') { i += 1; continue; }
    if (c === '"') quote = !quote;
    else if (!quote && '([{'.includes(c) && c !== '') depth += 1;
    else if (!quote && ')]}'.includes(c) && c !== '') depth -= 1;
    const sep = !quote && depth === 0 && (c === ',' || (newlines && c === '\n'));
    if (i === raw.length || sep) {
      pushPiece(out, raw, start, i);
      start = i + 1;
    }
  }
  return out;
}

function pushPiece(out: Piece[], raw: string, from: number, to: number): void {
  const slice = raw.slice(from, to);
  const text = slice.trim();
  if (text === '') return;
  const start = from + slice.indexOf(text);
  out.push({ start, end: start + text.length, text });
}

// `"…"` around a whole value was stripped by 0.2 (`\"` and `\\` inside).
export function unquote(s: string): string {
  if (s.length < 2 || !s.startsWith('"') || !s.endsWith('"')) return s;
  return s.slice(1, -1).replace(/\\(["\\])/g, '$1');
}

// A value as 0.3 parens read it: unbalanced parens are escaped, and so is
// a comma that would start a new value — every comma in a positional
// value, or one followed by `key:` in a named value.
export function paramValue(value: string, positional: boolean): string {
  const v = balanced(value) ? value : value.replace(/[()]/g, '\\$&');
  return escapeTopCommas(v, positional).replace(/\n[ \t]*\n/g, '\n');
}

// Commas inside brackets, braces or parens belong to the nested value.
function escapeTopCommas(v: string, positional: boolean): string {
  let out = '';
  let depth = 0;
  for (let i = 0; i < v.length; i += 1) {
    const c = v.charAt(i);
    if (c === '\\') { out += v.slice(i, i + 2); i += 1; continue; }
    if ('([{'.includes(c)) depth += 1;
    if (')]}'.includes(c)) depth -= 1;
    const startsKey = /^,\s*[A-Za-z_][\w-]*:(?:\s|$)/.test(v.slice(i));
    out += c === ',' && depth === 0 && (positional || startsKey) ? '\\,' : c;
  }
  return out;
}

function balanced(s: string): boolean {
  let depth = 0;
  for (let i = 0; i < s.length; i += 1) {
    if (s.charAt(i) === '\\') { i += 1; continue; }
    if (s.charAt(i) === '(') depth += 1;
    if (s.charAt(i) === ')') depth -= 1;
    if (depth < 0) return false;
  }
  return depth === 0;
}

// `name: value` or a bare positional value. A 0.2 multi-word key
// (`|background colour - slate|`) becomes one identifier.
export function param(name: string | null, value: string): string {
  if (name === null) return paramValue(value, true);
  return `${name.trim().replace(/\s+/g, '_')}: ${paramValue(value, false)}`;
}

export function lineCol(src: string, offset: number): { line: number; col: number } {
  const before = src.slice(0, offset);
  const line = before.split('\n').length;
  return { line, col: offset - before.lastIndexOf('\n') };
}

export function lineIndent(src: string, offset: number): string {
  const start = src.lastIndexOf('\n', offset - 1) + 1;
  return /^[ \t]*/.exec(src.slice(start))![0];
}
