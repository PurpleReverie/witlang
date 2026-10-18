// Stray pass: a one-line definition without `!!` ends at the end of its
// line (B6). `#xs: [ a, b ]` followed on the next line by `(each @xs as i)`
// used to take the loop into the definition. When no `!!` follows in the
// paragraph, a paragraph break is inserted where the value's line ends —
// or, when the line opens a `{` / `[` it doesn't close, where that bracket
// closes (a multi-line record needs no `!!`).
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import type { StrayState } from './parser-stray-state.js';
import type { Token } from './tokens.js';

export function endLineDefAtLineEnd(st: StrayState, i: number): void {
  if (bangBangInParagraph(st.tokens, i)) return;
  const open = st.tokens[i]!;
  const at = valueEnd(st.source, open.loc.offset + open.loc.length);
  if (at === -1) return;
  insertBreak(st, i, at);
}

function bangBangInParagraph(tokens: Token[], i: number): boolean {
  for (let k = i + 1; k < tokens.length; k += 1) {
    const t = tokens[k]!;
    if (t.kind === 'bangBang') return true;
    if (t.kind === 'paragraphBreak' || t.kind === 'eof' || t.kind === 'hashOpen') return false;
    if (t.kind === 'additivePrefix') return false;
  }
  return false;
}

// Offset of the newline that ends the value, or -1 (the value reaches the
// end of the paragraph anyway).
function valueEnd(src: string, from: number): number {
  let depth = 0;
  for (let k = from; k < src.length; k += 1) {
    const c = src.charAt(k);
    if (c === '\\') { k += 1; continue; }
    if (c === '{' || c === '[') depth += 1;
    else if ((c === '}' || c === ']') && depth > 0) depth -= 1;
    else if (c === '\n') {
      // A blank line ends the paragraph — and the value — anyway.
      if (/^[ \t]*(\n|$)/.test(src.slice(k + 1))) return -1;
      if (depth === 0) return k;
    }
  }
  return -1;
}

// Put a paragraph break at the newline `at`: between two tokens, or by
// splitting the text run that holds it.
function insertBreak(st: StrayState, i: number, at: number): void {
  for (let k = i + 1; k < st.tokens.length; k += 1) {
    const t = st.tokens[k]!;
    const end = t.loc.offset + t.loc.length;
    if (t.loc.offset > at) { st.tokens.splice(k, 0, breakAt(t, at)); return; }
    if (end > at && t.kind === 'textRun') { st.tokens.splice(k, 1, ...splitRun(st.source, t, at)); return; }
    if (end > at) return; // inside a structural token — leave it
  }
}

function breakAt(near: Token, at: number): Token {
  return { kind: 'paragraphBreak', loc: { ...near.loc, offset: at, length: 1, col: 1 } };
}

// Split a text run at the source newline `at`. Escapes never consume a
// newline, so the n-th newline in the source slice is the n-th in `value`.
function splitRun(src: string, t: Token & { kind: 'textRun' }, at: number): Token[] {
  const nth = src.slice(t.loc.offset, at).split('\n').length - 1;
  const parts = t.value.split('\n');
  const head = parts.slice(0, nth + 1).join('\n');
  const tail = parts.slice(nth + 1).join('\n');
  const headLen = at - t.loc.offset;
  const out: Token[] = [];
  if (head !== '') out.push({ ...t, value: head, loc: { ...t.loc, length: headLen } });
  out.push(breakAt(t, at));
  if (tail !== '') {
    out.push({
      kind: 'textRun', value: tail,
      loc: { ...t.loc, line: t.loc.line + nth + 1, col: 1, offset: at + 1, length: t.loc.length - headLen - 1 },
    });
  }
  return out;
}
