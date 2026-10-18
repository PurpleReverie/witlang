// Footnotes: `(fn … fn)` becomes a numbered superscript link, and its text
// joins a notes list. The list goes where `@footnotes` stands — each one
// takes the notes since the previous — or, without any, before each new
// chapter (`h1` with class `wit-chapter`), before the reference list
// (`@bibliography`), and at the end of the document.
// Chrome's PDF can't place notes at the foot of a page, so these are
// endnotes. Numbers run through the whole document.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import type { Loc, NodeUse } from '@witlang/parser';

import { hasClass, inlineBody, isUse, rewrite, text, use, type Item, type Visit } from './academic-tree.js';

interface Note { n: number; body: Item[]; loc: Loc }
interface Notes { pending: Note[]; count: number }

export function collectFootnotes(children: Item[]): void {
  const notes: Notes = { pending: [], count: 0 };
  if (hasPlacement(children)) {
    rewrite(children, visitor(notes));
    // Notes after the last `@footnotes` still need a list.
    if (children.length > 0) children.push(...flush(notes, children[children.length - 1]!.loc));
    return;
  }
  const out: Item[] = [];
  for (const block of children) {
    if (isChapter(block) || isUse(block, 'bibliography')) out.push(...flush(notes, block.loc));
    const one = [block];
    rewrite(one, visitor(notes));
    out.push(...one);
  }
  if (out.length > 0) out.push(...flush(notes, out[out.length - 1]!.loc));
  children.splice(0, children.length, ...out);
}

function visitor(notes: Notes): Visit {
  return (node) => {
    if (isUse(node, 'fn') && node.body !== null) return [marker(node, notes)];
    if (isUse(node, 'footnotes') && node.body === null) return flush(notes, node.loc);
    return undefined;
  };
}

function hasPlacement(children: Item[]): boolean {
  let found = false;
  rewrite(children, (node) => { if (isUse(node, 'footnotes')) found = true; return undefined; });
  return found;
}

function isChapter(block: Item): boolean {
  return isUse(block, 'h1') && hasClass(block, (c) => c === 'wit-chapter');
}

function marker(fn: NodeUse, notes: Notes): NodeUse {
  const n = (notes.count += 1);
  notes.pending.push({ n, body: inlineBody(fn.body), loc: fn.loc });
  const link = use('a', { id: `fnref-${n}`, href: `#fn-${n}` }, [text(String(n), fn.loc)], fn.loc);
  return use('sup', { class: 'wit-fnref' }, [link], fn.loc);
}

// The notes so far as a list, emptying the pending ones.
function flush(notes: Notes, loc: Loc): Item[] {
  const due = notes.pending.splice(0);
  if (due.length === 0) return [];
  const items = due.map((note) => use('li', { id: `fn-${note.n}` }, [
    { kind: 'paragraph', children: [...note.body, text(' ', note.loc), backref(note)], loc: note.loc } as Item,
  ], note.loc, false));
  const start = due[0]!.n;
  const list = use('ol', start === 1 ? {} : { start: String(start) }, items, loc, false);
  return [use('section', { class: 'wit-footnotes' }, [list], loc, false)];
}

function backref(note: Note): NodeUse {
  return use('a', { class: 'wit-backref', href: `#fnref-${note.n}` }, [text('↩', note.loc)], note.loc);
}
