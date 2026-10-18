// A referenced file's top-level `@@style` blocks apply to the document
// that references it — a format's look travels with its definitions.
// They go first, in reference order, so the document's own styles come
// later and win. A file reached twice (a diamond) contributes once.

import type { Block } from '@witlang/parser';

import type { ResolvedDocument } from './resolved-ast.js';

export function withReferencedStyles(
  children: Block[],
  referenced: readonly ResolvedDocument[],
): Block[] {
  const seen = new Set<Block>();
  const styles: Block[] = [];
  for (const doc of referenced) {
    for (const block of doc.children) {
      if (!isStyle(block) || seen.has(block)) continue;
      seen.add(block);
      styles.push(block);
    }
  }
  return styles.length === 0 ? children : [...styles, ...children];
}

function isStyle(block: Block): boolean {
  return block.kind === 'nodeUse' && block.name === 'style';
}
