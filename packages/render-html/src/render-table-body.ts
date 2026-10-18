// Body-based `@table`: rows and cells written as child nodes, so cells can
// hold links, emphasis and nested nodes.
//
//   @table
//   @caption Keepers caption@
//   @thead @tr @th Name th@ @th Years th@ tr@ thead@
//   @tbody @tr @td Vane td@ @td 31 td@ tr@ tbody@
//   table@
//
// `@row` and `@col` are interchangeable for row and cell (as are `@tr`/
// `@td`), so `@row @col … col@ row@` and `@col @row … row@ col@` render the
// same. Without `@thead`, the first row is the header unless
// `(header: false)`; a `@th` cell is always a header cell. Rows may sit in
// `@thead` / `@tbody` / `@tfoot` sections (B18), and an `@caption` child is
// the caption.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import type { Block, Inline, NodeUse, Param } from '@witlang/parser';

import type { NodeBodyRenderer } from './render-table.js';
import { coreAttrs } from './render-core-vocab.js';

const ROW_NAMES = new Set<string>(['row', 'col', 'tr']);
const CELL_NAMES = new Set<string>(['col', 'row', 'td', 'th']);

interface Parts { caption: NodeUse | null; head: NodeUse[]; body: NodeUse[]; foot: NodeUse[]; }

export function renderBodyTable(use: NodeUse, render: NodeBodyRenderer, paramCaption: string): string {
  const parts = tableParts(use);
  if (parts.head.length === 0 && parts.body.length > 0 && headed(use.params)) {
    parts.head = [parts.body.shift()!];
  }
  const caption = parts.caption === null ? paramCaption : `<caption>${inline(parts.caption, render)}</caption>`;
  let out = `<table${coreAttrs(use.params, 'table')}>${caption}`;
  if (parts.head.length > 0) out += `<thead>${rows(parts.head, true, render)}</thead>`;
  if (parts.body.length > 0) out += `<tbody>${rows(parts.body, false, render)}</tbody>`;
  if (parts.foot.length > 0) out += `<tfoot>${rows(parts.foot, false, render)}</tfoot>`;
  return out + '</table>';
}

function headed(params: readonly Param[]): boolean {
  return params.find((p) => p.name === 'header')?.value !== 'false';
}

// Rows by section; rows written straight under `@table` join the body.
export function tableParts(use: NodeUse): Parts {
  const parts: Parts = { caption: null, head: [], body: [], foot: [] };
  for (const child of childUses(use.body)) {
    if (child.name === 'caption') parts.caption = child;
    else if (child.name === 'thead') parts.head.push(...sectionRows(child));
    else if (child.name === 'tbody') parts.body.push(...sectionRows(child));
    else if (child.name === 'tfoot') parts.foot.push(...sectionRows(child));
    else if (ROW_NAMES.has(child.name)) parts.body.push(child);
  }
  return parts;
}

function sectionRows(section: NodeUse): NodeUse[] {
  return childUses(section.body).filter((u) => ROW_NAMES.has(u.name));
}

export function rowCells(row: NodeUse): NodeUse[] {
  return childUses(row.body).filter((u) => CELL_NAMES.has(u.name));
}

function rows(list: readonly NodeUse[], isHead: boolean, render: NodeBodyRenderer): string {
  return list.map((r) => renderRow(r, isHead, render)).join('');
}

function renderRow(row: NodeUse, isHead: boolean, render: NodeBodyRenderer): string {
  let out = '<tr>';
  for (const cell of rowCells(row)) {
    const tag = isHead || cell.name === 'th' ? 'th' : 'td';
    out += `<${tag}${coreAttrs(cell.params, tag)}>${inline(cell, render)}</${tag}>`;
  }
  return out + '</tr>';
}

// A cell body arrives wrapped in `<p>…</p>` when it is a single paragraph;
// unwrap it so a simple cell isn't `<td><p>x</p></td>`.
function inline(cell: NodeUse, render: NodeBodyRenderer): string {
  const html = render(cell).trim();
  const m = /^<p>([\s\S]*)<\/p>$/.exec(html);
  return m === null ? html : m[1]!.trim();
}

// Child `NodeUse`s of a body, descending one level into a Paragraph — an
// inline single-line `@tr … tr@` wraps its children in a Paragraph, while a
// multi-line one keeps them as direct block children.
export function childUses(body: readonly (Block | Inline)[] | null): NodeUse[] {
  if (body === null) return [];
  const out: NodeUse[] = [];
  for (const child of body) {
    if (child.kind === 'nodeUse') out.push(child);
    else if (child.kind === 'paragraph') {
      for (const inner of child.children) if (inner.kind === 'nodeUse') out.push(inner);
    }
  }
  return out;
}
