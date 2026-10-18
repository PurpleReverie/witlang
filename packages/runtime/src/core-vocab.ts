// Core reserved node-vocabulary (M10.core-vocab Thread 2 + 3).
//
// These names need no `#def` in source — the resolver skips binding
// lookup for them, and renderers ship explicit handlers. `node` is a
// universal opaque pass-through; the rest mirror HTML's semantic shapes.

export const RESERVED_OPAQUE = 'node';

export const CORE_VOCAB_NAMES: readonly string[] = [
  // Headings.
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  // Inline marks.
  'em', 'strong', 'code', 'u', 's', 'sub', 'sup', 'mark', 'small', 'br',
  // Lists.
  'ul', 'ol', 'li', 'dl', 'dt', 'dd',
  // Links + media.
  'a', 'img', 'figure', 'figcaption', 'audio', 'video',
  // Tables.
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption',
  // Blocks.
  'p', 'blockquote', 'pre', 'hr',
  // Sectioning.
  'section', 'article', 'aside', 'header', 'footer', 'nav', 'main',
  // Generic containers — the building blocks for author-defined layout
  // (`@div class:"card" ... div@`, inline `@span`).
  'div', 'span',
  // Layout — invisible flex row + columns. Put an image/table in one
  // column and prose in another to place them side by side, without
  // floats. `@col |size 220|` fixes a column's width; a bare `@col` fills.
  'row', 'col',
  // Other.
  'cite',
];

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
  'mathblock', 'diagram',
]);

export function isCoreBlockName(name: string): boolean {
  return CORE_BLOCK_NAMES.has(name);
}
