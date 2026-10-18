// Core reserved node-vocabulary — names usable without a `#def`. The
// runtime binds them (core-vocab.ts); the lexer needs them to tell a node
// glued to a word (`H@sub 2 sub@O`) from a close.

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

