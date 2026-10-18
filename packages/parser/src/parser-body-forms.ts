// Form-fill data definitions: a definition body whose every non-blank,
// non-comment line is `key: value` is a record —
//
//   #keeper
//     name: Aldous Vane
//     years: 31
//   keeper#
//
// (Uses no longer read form-fill: a use's body is always content.)
// Quoted values `"..."` are unquoted; `\:` `\"` `\\` `\{` `\}` escape.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import { ErrorCode } from './errors.js';
import { ParseError } from './parser-errors.js';
import type { Comment, Record as RecordNode } from './ast.js';
import type { Loc } from './loc.js';

// ---------------------------------------------------------------------------
// Form-fill detection.
// ---------------------------------------------------------------------------

// Raw-text form-fill shape check. M15 form-fill bodies bypass the inline
// parser to preserve emphasis markers (`_text_`, `*term*`) as literal
// characters inside field values. Detection runs on the unparsed body
// substring (between the opener and the matching closer).
//
// Form-fill requires at least TWO non-blank non-comment lines, and the
// first such line must look like `<id>:`. A single content line wrapped
// in blank lines stays a prose body — that's the `@x k:v x@` rule
// extended to raw spans like `\nFrom ::source::: ::body::.\n`.
export function isFormFillRawText(text: string): boolean {
  if (!text.includes('\n')) return false; // single-line bodies fall through
  const lines = text.split('\n');
  let contentSeen = 0;
  let firstLooksLikeField = false;
  for (const line of lines) {
    if (isBlankOrComment(line)) continue;
    if (contentSeen === 0) {
      firstLooksLikeField = looksLikeFieldLine(line);
    }
    contentSeen += 1;
    if (contentSeen >= 2) break;
  }
  return contentSeen >= 2 && firstLooksLikeField;
}

// Field keys are lowercase identifiers (`title:`, `year:`). A capitalised
// label opens a sentence — "Interviewer: …", "Background: …", "Note: …" —
// so a body led by one is prose, not a form.
function looksLikeFieldLine(line: string): boolean {
  return /^\s*[a-z][A-Za-z0-9_-]*\s*:/.test(line);
}

function isBlankOrComment(line: string): boolean {
  if (/^\s*$/.test(line)) return true;
  if (/^\s*~/.test(line)) return true;
  return false;
}

// ---------------------------------------------------------------------------
// Form-fill parse.
// ---------------------------------------------------------------------------

// Parse a form-fill body string into a list of (key, value) fields.
// Throws E_MALFORMED_FORM_FIELD on a line that isn't a comment, blank, or
// `<id>:<value>` shape. Operates on raw source text (M15 fix): bodies
// reaching form-fill bypass the inline parser so emphasis markers such as
// `_journal_` and `*term*` survive as literal characters in field values.
//
// M16: a `key:` with empty same-line value followed by deeper-indented
// lines consumes the indented block as the value (see takeIndentedBlock).
export function parseFormFillFields(
  rawText: string,
  loc: Loc,
): { key: string; value: string }[] {
  const fields: { key: string; value: string }[] = [];
  const lines = rawText.split('\n');
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    if (isBlankOrComment(line)) { i += 1; continue; }
    const m = /^(\s*)([A-Za-z][A-Za-z0-9_-]*)\s*:(.*)$/.exec(line);
    if (m === null) {
      throw new ParseError(
        ErrorCode.E_MALFORMED_FORM_FIELD,
        `form-fill body line is not <key>:<value>: ${line.trim()}`,
        loc,
      );
    }
    const indent = m[1]!;
    const rest = m[3]!;
    if (rest.trim().length > 0) {
      fields.push({ key: m[2]!, value: parseFieldValueText(rest) });
      i += 1; continue;
    }
    const block = takeIndentedBlock(lines, i + 1, indent, () => false);
    fields.push({ key: m[2]!, value: block.value });
    i = block.nextIndex;
  }
  return fields;
}

