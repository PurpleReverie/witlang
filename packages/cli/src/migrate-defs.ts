// `wit migrate`: definitions — capture lists become headers, `key - value`
// record fields become `key: value` — and the definition prescan.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import type { Token } from '@witlang/parser';

import { warn, type MigrateCtx } from './migrate.js';
import { applyEdits, splitPieces, type Edit } from './migrate-text.js';

export interface DefInfo { captures: string[]; header: boolean; }
export type DefTable = ReadonlyMap<string, DefInfo>;

const end = (t: Token): number => t.loc.offset + t.loc.length;

export function migrateDef(ctx: MigrateCtx, i: number): void {
  migrateCaptureList(ctx, i);
  migrateRecordDashes(ctx, i);
}

// `#x ||a, b||` → `#x(a, b)`; `#x: ||a|| …` → `#x(a): …`.
function migrateCaptureList(ctx: MigrateCtx, i: number): void {
  const list = captureListAt(ctx.tokens, i);
  if (list === null) return;
  const open = ctx.tokens[i]!;
  const between = ctx.src.slice(end(open), ctx.tokens[list.open]!.loc.offset);
  const names = headerNames(captureText(ctx, list));
  if (names.includes('body_text')) renameBodyCaptures(ctx, i);
  ctx.edits.push({
    start: end(open), end: end(ctx.tokens[list.close]!),
    text: `(${names.join(', ')})${between.includes(':') ? ':' : ''}`,
  });
}

interface ListAt { open: number; close: number; }

function captureListAt(tokens: Token[], i: number): ListAt | null {
  let j = i + 1;
  const gap = tokens[j];
  if (gap?.kind === 'textRun' && /^[ \t]*:?[ \t]*$/.test(gap.value)) j += 1;
  if (tokens[j]?.kind !== 'captureOpen') return null;
  let k = j + 1;
  while (k < tokens.length && tokens[k]!.kind !== 'captureClose') k += 1;
  return k < tokens.length ? { open: j, close: k } : null;
}

function captureText(ctx: MigrateCtx, list: ListAt): string {
  return ctx.src.slice(end(ctx.tokens[list.open]!), ctx.tokens[list.close]!.loc.offset);
}

// ---------------------------------------------------------------------------
// The 0.2 body slot `...`: only inside a definition that has no ::body::.
// The parser now reads `...` as prose, so the raw lexer's markers are
// matched against the definitions' spans.
// ---------------------------------------------------------------------------

export function migrateBodySlots(ctx: MigrateCtx, raw: readonly Token[]): void {
  const spans = defSpans(ctx).filter((d) => !ctx.src.slice(d.start, d.end).includes('::body::'));
  for (const t of raw) {
    if (t.kind !== 'bodySlotMarker') continue;
    if (!spans.some((d) => t.loc.offset >= d.start && t.loc.offset < d.end)) continue;
    ctx.edits.push({ start: t.loc.offset, end: t.loc.offset + t.loc.length, text: '::body::' });
  }
}

function defSpans(ctx: MigrateCtx): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  ctx.tokens.forEach((t, i) => {
    if (t.kind !== 'hashOpen') return;
    let k = i + 1;
    while (k < ctx.tokens.length && !closesDef(ctx.tokens[k]!, t.name)) k += 1;
    out.push({ start: end(t), end: ctx.tokens[Math.min(k, ctx.tokens.length - 1)]!.loc.offset });
  });
  return out;
}

// ---------------------------------------------------------------------------
// `{ key - value }` record fields.
// ---------------------------------------------------------------------------

function migrateRecordDashes(ctx: MigrateCtx, i: number): void {
  const span = dataSpan(ctx, i);
  if (span === null) return;
  const text = ctx.src.slice(span.start, span.end);
  fixRecords(text, span.start, ctx.edits);
  flagReservedFields(ctx, text, span.start);
}

