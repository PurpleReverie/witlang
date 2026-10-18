// Core reserved node-vocabulary (M10.core-vocab Thread 2 + 3).
//
// These names need no `#def` in source — the resolver skips binding
// lookup for them, and renderers ship explicit handlers. `node` is a
// universal opaque pass-through; the rest mirror HTML's semantic shapes.

export const RESERVED_OPAQUE = 'node';

export { CORE_VOCAB_NAMES } from '@witlang/parser';
import { CORE_VOCAB_NAMES } from '@witlang/parser';

const CORE_VOCAB_SET = new Set<string>([...CORE_VOCAB_NAMES, RESERVED_OPAQUE]);

export function isReservedNodeName(name: string): boolean {
  return CORE_VOCAB_SET.has(name);
}

export function isCoreVocabName(name: string): boolean {
  return CORE_VOCAB_SET.has(name) && name !== RESERVED_OPAQUE;
}

// Core names that are block-level in the output. A use of one inside a
// paragraph ends the paragraph around it (`Above.\n@hr\nBelow.`), so no
// renderer ever nests a block element in a `<p>`.
const CORE_BLOCK_NAMES = new Set<string>([
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'blockquote', 'pre', 'hr',
  'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'figure', 'figcaption',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'row', 'col',
  'section', 'article', 'aside', 'header', 'footer', 'nav', 'main', 'div',
  'mathblock', 'diagram', 'contents', 'footnotes', 'bibliography',
]);

export function isCoreBlockName(name: string): boolean {
  return CORE_BLOCK_NAMES.has(name);
}