// M16.multi-line-param-values: indented-continuation helper.
//
// Given the line array, the index of the first candidate continuation
// line, and the key line's leading whitespace prefix, consume lines whose
// leading whitespace starts with the prefix AND has at least one
// additional character. Stop at a line at ≤ key indent OR when the
// optional `stop` predicate returns true on a content line. Each kept
// line has the outer prefix stripped; inner indent is preserved. Blank
// lines inside the block are kept verbatim; trailing blank lines on the
// joined value are stripped.
export function takeIndentedBlock(
  lines: string[],
  startIndex: number,
  keyIndent: string,
  stop: (line: string) => boolean,
): { value: string; nextIndex: number } {
  // Find the first non-blank candidate; it sets whether a block exists.
  let scan = startIndex;
  while (scan < lines.length && /^\s*$/.test(lines[scan]!)) scan += 1;
  if (scan >= lines.length) return { value: '', nextIndex: startIndex };
  const first = lines[scan]!;
  if (!isStrictlyDeeperIndent(first, keyIndent)) {
    return { value: '', nextIndex: startIndex };
  }
  if (stop(first)) return { value: '', nextIndex: startIndex };
  // Found a deeper-indented continuation — include any leading blank
  // lines between the key line and this point as part of the value.
  const collected: string[] = [];
  let i = startIndex;
  while (i < lines.length) {
    const ln = lines[i]!;
    if (/^\s*$/.test(ln)) { collected.push(''); i += 1; continue; }
    if (!isStrictlyDeeperIndent(ln, keyIndent)) break;
    if (stop(ln)) break;
    collected.push(ln.slice(keyIndent.length).replace(/[ \t]+$/, ''));
    i += 1;
  }
  while (collected.length > 0 && collected[collected.length - 1] === '') {
    collected.pop();
  }
  // W-22: strip the common leading indentation of the collected lines so
  // a multi-line `body:` value renders as flush text instead of carrying
  // 4 leading spaces from the source layout into every Text node.
  return { value: dedentCommonLeading(collected).join('\n'), nextIndex: i };
}

// Strip the common leading whitespace from non-empty lines. Blank lines
// stay blank. If lines contain no common prefix nothing is stripped.
function dedentCommonLeading(lines: readonly string[]): string[] {
  let common: string | null = null;
  for (const ln of lines) {
    if (ln.length === 0) continue;
    const m = /^[ \t]*/.exec(ln);
    const lead = m === null ? '' : m[0];
    if (common === null) { common = lead; continue; }
    common = longestCommonPrefix(common, lead);
    if (common.length === 0) break;
  }
  if (common === null || common.length === 0) return [...lines];
  return lines.map((ln) => ln.length === 0 ? ln : ln.slice(common.length));
}

function longestCommonPrefix(a: string, b: string): string {
  const n = Math.min(a.length, b.length);
  let i = 0;
  while (i < n && a.charAt(i) === b.charAt(i)) i += 1;
  return a.slice(0, i);
}

function isStrictlyDeeperIndent(line: string, keyIndent: string): boolean {
  if (!line.startsWith(keyIndent)) return false;
  const next = line.charAt(keyIndent.length);
  return next === ' ' || next === '\t';
}

function parseFieldValueText(raw: string): string {
  // One optional leading space is consumed (matches the `key: value`
  // idiom); trailing whitespace stripped. If the resulting value is
  // exactly `"..."`, surrounding quotes are stripped and `\"` / `\\`
  // inside are unescaped (mirrors pipe-form value-unquote). Otherwise
  // the value is kept as-is, with the four backslash escapes recognized
  // for opt-out characters (`\:` `\"` `\\`; `\_` / `\*` etc. pass
  // through literally because inline parsing isn't happening).
  let v = raw.replace(/[ \t]+$/, '');
  if (v.startsWith(' ')) v = v.slice(1);
  const quoted = tryUnquote(v);
  if (quoted !== null) return quoted;
  return stripFormFillEscapes(v);
}

// Form-fill values recognize `\"`, `\\`, `\:`, and `\,` escapes; other
// backslash sequences pass through literally (so `\_`, `\*` survive as
// `\_`, `\*` because inline parsing doesn't run on the value).
//
// W-20: `\,` is the documented author-side opt-out so a literal comma
// inside a `[ a, b, c ]` collection-shaped value can be safely captured
// without splitting items. The backslash is dropped here so the comma
// reaches the rendered output as a plain `,`.
function stripFormFillEscapes(s: string): string {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s.charAt(i);
    if (c === '\\' && i + 1 < s.length) {
      const next = s.charAt(i + 1);
      if (next === ':' || next === '"' || next === '\\' || next === ',') {
        out += next; i += 1; continue;
      }
    }
    out += c;
  }
  return out;
}

function tryUnquote(s: string): string | null {
  if (s.length < 2 || s.charAt(0) !== '"' || s.charAt(s.length - 1) !== '"') {
    return null;
  }
  let out = '';
  let i = 1;
  while (i < s.length - 1) {
    const c = s.charAt(i);
    if (c === '\\' && i + 1 < s.length - 1) {
      const n = s.charAt(i + 1);
      if (n === '"' || n === '\\') { out += n; i += 2; continue; }
    }
    out += c;
    i += 1;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Backslash escape stripping (post-pass for prose text).
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Form-fill → Record (for NodeDef body shape).
// ---------------------------------------------------------------------------

export function formFillToRecord(
  rawText: string,
  loc: Loc,
): RecordNode {
  const fields = parseFormFillFields(rawText, loc);
  return {
    kind: 'record',
    fields: fields.map((f) => ({
      key: f.key,
      value: {
        kind: 'stringValue',
        value: f.value,
        loc: structuredClone(loc),
      },
    })),
    loc: structuredClone(loc),
  };
}

// Silence unused-symbol warnings for types used only in JSDoc.
export type _Unused = Comment;
