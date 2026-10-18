// `@table` Markdown renderer (M10.core-vocab Thread 4).
//
// Emits a pipe-table with `---` separator after the header row. The
// authoring forms mirror the HTML renderer (inline-csv, schema-array,
// schema-record). Multi-line cell content is collapsed to spaces — for
// rich cells the author should reach for `@dl` etc.

import { tryParseCollectionFromText } from '@witlang/parser';
import type {
  Block, Collection as CollectionNode, DataValue, Inline, NodeUse, Param,
  Record as RecordNode,
} from '@witlang/parser';

// Renders a cell node's body to inline Markdown (shared with the block
// renderer), so body-form cells keep links and emphasis.
type CellBodyRenderer = (use: NodeUse) => string;

export function renderTableMarkdown(
  use: NodeUse, renderCellBody: CellBodyRenderer,
): string {
  const rows = readRowsParam(use.params);
  // No `rows` param: author from `@row`/`@col` (or `@tr`/`@td`/`@th`) child
  // nodes, mirroring the HTML renderer's body form.
  if (rows === null) return renderBodyTableMarkdown(use, renderCellBody);
  const schema = readSchemaParam(use.params) ?? deriveSchemaFromRecords(rows);
  const header = pickHeader(use.params, rows, schema);
  const body = pickBody(rows, schema, header.usedFromRows);
  const caption = paramOf(use.params, 'caption');
  return assemble(header.cells, body, schema, caption);
}

// ---------------------------------------------------------------------------
// Body-based form: row/cell child nodes. The outer node is the row, the inner
// the cell — `@row` and `@col` are interchangeable (as are `@tr`/`@td`/`@th`).
// A Markdown pipe table always needs a header row + delimiter, so
// `|header false|` emits an empty header row rather than dropping the delimiter.
// ---------------------------------------------------------------------------

const ROW_NAMES = new Set<string>(['row', 'col', 'tr']);
const CELL_NAMES = new Set<string>(['col', 'row', 'td', 'th']);

function renderBodyTableMarkdown(
  use: NodeUse, renderCellBody: CellBodyRenderer,
): string {
  const parts = tableParts(use);
  const rows = [...parts.head, ...parts.body, ...parts.foot]
    .map((r) => childUses(r.body).filter((u) => CELL_NAMES.has(u.name)));
  const cols = Math.max(0, ...rows.map((cs) => cs.length));
  if (rows.length === 0 || cols === 0) return '';
  const headed = parts.head.length > 0 || paramOf(use.params, 'header') !== 'false';
  const caption = parts.caption !== null ? renderCellBody(parts.caption).trim() : paramOf(use.params, 'caption');
  const lines: string[] = caption !== undefined ? [`**${caption}**`, ''] : [];
  lines.push(toPipeRow(padCells(headed ? cellTexts(rows[0]!, renderCellBody) : [], cols)));
  lines.push(toPipeRow(Array(cols).fill('---')));
  for (const cells of rows.slice(headed ? 1 : 0)) {
    lines.push(toPipeRow(padCells(cellTexts(cells, renderCellBody), cols)));
  }
  return lines.join('\n');
}

// Rows in order — `@thead`, then `@tbody` and rows written straight under
// `@table`, then `@tfoot` — and an `@caption` child (B18). A pipe table has
// one header row: a `@thead` row is it; further rows follow in the body.
interface Parts { caption: NodeUse | null; head: NodeUse[]; body: NodeUse[]; foot: NodeUse[]; }

function tableParts(use: NodeUse): Parts {
  const parts: Parts = { caption: null, head: [], body: [], foot: [] };
  const rowsOf = (s: NodeUse): NodeUse[] => childUses(s.body).filter((u) => ROW_NAMES.has(u.name));
  for (const child of childUses(use.body)) {
    if (child.name === 'caption') parts.caption = child;
    else if (child.name === 'thead') parts.head.push(...rowsOf(child));
    else if (child.name === 'tbody') parts.body.push(...rowsOf(child));
    else if (child.name === 'tfoot') parts.foot.push(...rowsOf(child));
    else if (ROW_NAMES.has(child.name)) parts.body.push(child);
  }
  return parts;
}

