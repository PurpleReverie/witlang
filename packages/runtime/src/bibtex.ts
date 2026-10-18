// `reference ./refs.bib` — a BibTeX file read as citation sources. Each
// entry becomes a `+#sources` record (academic-cite.ts), so a .bib from a
// reference manager works as is, and sits beside sources written in Wit.
// Values are kept as literal text: nothing in a .bib is read as Wit.
//
// Read: @type{key, field = {…} | "…" | 123 | macro, …}, nested braces,
// @string macros, `#` concatenation. Skipped: @comment, @preamble. LaTeX
// accents and braces are reduced to plain text.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import type { Document, Loc, NodeDef, Record as RecordNode } from '@witlang/parser';

interface Entry { type: string; key: string; fields: Map<string, string> }

export function bibtexDocument(source: string, file: string): Document {
  const loc: Loc = { file, line: 1, col: 1, offset: 0, length: source.length };
  const children = parseEntries(source).map((e) => sourceDef(e, loc));
  return { kind: 'document', children, loc };
}

// ---------------------------------------------------------------------------
// Entries → `+#sources` records.
// ---------------------------------------------------------------------------

const FIELD_NAMES: Record<string, string> = {
  author: 'author', editor: 'editor', title: 'title', year: 'year', publisher: 'publisher',
  address: 'place', journal: 'journal', volume: 'volume', number: 'issue', pages: 'pages',
  doi: 'doi', url: 'url', booktitle: 'booktitle', school: 'school', institution: 'institution',
  shorttitle: 'short',
};

// BibTeX entry types the citation styles format differently.
const TYPES: Record<string, Record<string, string>> = {
  incollection: { type: 'chapter' }, inbook: { type: 'chapter' }, inproceedings: { type: 'chapter' },
  phdthesis: { type: 'thesis', degree: 'PhD' }, mastersthesis: { type: 'thesis', degree: "Master's" },
  techreport: { type: 'report' }, online: { type: 'web' },
};

function sourceDef(entry: Entry, loc: Loc): NodeDef {
  const fields = [{ key: 'id', value: str(entry.key, loc) }];
  for (const [key, value] of Object.entries(TYPES[entry.type] ?? {})) fields.push({ key, value: str(value, loc) });
  for (const [bib, value] of entry.fields) {
    const key = bib === 'number' && entry.type === 'techreport' ? 'number' : FIELD_NAMES[bib];
    if (key !== undefined) fields.push({ key, value: str(cleanValue(key, value), loc) });
  }
  if (!entry.fields.has('author') && entry.fields.has('editor')) {
    fields.push({ key: 'author', value: str(cleanValue('author', entry.fields.get('editor')!), loc) });
  }
  const record: RecordNode = { kind: 'record', fields, loc };
  return { kind: 'nodeDef', name: 'sources', captures: [], shape: 'single-line', body: [record], additive: true, loc };
}

function str(value: string, loc: Loc): { kind: 'stringValue'; value: string; literal: true; loc: Loc } {
  return { kind: 'stringValue', value, literal: true, loc };
}

function cleanValue(key: string, raw: string): string {
  const plain = latexToText(raw).replace(/\s+/g, ' ').trim();
  if (key === 'author' || key === 'editor') return authors(plain);
  if (key === 'pages') return plain.replace(/\s*-{1,2}\s*/g, '–');
  return plain;
}

// `Ann Smith and Weil, Simone` → `Smith, Ann; Weil, Simone`.
function authors(names: string): string {
  return names.split(/\s+and\s+/i).map((n) => {
    if (n.includes(',')) return n;
    const words = n.split(' ');
    return words.length === 1 ? n : `${words[words.length - 1]}, ${words.slice(0, -1).join(' ')}`;
  }).join('; ');
}

const ACCENTS: Record<string, string> = { '"': '̈', "'": '́', '`': '̀', '^': '̂', '~': '̃', c: '̧' };

