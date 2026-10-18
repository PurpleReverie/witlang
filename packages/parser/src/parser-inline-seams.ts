// Paragraph seams for parseInline: where a line break between two
// pieces reads as a space, and where a paragraph must end because a block
// starts on the next line.

import type { Inline, Text } from './ast.js';
import type { TokenCursor } from './parser-cursor.js';

// Between two inline pieces of one paragraph, a line break in the source
// that neither token kept ("Yours,\n@sig\nand …") reads as a space —
// otherwise the words glue together.
export function lineBreakGap(source: string, prev: Inline | undefined, next: Inline): Text | null {
  if (prev === undefined || prev.kind === 'comment' || next.kind === 'comment') return null;
  if (prev.kind === 'text' && /\s$/.test(prev.value)) return null;
  if (next.kind === 'text' && /^\s/.test(next.value)) return null;
  const end = prev.loc.offset + prev.loc.length;
  // A text token's span may end in a line break and indentation its value
  // dropped (`Patterns:\n  (each …)`); count those too.
  const dropped = prev.kind === 'text' ? /\s*$/.exec(source.slice(prev.loc.offset, end))![0] : '';
  const between = dropped + source.slice(end, next.loc.offset);
  if (!/\n/.test(between) || /\S/.test(between)) return null;
  return { kind: 'text', value: ' ', loc: { ...prev.loc, offset: end, length: 0 } };
}

// A use opened at the start of a line whose body runs past a blank line
// (`Some prose.` then `(section` … `section)`) can only be a block: the
// paragraph above ends before it. Inline uses never cross a blank line.
export function opensBlockAcrossParagraphs(cursor: TokenCursor): boolean {
  const tok = cursor.current();
  if (tok.kind !== 'nodeOpen' || tok.closeless || tok.paired !== true) return false;
  const source = cursor.source();
  if (!/(^|\n)[ \t]*$/.test(source.slice(0, tok.loc.offset))) return false;
  for (let i = 1; ; i += 1) {
    const t = cursor.peek(i);
    if (t.kind === 'eof' || t.loc.offset >= (tok.closeEnd ?? 0)) return false;
    if (t.kind === 'paragraphBreak') return true;
  }
}