function cellTexts(cells: readonly NodeUse[], renderCellBody: CellBodyRenderer): string[] {
  // Escape pipes so rich cell content can't break the table grid.
  return cells.map((c) => renderCellBody(c).replace(/\|/g, '\\|'));
}

function childUses(body: readonly (Block | Inline)[] | null): NodeUse[] {
  if (body === null) return [];
  const out: NodeUse[] = [];
  for (const child of body) {
    const kind = (child as { kind: string }).kind;
    if (kind === 'nodeUse') out.push(child as NodeUse);
    else if (kind === 'paragraph') {
      const kids = (child as unknown as { children: (Block | Inline)[] }).children;
      for (const inner of kids) {
        if ((inner as { kind: string }).kind === 'nodeUse') out.push(inner as NodeUse);
      }
    }
  }
  return out;
}

function assemble(
  header: string[] | null,
  body: DataValue[],
  schema: SchemaInfo | null,
  caption: string | undefined,
): string {
  const lines: string[] = [];
  if (caption !== undefined) lines.push(`**${caption}**`, '');
  const cols = pickColumnCount(header, body, schema);
  if (header !== null) {
    lines.push(toPipeRow(padCells(header, cols)));
    lines.push(toPipeRow(Array(cols).fill('---')));
  }
  for (const row of body) lines.push(toPipeRow(rowToCells(row, schema, cols)));
  return lines.join('\n');
}

function pickColumnCount(
  header: string[] | null, body: DataValue[], schema: SchemaInfo | null,
): number {
  if (schema !== null) return schema.keys.length;
  if (header !== null) return header.length;
  for (const row of body) {
    if (row.kind === 'collection') return row.items.length;
  }
  return 0;
}

function rowToCells(
  row: DataValue, schema: SchemaInfo | null, cols: number,
): string[] {
  if (row.kind === 'collection') {
    return padCells(row.items.map(asStringValueCell), cols);
  }
  if (row.kind === 'record' && schema !== null) {
    return padCells(extractByKeys(row, schema.keys), cols);
  }
  return padCells([asStringValueCell(row)], cols);
}

function padCells(cells: string[], cols: number): string[] {
  if (cells.length >= cols) return cells.slice(0, cols);
  return [...cells, ...Array(cols - cells.length).fill('')];
}

function toPipeRow(cells: readonly string[]): string {
  return '| ' + cells.map(collapseCell).join(' | ') + ' |';
}

function collapseCell(text: string): string {
  return text.replace(/\s*\n+\s*/g, ' ').trim();
}

// ---------------------------------------------------------------------------
// Param + schema parsing (mirrors HTML renderer; kept local to avoid
// cross-package coupling).
// ---------------------------------------------------------------------------

interface SchemaInfo {
  keys: string[];
  labels: string[];
  isLabelled: boolean;
}

function findParam(params: readonly Param[], name: string): Param | undefined {
  for (const p of params) if (p.name === name) return p;
  return undefined;
}

function readRowsParam(params: readonly Param[]): CollectionNode | null {
  const p = findParam(params, 'rows');
  if (p === undefined) return null;
  // A `@ref` rows value is resolved to its collection by the expander.
  if (p.typedValue !== undefined && p.typedValue.kind === 'collection') {
    return p.typedValue;
  }
  const raw = p.value;
  if (!raw.trim().startsWith('[')) return null;
  const r = tryParseCollectionFromText(raw.trim(), baseLoc(raw));
  return r === null ? null : r.collection;
}

// Columns from the first record's keys when rows are records and no schema.
function deriveSchemaFromRecords(rows: CollectionNode): SchemaInfo | null {
  const first = rows.items[0];
  if (first === undefined || first.kind !== 'record') return null;
  const keys = first.fields.map((f) => f.key);
  if (keys.length === 0) return null;
  return { keys, labels: keys, isLabelled: false };
}

