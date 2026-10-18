// `@table` HTML renderer (M10.core-vocab Thread 4).
//
// Supports four authoring forms:
//   1. Inline CSV-style: `|rows [[Header,...], [Row1,...], ...]|`
//   2. Records with positional schema: `|schema [k1, k2]| |rows [...]|`
//   3. Records with labelled schema: `|schema { k - Label, ... }| |rows [...]|`
//   4. Body-based: `@row`/`@col` (or `@tr`/`@td`/`@th`) child nodes — the
//      only form whose cells may carry rich content (links, emphasis,
//      nested nodes) rather than plain strings.
//
// `|caption ...|` adds a `<caption>` element.
// `|header N|`, `|header false|`, `|header [a,b,c]|` override the
// default "row 0 of rows is the header" behaviour (forms 1–3); for the
// body-based form `|header false|` turns off the first-row header.
//
// Row values may be parsed Records (when `|rows @sites|` was inlined as
// a Collection of Records by the resolver) or strings (CSV style).

import {
  tryParseCollectionFromText,
} from '@witlang/parser';
import type {
  Collection as CollectionNode, DataValue,
  NodeUse, Param, Record as RecordNode,
} from '@witlang/parser';
import { escapeHtml } from './escape.js';
import { renderBodyTable } from './render-table-body.js';
import { coreAttrs } from './render-core-vocab.js';

// Renders a node's body to HTML (shared with the main renderer) so
// body-based table cells can hold the same rich content as any node.
export type NodeBodyRenderer = (use: NodeUse) => string;

export function tryRenderTable(
  use: NodeUse,
  renderNodeBody: NodeBodyRenderer,
): string | null {
  if (use.name !== 'table') return null;
  const rows = readRowsParam(use.params);
  // No `rows` param: author the table from `@row`/`@col` (or `@tr`/`@td`/
  // `@th`) child nodes. Falls back to an empty `<table></table>` when the
  // body has no row children (preserving `@table table@`).
  if (rows === null) return renderBodyTable(use, renderNodeBody, captionHtml(paramOf(use.params, 'caption')));
  const schema = readSchemaParam(use.params) ?? deriveSchemaFromRecords(rows);
  const header = pickHeader(use.params, rows, schema);
  const body = pickBody(rows, schema, header.usedFromRows);
  const caption = paramOf(use.params, 'caption');
  return renderHtmlTable(header.cells, body, schema, caption, coreAttrs(use.params, 'table'));
}

function captionHtml(caption: string | undefined): string {
  return caption === undefined ? '' : `<caption>${escapeHtml(caption)}</caption>`;
}

// ---------------------------------------------------------------------------
// Param parsing.
// ---------------------------------------------------------------------------

function readRowsParam(params: readonly Param[]): CollectionNode | null {
  const p = findParam(params, 'rows');
  if (p === undefined) return null;
  // A `@ref` rows value (e.g. `|rows @sales|`) is resolved to its collection
  // by the expander and left on typedValue — prefer it over literal text.
  if (p.typedValue !== undefined && p.typedValue.kind === 'collection') {
    return p.typedValue;
  }
  const trimmed = p.value.trim();
  if (!trimmed.startsWith('[')) return null;
  const r = tryParseCollectionFromText(
    trimmed,
    { file: '', line: 1, col: 1, offset: 0, length: trimmed.length },
  );
  return r === null ? null : r.collection;
}

// When rows are records and no schema was given, use the first record's
// keys as the columns — so a loaded collection of records renders directly.
function deriveSchemaFromRecords(rows: CollectionNode): SchemaInfo | null {
  const first = rows.items[0];
  if (first === undefined || first.kind !== 'record') return null;
  const keys = first.fields.map((f) => f.key);
  if (keys.length === 0) return null;
  return { keys, labels: keys, isLabelled: false };
}

interface SchemaInfo {
  keys: string[];                 // record field keys
  labels: string[];               // display labels
  isLabelled: boolean;
}

function readSchemaParam(params: readonly Param[]): SchemaInfo | null {
  const p = findParam(params, 'schema');
  if (p === undefined) return null;
  if (p.typedValue !== undefined && p.typedValue.kind === 'collection') {
    const keys = p.typedValue.items.map(asStringValue);
    return { keys, labels: keys, isLabelled: false };
  }
  // `schema: { name: Site, status: Status }` — data key → header label.
  if (p.typedValue !== undefined && p.typedValue.kind === 'record') {
    const fields = p.typedValue.fields;
    return { keys: fields.map((f) => f.key), labels: fields.map((f) => asStringValue(f.value)), isLabelled: true };
  }
  const trimmed = p.value.trim();
  if (trimmed.startsWith('{')) return parseLabelledSchema(trimmed);
  if (trimmed.startsWith('[')) return parsePositionalSchema(trimmed);
  return null;
}

function parsePositionalSchema(text: string): SchemaInfo | null {
  const r = tryParseCollectionFromText(text, baseLoc(text));
  if (r === null) return null;
  const keys = r.collection.items.map(asStringValue);
  return { keys, labels: keys, isLabelled: false };
}

