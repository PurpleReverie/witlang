// `@contents(depth: n)` — a linked list of the outline's headings, nested
// by level, `depth` levels deep (2 by default) counted from the highest
// level present. Headings without an id get one from their words, so the
// links have somewhere to go. There are no page numbers: Chrome's PDF can't
// compute them; the PDF outline gives the same jumps.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import type { Loc, NodeUse } from '@witlang/parser';

import type { Outline } from './academic-number.js';
import type { Labels } from './academic-settings.js';
import { isUse, param, plainText, rewrite, setParam, text, use, type Item } from './academic-tree.js';

export function buildContents(children: Item[], outline: Outline, labels: Labels): void {
  let present = false;
  rewrite(children, (node) => { if (isUse(node, 'contents')) present = true; return undefined; });
  if (!present) return;
  giveIds(outline);
  const list = (node: NodeUse): Item[] => (outline.headings.length === 0 ? [] : [contents(node, outline, labels)]);
  rewrite(children, (node) => (isUse(node, 'contents') && node.body === null ? list(node) : undefined));
}

function giveIds(outline: Outline): void {
  const taken = new Set(outline.headings.map((h) => param(h.use, 'id')).filter((x) => x !== undefined));
  for (const { use: h } of outline.headings) {
    if (param(h, 'id') !== undefined) continue;
    const base = slug(plainText(h.body ?? []).replace(/^[\d.]+\s+/, '')) || 'section';
    let id = base;
    for (let n = 2; taken.has(id); n += 1) id = `${base}-${n}`;
    taken.add(id);
    setParam(h, 'id', id);
  }
}

function slug(words: string): string {
  return words.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
}

function contents(at: NodeUse, outline: Outline, labels: Labels): NodeUse {
  const depth = Number(param(at, 'depth') ?? 2) || 2;
  const top = Math.min(...outline.headings.map((h) => h.level));
  const shown = outline.headings.filter((h) => h.level < top + depth);
  const heading = use('h2', {}, [text(labels.contents, at.loc)], at.loc, false);
  return use('nav', { class: 'wit-contents' }, [heading, nest(shown, top, at.loc)], at.loc, false);
}

// A nested `ul` from a flat, ordered list of headings and their levels.
function nest(headings: Outline['headings'], level: number, loc: Loc): NodeUse {
  const items: NodeUse[] = [];
  let i = 0;
  while (i < headings.length) {
    const h = headings[i]!;
    let j = i + 1;
    while (j < headings.length && headings[j]!.level > level) j += 1;
    const children = headings.slice(i + 1, j);
    const body: Item[] = [entry(h.use, loc)];
    if (children.length > 0) body.push(nest(children, level + 1, loc));
    items.push(use('li', {}, body, loc, false));
    i = j;
  }
  return use('ul', {}, items, loc, false);
}

function entry(heading: NodeUse, loc: Loc): NodeUse {
  const words = structuredClone(heading.body ?? []) as Item[];
  return use('a', { href: `#${param(heading, 'id')}` }, words, loc);
}