function readSchemaParam(params: readonly Param[]): SchemaInfo | null {
  const p = findParam(params, 'schema');
  if (p === undefined) return null;
  if (p.typedValue !== undefined && p.typedValue.kind === 'collection') {
    const keys = p.typedValue.items.map(asStringValueCell);
    return { keys, labels: keys, isLabelled: false };
  }
  // `schema: { name: Site, status: Status }` — data key → header label.
  if (p.typedValue !== undefined && p.typedValue.kind === 'record') {
    const fields = p.typedValue.fields;
    return { keys: fields.map((f) => f.key), labels: fields.map((f) => asStringValueCell(f.value)), isLabelled: true };
  }
  const trimmed = p.value.trim();
  if (trimmed.startsWith('{')) return parseLabelledSchema(trimmed);
  if (trimmed.startsWith('[')) return parsePositionalSchema(trimmed);
  return null;
}

function parsePositionalSchema(text: string): SchemaInfo | null {
  const r = tryParseCollectionFromText(text, baseLoc(text));
  if (r === null) return null;
  const keys = r.collection.items.map(asStringValueCell);
  return { keys, labels: keys, isLabelled: false };
}

function parseLabelledSchema(text: string): SchemaInfo | null {
  const inner = text.replace(/^\{|\}$/g, '').trim();
  const keys: string[] = [];
  const labels: string[] = [];
  for (const field of splitTopLevel(inner)) {
    const m = /^([^-]+?)\s+-\s+(.*)$/.exec(field.trim());
    if (m === null) { keys.push(field.trim()); labels.push(field.trim()); continue; }
    keys.push(m[1]!.trim()); labels.push(m[2]!.trim());
  }
  return { keys, labels, isLabelled: true };
}

function splitTopLevel(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let buf = '';
  for (const c of text) {
    if (c === '{' || c === '[') depth += 1;
    else if (c === '}' || c === ']') depth -= 1;
    if (c === ',' && depth === 0) { out.push(buf); buf = ''; continue; }
    buf += c;
  }
  if (buf.trim().length > 0) out.push(buf);
  return out;
}

interface HeaderPick {
  cells: string[] | null;
  usedFromRows: number;
}

function pickHeader(
  params: readonly Param[], rows: CollectionNode, schema: SchemaInfo | null,
): HeaderPick {
  const raw = paramOf(params, 'header');
  const override = pickOverride(raw, rows);
  if (override !== undefined) return override;
  if (schema !== null) return { cells: schema.labels, usedFromRows: 0 };
  return pickDefault(rows);
}

function pickOverride(
  raw: string | undefined, rows: CollectionNode,
): HeaderPick | undefined {
  if (raw === 'false') return { cells: null, usedFromRows: 0 };
  if (raw !== undefined && raw.startsWith('[')) {
    const r = tryParseCollectionFromText(raw, baseLoc(raw));
    if (r !== null) {
      return { cells: r.collection.items.map(asStringValueCell), usedFromRows: 0 };
    }
  }
  if (raw !== undefined && /^\d+$/.test(raw)) {
    const i = parseInt(raw, 10);
    const row = rows.items[i];
    if (row !== undefined && row.kind === 'collection') {
      return { cells: row.items.map(asStringValueCell), usedFromRows: i + 1 };
    }
  }
  return undefined;
}

function pickDefault(rows: CollectionNode): HeaderPick {
  if (rows.items.length === 0) return { cells: null, usedFromRows: 0 };
  const first = rows.items[0];
  if (first === undefined || first.kind !== 'collection') {
    return { cells: null, usedFromRows: 0 };
  }
  return { cells: first.items.map(asStringValueCell), usedFromRows: 1 };
}

function pickBody(
  rows: CollectionNode, schema: SchemaInfo | null, skip: number,
): DataValue[] {
  if (schema !== null) return rows.items;
  return rows.items.slice(skip);
}

function extractByKeys(rec: RecordNode, keys: readonly string[]): string[] {
  return keys.map((k) => {
    const f = rec.fields.find((x) => x.key === k);
    return f === undefined ? '' : asStringValueCell(f.value);
  });
}

function paramOf(params: readonly Param[], name: string): string | undefined {
  for (const p of params) if (p.name === name) return p.value;
  return undefined;
}

function asStringValueCell(v: DataValue): string {
  if (v.kind === 'stringValue') return v.value;
  if (v.kind === 'numberValue') return v.raw ?? String(v.value);
  if (v.kind === 'booleanValue') return String(v.value);
  return '';
}

function baseLoc(text: string) {
  return { file: '', line: 1, col: 1, offset: 0, length: text.length };
}
