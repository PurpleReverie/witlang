// Footnotes from the academic pass, as Markdown's own: the marker
// `<sup class="wit-fnref">…1…</sup>` becomes `[^1]`, and a notes list
// (`section.wit-footnotes`) becomes `[^1]: text` lines, which GitHub and
// most Markdown renderers draw as footnotes.

import type { Inline, NodeUse } from '@witlang/parser';

import { plainText } from './render-escape.js';

type Child = NonNullable<NodeUse['body']>[number];

function hasClass(use: NodeUse, cls: string): boolean {
  return use.params.some((p) => p.name === 'class' && p.value.split(/\s+/).includes(cls));
}

export function isNoteMarker(use: NodeUse): boolean {
  return use.name === 'sup' && hasClass(use, 'wit-fnref');
}

export function noteMarker(use: NodeUse): string {
  return `[^${plainText(use.body).trim()}]`;
}

export function isNotesList(use: NodeUse): boolean {
  return use.name === 'section' && hasClass(use, 'wit-footnotes');
}

export function notesList(use: NodeUse, renderInline: (item: Inline) => string): string {
  const items = uses(use.body).filter((u) => u.name === 'ol').flatMap((ol) => uses(ol.body)).filter((u) => u.name === 'li');
  return items.map((li) => {
    const n = (li.params.find((p) => p.name === 'id')?.value ?? '').replace(/^fn-/, '');
    const text = inlines(li.body).filter((i) => !(i.kind === 'nodeUse' && hasClass(i, 'wit-backref')))
      .map(renderInline).join('').replace(/\s*\n\s*/g, ' ').trim();
    return `[^${n}]: ${text}`;
  }).join('\n\n');
}

function uses(body: readonly Child[] | null): NodeUse[] {
  return (body ?? []).filter((c): c is NodeUse => c.kind === 'nodeUse');
}

function inlines(body: readonly Child[] | null): Inline[] {
  return (body ?? []).flatMap((c) => (c.kind === 'paragraph' ? c.children : [c as Inline]));
}
