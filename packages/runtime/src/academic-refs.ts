// `@ref(id)` — a link to a labelled heading, figure, table or equation,
// reading "Section 2.1", "Figure 3"; `@ref(id, number)` gives the number
// alone. An unnumbered heading reads as its own words. An id nothing
// carries is E_UNKNOWN_LABEL.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import type { NodeUse } from '@witlang/parser';

import { ExpanderError, RuntimeErrorCode } from './errors.js';
import type { Outline, Target } from './academic-number.js';
import type { Labels } from './academic-settings.js';
import { isUse, positional, rewrite, text, use, type Item } from './academic-tree.js';

export function resolveRefs(children: Item[], outline: Outline, labels: Labels): void {
  rewrite(children, (node) => (isUse(node, 'ref') && node.body === null ? [link(node, outline, labels)] : undefined));
}

function link(ref: NodeUse, outline: Outline, labels: Labels): NodeUse {
  const [id = '', form] = positional(ref);
  const target = outline.targets.get(id);
  if (target === undefined) {
    throw new ExpanderError(RuntimeErrorCode.E_UNKNOWN_LABEL, outline.ids.has(id)
      ? `@ref(${id}): "${id}" is on something that isn't numbered — a figure or table needs a caption`
      : `@ref(${id}): no heading, figure, table or equation has id "${id}"`, ref.loc);
  }
  return use('a', { href: `#${id}` }, [text(words(target, labels, form === 'number'), ref.loc)], ref.loc);
}

function words(target: Target, labels: Labels, numberOnly: boolean): string {
  if (target.number === null) return target.text;
  return numberOnly ? target.number : `${labels[target.kind]} ${target.number}`;
}