function parseLabelledSchema(text: string): SchemaInfo | null {
  // Reuse the record parser by wrapping text directly.
  // Note: we go through the collection parser indirectly by quick-parsing.
  // Instead, parse a leading `{ ... }` here — simple split.
  const inner = text.replace(/^\{|\}$/g, '').trim();
  const keys: string[] = [];
  const labels: string[] = [];
  for (const field of splitTopLevel(inner, ',')) {
    const m = /^([^-]+?)\s+-\s+(.*)$/.exec(field.trim());
    if (m === null) { keys.push(field.trim()); labels.push(field.trim()); continue; }
    keys.push(m[1]!.trim());
    labels.push(m[2]!.trim());
  }
  return { keys, labels, isLabelled: true };
}

function splitTopLevel(text: string, sep: ','): string[] {
  const out: string[] = [];
  let depth = 0;
  let buf = '';
  for (const c of text) {
    if (c === '{' || c === '[') depth += 1;
    else if (c === '}' || c === ']') depth -= 1;
    if (c === sep && depth === 0) { out.push(buf); buf = ''; continue; }
    buf += c;
  }
  if (buf.trim().length > 0) out.push(buf);
  return out;
}

// ---------------------------------------------------------------------------
// Header / body partitioning.
// ---------------------------------------------------------------------------

interface HeaderPick {
  cells: string[] | null;
  usedFromRows: number;            // count of rows consumed for header
}

function pickHeader(
  params: readonly Param[],
  rows: CollectionNode,
  schema: SchemaInfo | null,
): HeaderPick {
  const raw = paramOf(params, 'header');
  const override = pickHeaderOverride(raw, rows);
  if (override !== undefined) return override;
  if (schema !== null) return { cells: schema.labels, usedFromRows: 0 };
  return pickDefaultHeader(rows);
}

function pickHeaderOverride(
  raw: string | undefined, rows: CollectionNode,
): HeaderPick | undefined {
  if (raw === 'false') return { cells: null, usedFromRows: 0 };
  if (raw !== undefined && raw.startsWith('[')) {
    const r = tryParseCollectionFromText(raw, baseLoc(raw));
    if (r !== null) {
      return { cells: r.collection.items.map(asStringValue), usedFromRows: 0 };
    }
  }
  if (raw !== undefined && /^\d+$/.test(raw)) {
    const idx = parseInt(raw, 10);
    const row = rows.items[idx];
    if (row !== undefined && row.kind === 'collection') {
      return { cells: row.items.map(asStringValue), usedFromRows: idx + 1 };
    }
  }
  return undefined;
}

function pickDefaultHeader(rows: CollectionNode): HeaderPick {
  if (rows.items.length === 0) return { cells: null, usedFromRows: 0 };
  const first = rows.items[0];
  if (first === undefined || first.kind !== 'collection') {
    return { cells: null, usedFromRows: 0 };
  }
  return { cells: first.items.map(asStringValue), usedFromRows: 1 };
}

function pickBody(
  rows: CollectionNode,
  schema: SchemaInfo | null,
  skip: number,
): DataValue[] {
  if (schema !== null) return rows.items;          // every row is data
  return rows.items.slice(skip);
}

// ---------------------------------------------------------------------------
// HTML emission.
// ---------------------------------------------------------------------------

function renderHtmlTable(
  header: string[] | null,
  bodyRows: DataValue[],
  schema: SchemaInfo | null,
  caption: string | undefined,
  attrs: string,
): string {
  let out = `<table${attrs}>`;
  if (caption !== undefined) out += `<caption>${escapeHtml(caption)}</caption>`;
  if (header !== null) out += renderHead(header);
  out += '<tbody>';
  for (const row of bodyRows) out += renderBodyRow(row, schema);
  out += '</tbody></table>';
  return out;
}

function renderHead(cells: readonly string[]): string {
  let row = '<tr>';
  for (const c of cells) row += `<th>${escapeHtml(c)}</th>`;
  return `<thead>${row}</tr></thead>`;
}

function renderBodyRow(row: DataValue, schema: SchemaInfo | null): string {
  if (row.kind === 'collection') return renderCellRow(row.items.map(asStringValue));
  if (row.kind === 'record' && schema !== null) {
    return renderCellRow(extractByKeys(row, schema.keys));
  }
  return `<tr><td>${escapeHtml(asStringValue(row))}</td></tr>`;
}

function renderCellRow(cells: readonly string[]): string {
  let row = '<tr>';
  for (const c of cells) row += `<td>${escapeHtml(c)}</td>`;
  return row + '</tr>';
}

function extractByKeys(rec: RecordNode, keys: readonly string[]): string[] {
  const out: string[] = [];
  for (const k of keys) {
    const field = rec.fields.find((f) => f.key === k);
    out.push(field === undefined ? '' : asStringValue(field.value));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Helpers.
// ---------------------------------------------------------------------------

function paramOf(params: readonly Param[], name: string): string | undefined {
  for (const p of params) if (p.name === name) return p.value;
  return undefined;
}

function findParam(params: readonly Param[], name: string): Param | undefined {
  for (const p of params) if (p.name === name) return p;
  return undefined;
}

function asStringValue(v: DataValue): string {
  if (v.kind === 'stringValue') return v.value;
  if (v.kind === 'numberValue') return v.raw ?? String(v.value);
  if (v.kind === 'booleanValue') return String(v.value);
  if (v.kind === 'nullValue') return '';
  return '';
}

function baseLoc(text: string) {
  return { file: '', line: 1, col: 1, offset: 0, length: text.length };
}