// 0.3 reserves `index`, `count` and `last` for loop positions
// (`@a.last`); a record using one needs a new name, which only the author
// can choose.
function flagReservedFields(ctx: MigrateCtx, text: string, base: number): void {
  for (const m of text.matchAll(/(^|[{,\n])[ \t]*(index|count|last)[ \t]*(?::|[ \t]-[ \t])/g)) {
    const at = base + m.index! + m[1]!.length;
    warn(ctx, at, `field "${m[2]}" is reserved for loop positions in 0.3 — rename it (e.g. "${m[2] === 'last' ? 'surname' : m[2] + '_no'}")`);
  }
}

// The value of a data definition — `#x: { … } !!`, `#x: [ … ] !!` or a
// block definition whose body is one record or collection.
function dataSpan(ctx: MigrateCtx, i: number): { start: number; end: number } | null {
  const name = (ctx.tokens[i] as { name: string }).name;
  let k = i + 1;
  while (k < ctx.tokens.length && !closesDef(ctx.tokens[k]!, name)) k += 1;
  if (k >= ctx.tokens.length) return null;
  const start = end(ctx.tokens[i]!);
  const text = ctx.src.slice(start, ctx.tokens[k]!.loc.offset);
  return /^[ \t]*:?\s*[{[]/.test(text) ? { start, end: start + text.length } : null;
}

function closesDef(t: Token, name: string): boolean {
  return t.kind === 'bangBang' || t.kind === 'hashOpen' || t.kind === 'eof' ||
    (t.kind === 'hashClose' && t.name === name);
}

// `{ k - v }` → `{ k: v }` in a value (a record passed as a param).
export function fixRecordText(text: string): string {
  return applyEdits(text, recordEdits(text, 0));
}

// The same, as edits on a span of the source starting at `base`.
export function recordEdits(text: string, base: number): Edit[] {
  const edits: Edit[] = [];
  fixRecords(text, base, edits);
  return edits;
}

// Inside every `{ … }` (nested in collections too), a field written
// `key - value` gets `key: value`.
function fixRecords(text: string, base: number, edits: Edit[]): void {
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charAt(i);
    if (c !== '{' && c !== '[') continue;
    const close = matching(text, i);
    if (close === -1) return;
    const inner = text.slice(i + 1, close);
    for (const p of splitPieces(inner)) fixField(p.text, base + i + 1 + p.start, c === '{', edits);
    i = close;
  }
}

function fixField(field: string, at: number, inRecord: boolean, edits: Edit[]): void {
  if (/^[{[]/.test(field)) { fixRecords(field, at, edits); return; }
  if (!inRecord) return;
  const m = /^([^:{}[\]"\n]+?)[ \t]+-[ \t]+/.exec(field);
  if (m !== null) edits.push({ start: at, end: at + m[0].length, text: `${m[1]}: ` });
  const nested = field.search(/[{[]/);
  if (nested > 0) fixRecords(field.slice(nested), at + nested, edits);
}

function matching(text: string, open: number): number {
  let depth = 0;
  for (let i = open; i < text.length; i += 1) {
    const c = text.charAt(i);
    if (c === '{' || c === '[') depth += 1;
    if (c === '}' || c === ']') depth -= 1;
    if (depth === 0) return i;
  }
  return -1;
}

// ---------------------------------------------------------------------------
// Prescan.
// ---------------------------------------------------------------------------

export function scanDefsInTokens(tokens: Token[], src: string, table: Map<string, DefInfo>): void {
  tokens.forEach((t, i) => {
    if (t.kind !== 'hashOpen' || table.has(t.name)) return;
    table.set(t.name, defInfo(tokens, i, src));
  });
}

function defInfo(tokens: Token[], i: number, src: string): DefInfo {
  const next = tokens[i + 1];
  if (next?.kind === 'parenArgs') {
    return { captures: next.raw.split(',').map((s) => s.trim().replace(/^literal\s+/, '')), header: true };
  }
  const list = captureListAt(tokens, i);
  if (list !== null) {
    const text = src.slice(end(tokens[list.open]!), tokens[list.close]!.loc.offset);
    return { captures: headerNames(text), header: true };
  }
  return { captures: inferredCaptures(tokens, i), header: false };
}

// Header names; a 0.2 capture called `body` (reserved in 0.3) becomes
// `body_text`.
function headerNames(raw: string): string[] {
  return raw.split(',').map((s) => s.trim().replace(/^literal\s+/, '')).filter(Boolean)
    .map((n) => (n === 'body' ? 'body_text' : n));
}

function renameBodyCaptures(ctx: MigrateCtx, i: number): void {
  const name = (ctx.tokens[i] as { name: string }).name;
  for (let k = i + 1; k < ctx.tokens.length && !closesDef(ctx.tokens[k]!, name); k += 1) {
    const t = ctx.tokens[k]!;
    if (t.kind === 'interpolationName' && t.name === 'body') {
      ctx.edits.push({ start: t.loc.offset, end: t.loc.offset + t.loc.length, text: 'body_text' });
    }
  }
}

function inferredCaptures(tokens: Token[], i: number): string[] {
  const name = (tokens[i] as { name: string }).name;
  const out: string[] = [];
  for (let k = i + 1; k < tokens.length && !closesDef(tokens[k]!, name); k += 1) {
    const t = tokens[k]!;
    if (t.kind === 'interpolationName' && t.name !== 'body' && !out.includes(t.name)) out.push(t.name);
  }
  return out;
}
