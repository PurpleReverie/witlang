// Parenthesis form `(name … name)` — `@name … name@` for a known node.
//
// `(name` opens when: not glued to a word, `name` is a known node, a space,
// line break or its `(params)` follows, and a `name)` closes it — in the
// same paragraph, or, when `(name` stands alone on its line, alone on a
// later line. Anything else — `(see figure 2)`, `(a) first`, `(a few
// notes)` — is prose.

import { isHandleChar } from './char.js';
import type { LexState } from './lexer-internals.js';
import type { NodeOpen } from './tokens.js';

const STATEMENT_WORDS = new Set(['if', 'each', 'else', 'end']);

export function parenFormAt(state: LexState): NodeOpen['parenForm'] | null {
  const { src, cur } = state;
  // Glued to a word or `@x` it is a call's params; after `)` it may follow
  // a statement or another use: `(each @xs as x)(em @x em)(end)`.
  const name = openName(src, cur.offset);
  // A footnote may touch the word it annotates: `night(fn … fn)`.
  const glued = cur.offset > state.paragraphStart && /[\w@\]]/.test(src.charAt(cur.offset - 1));
  if (glued && !(name === 'fn' && /\w/.test(src.charAt(cur.offset - 1)))) return null;
  if (name === '' || STATEMENT_WORDS.has(name) || !state.known.has(name)) return null;
  const from = cur.offset + 1 + name.length;
  if (!/^[ \t\n(]/.test(src.charAt(from))) return null;
  if (closeInParagraph(src, from, name)) return 'inline';
  return opensOwnLine(src, cur.offset, from) && closeOnOwnLine(src, from, name) ? 'block' : null;
}

function closeInParagraph(src: string, from: number, name: string): boolean {
  const blank = /\n[ \t]*\n/g;
  blank.lastIndex = from;
  const end = blank.exec(src)?.index ?? src.length;
  const close = new RegExp(`(^|[^A-Za-z0-9_-])${escapeName(name)}\\)`);
  return close.test(src.slice(from, end));
}

// `(name` or `(name(params)` with only indentation before it on its line
// and nothing after it.
function opensOwnLine(src: string, at: number, from: number): boolean {
  const lineStart = src.lastIndexOf('\n', at - 1) + 1;
  const lineEnd = src.indexOf('\n', from);
  const rest = src.slice(from, lineEnd === -1 ? src.length : lineEnd);
  return /^[ \t]*$/.test(src.slice(lineStart, at)) && /^(\([^\n]*\))?[ \t]*$/.test(rest);
}

function closeOnOwnLine(src: string, from: number, name: string): boolean {
  return new RegExp(`^[ \\t]*${escapeName(name)}\\)[ \\t]*$`, 'm').test(src.slice(from));
}

// `name)` closes the nearest open `(name`: one of this paragraph, or a
// block-form one when the close stands alone on its line.
export function closesParenForm(state: LexState, name: string): boolean {
  const ownLine = closeStandsAlone(state, name);
  let depth = 0;
  let crossed = false;
  for (let k = state.tokens.length - 1; k >= 0; k -= 1) {
    const t = state.tokens[k]!;
    if (t.kind === 'paragraphBreak') {
      if (!ownLine) return false;
      crossed = true;
    }
    if (t.kind === 'nodeClose' && t.name === name) depth += 1;
    if (t.kind !== 'nodeOpen' || t.name !== name || t.parenForm === undefined) continue;
    if (depth > 0) { depth -= 1; continue; }
    return !crossed || (t.parenForm === 'block' && ownLine);
  }
  return false;
}

function closeStandsAlone(state: LexState, name: string): boolean {
  const { src, cur } = state;
  const lineStart = src.lastIndexOf('\n', cur.offset - 1) + 1;
  const end = cur.offset + name.length + 1;
  return /^[ \t]*$/.test(src.slice(lineStart, cur.offset)) && /^[ \t]*(\n|$)/.test(src.slice(end));
}

export function openName(src: string, atOffset: number): string {
  let i = atOffset + 1;
  while (isHandleChar(src.charAt(i))) i += 1;
  return src.slice(atOffset + 1, i);
}

function escapeName(name: string): string {
  return name.replace(/-/g, '\\-');
}