function latexToText(value: string): string {
  return value
    .replace(/\\([`'"^~c])\s*\{?\\?([A-Za-z])\}?/g, (_m, mark: string, letter: string) => (letter + ACCENTS[mark]).normalize('NFC'))
    .replace(/\\&/g, '&').replace(/--/g, '–')
    .replace(/\\[A-Za-z]+\s*/g, '')
    .replace(/[{}]/g, '');
}

// ---------------------------------------------------------------------------
// Parsing.
// ---------------------------------------------------------------------------

interface Cursor { src: string; at: number; macros: Map<string, string> }

function parseEntries(src: string): Entry[] {
  const cur: Cursor = { src, at: 0, macros: new Map() };
  const out: Entry[] = [];
  for (;;) {
    const at = src.indexOf('@', cur.at);
    if (at === -1) return out;
    cur.at = at + 1;
    const type = readWord(cur).toLowerCase();
    skipSpace(cur);
    const open = src.charAt(cur.at);
    if (open !== '{' && open !== '(') continue;
    cur.at += 1;
    const entry = readEntry(cur, type, open === '{' ? '}' : ')');
    if (entry !== null) out.push(entry);
  }
}

function readEntry(cur: Cursor, type: string, close: string): Entry | null {
  if (type === 'comment' || type === 'preamble') { skipBalanced(cur, close); return null; }
  if (type === 'string') { readFields(cur, close).forEach((v, k) => cur.macros.set(k, v)); return null; }
  skipSpace(cur);
  const key = readUntil(cur, /[,\s]/);
  return { type, key, fields: readFields(cur, close) };
}

function readFields(cur: Cursor, close: string): Map<string, string> {
  const fields = new Map<string, string>();
  for (;;) {
    skipSpace(cur);
    const c = cur.src.charAt(cur.at);
    if (c === ',') { cur.at += 1; continue; }
    if (c === close || c === '') { cur.at += 1; return fields; }
    const name = readWord(cur).toLowerCase();
    skipSpace(cur);
    if (cur.src.charAt(cur.at) !== '=') { skipBalanced(cur, close); return fields; }
    cur.at += 1;
    fields.set(name, readValue(cur));
  }
}

// `{…}`, `"…"`, a number or a macro name, joined by `#`.
function readValue(cur: Cursor): string {
  let out = '';
  for (;;) {
    skipSpace(cur);
    out += readPart(cur);
    skipSpace(cur);
    if (cur.src.charAt(cur.at) !== '#') return out;
    cur.at += 1;
  }
}

function readPart(cur: Cursor): string {
  const c = cur.src.charAt(cur.at);
  if (c === '{') return readBraced(cur);
  if (c === '"') return readQuoted(cur);
  const word = readUntil(cur, /[,}\)#\s]/);
  return cur.macros.get(word.toLowerCase()) ?? word;
}

function readBraced(cur: Cursor): string {
  let depth = 0;
  const start = cur.at;
  for (; cur.at < cur.src.length; cur.at += 1) {
    const c = cur.src.charAt(cur.at);
    if (c === '{') depth += 1;
    if (c === '}' && --depth === 0) break;
  }
  cur.at += 1;
  return cur.src.slice(start + 1, cur.at - 1);
}

function readQuoted(cur: Cursor): string {
  let depth = 0;
  const start = (cur.at += 1);
  for (; cur.at < cur.src.length; cur.at += 1) {
    const c = cur.src.charAt(cur.at);
    if (c === '{') depth += 1;
    if (c === '}') depth -= 1;
    if (c === '"' && depth === 0) break;
  }
  cur.at += 1;
  return cur.src.slice(start, cur.at - 1);
}

function skipBalanced(cur: Cursor, close: string): void {
  let depth = 1;
  const open = close === '}' ? '{' : '(';
  for (; cur.at < cur.src.length && depth > 0; cur.at += 1) {
    const c = cur.src.charAt(cur.at);
    if (c === open) depth += 1;
    if (c === close) depth -= 1;
  }
}

function readWord(cur: Cursor): string {
  return readUntil(cur, /[^A-Za-z0-9_\-:.]/);
}

function readUntil(cur: Cursor, stop: RegExp): string {
  const start = cur.at;
  while (cur.at < cur.src.length && !stop.test(cur.src.charAt(cur.at))) cur.at += 1;
  return cur.src.slice(start, cur.at);
}

function skipSpace(cur: Cursor): void {
  while (/\s/.test(cur.src.charAt(cur.at))) cur.at += 1;
}
