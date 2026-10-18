// `wit migrate`: params written in a use's body — a form-fill body
// (`@x` + `k: v` lines) and colon-scatter (`@x k:v body x@`) — move into
// `(k: v)` parens.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import type { NodeOpen, ParenArgs, Token } from '@witlang/parser';

import { warn, type MigrateCtx } from './migrate.js';
import { lineIndent, param, unquote } from './migrate-text.js';
import { lastWins, namePositional, paramName, type Param, type UseTarget } from './migrate-uses.js';

const end = (t: Token): number => t.loc.offset + t.loc.length;

export function migrateBody(
  ctx: MigrateCtx, i: number, k: number, nameEnd: number, target: UseTarget,
  parens: ParenArgs | null,
): void {
  const close = closeIndex(ctx, i);
  if (close === -1) return;
  const body = ctx.src.slice(nameEnd, ctx.tokens[close]!.loc.offset);
  if (parens === null && target.user && isFormFill(body, target)) {
    if (/\S\n[ \t]*\n[ \t]*\S/.test(body.trim())) {
      warn(ctx, nameEnd, 'a value spanning paragraphs cannot be a parameter — its paragraphs were joined; move it into the body');
    }
    writeFormFill(ctx, i, nameEnd, end(ctx.tokens[close]!), body, target);
    return;
  }
  migrateScatter(ctx, k, close, parens === null ? nameEnd : end(parens) - 1, target, parens !== null);
}

// The `name@` that closes the open at `i` (the stray pass recorded where).
export function closeIndex(ctx: MigrateCtx, i: number): number {
  const at = (ctx.tokens[i] as NodeOpen).closeEnd;
  if (at === undefined) return -1;
  return ctx.tokens.findIndex((t, j) => j > i && t.kind === 'nodeClose' && end(t) === at);
}

// ---------------------------------------------------------------------------
// Form-fill: every line `key: value` (a declared key) or an indented
// continuation of the one before.
// ---------------------------------------------------------------------------

const FIELD = /^[ \t]*([a-z][\w-]*):(?:[ \t]|$)/;

const COMMENT = /^[ \t]*~(?:\s|$)/;
const indentOf = (l: string): number => /^[ \t]*/.exec(l)![0].length;

// `~` comment lines are allowed between fields; a line indented past the
// fields continues the value above it, whatever it looks like.
function isFormFill(body: string, target: UseTarget): boolean {
  if (!/^[ \t]*\n/.test(body)) return false;
  const lines = body.split('\n').slice(1).filter((l) => l.trim() !== '' && !COMMENT.test(l));
  if (lines.length === 0 || FIELD.exec(lines[0]!) === null) return false;
  const indent = indentOf(lines[0]!);
  return lines.every((l) => {
    if (indentOf(l) > indent) return true;
    const m = FIELD.exec(l);
    return m !== null && target.names.includes(paramName(m[1]!, target));
  });
}

function writeFormFill(
  ctx: MigrateCtx, i: number, nameEnd: number, upTo: number, body: string, target: UseTarget,
): void {
  const indent = lineIndent(ctx.src, ctx.tokens[i]!.loc.offset);
  const lines = body.split('\n').slice(1).filter((l) => l.trim() !== '');
  const base = /^[ \t]*/.exec(lines[0]!)![0].length;
  const inner = lines.map((l) => {
    const dedented = l.slice(Math.min(base, /^[ \t]*/.exec(l)![0].length));
    return `${indent}  ${fieldLine(dedented, target)}`;
  });
  ctx.edits.push({ start: nameEnd, end: upTo, text: `(\n${inner.join('\n')}\n${indent})` });
}

// `key: "a, b"` — 0.2 stripped the quotes; a renamed `body` key follows
// its definition.
function fieldLine(line: string, target: UseTarget): string {
  const m = /^([a-z][\w-]*):[ \t]*(.*)$/.exec(line);
  if (m === null) return line;
  return param(paramName(m[1]!, target), unquote(m[2]!)).trimEnd();
}

// ---------------------------------------------------------------------------
// Colon-scatter: `key:value` words in the body's own text (not in nested
// uses), read exactly as 0.2 did — a standalone lowercase key, a plain
// word or quoted value, ending cleanly (so `doi:10.1/abc` stays prose).
// ---------------------------------------------------------------------------

const SCATTER = new RegExp(
  '(^|[\\s(\\[{"\'\u201C\u2018])([a-z][A-Za-z0-9_-]*):' +
  '(?:"((?:[^"\\\\]|\\\\.)*)"|((?:[A-Za-z0-9_-]|\\\\.)+))' +
  '(?=$|\\s|[,;!?)\\]}]|\\.(?:\\s|$))',
  'g',
);

// Lifted params go into new parens at `at`, or (`into`) before the `)` of
// existing ones — 0.2 merged them.
function migrateScatter(
  ctx: MigrateCtx, k: number, close: number, at: number, target: UseTarget, into: boolean,
): void {
  const params: Param[] = [];
  let depth = 0;
  for (let j = k; j < close; j += 1) {
    const t = ctx.tokens[j]!;
    if (t.kind === 'nodeOpen' && t.paired === true) depth += 1;
    else if (t.kind === 'nodeClose') depth -= 1;
    else if (t.kind === 'textRun' && depth === 0) {
      scatterIn(ctx, t, params);
      j = shapedValue(ctx, j, close, params);
    }
  }
  if (params.length === 0) return;
  const named = lastWins(namePositional(params, target)).map((p) => param(p.name, p.value));
  ctx.edits.push({ start: at, end: at, text: into ? `, ${named.join(', ')}` : `(${named.join(', ')})` });
}

// `key:` ending a text run, then emphasis or a node use (`key:*bold*`,
// `key:@a body a@`, `key:@x(…)`): that construct is the value, moved into
// the params as written. Returns the last token index it covers.
const TRAILING_KEY = /(^|[\s(\[{"'\u201C\u2018])([a-z][A-Za-z0-9_-]*):$/;

function shapedValue(ctx: MigrateCtx, j: number, close: number, params: Param[]): number {
  const t = ctx.tokens[j]!;
  const m = TRAILING_KEY.exec(ctx.src.slice(t.loc.offset, end(t)));
  const last = m === null ? -1 : valueEnd(ctx, j + 1, close);
  if (m === null || last === -1) return j;
  const start = end(t) - m[2]!.length - 1;
  const stop = end(ctx.tokens[last]!);
  params.push({ name: m[2]!, value: ctx.src.slice(ctx.tokens[j + 1]!.loc.offset, stop) });
  ctx.edits.push({ start, end: stop + (ctx.src.charAt(stop) === ' ' ? 1 : 0), text: '' });
  for (let x = j + 1; x <= last; x += 1) ctx.consumed.add(x);
  return last;
}

// The last token of the emphasis or node use starting at `k`, or -1.
function valueEnd(ctx: MigrateCtx, k: number, close: number): number {
  const t = ctx.tokens[k];
  if (t?.kind === 'emphasisOpen') {
    const at = ctx.tokens.findIndex((x, n) => n > k && n < close && x.kind === 'emphasisClose');
    return at;
  }
  if (t?.kind !== 'nodeOpen') return -1;
  if (t.paired === true) return ctx.tokens.findIndex((x, n) => n > k && x.kind === 'nodeClose' && end(x) === t.closeEnd);
  let n = k + 1;
  while (ctx.tokens[n]?.kind === 'dot' || ctx.tokens[n]?.kind === 'accessSegment') n += 1;
  return ctx.tokens[n]?.kind === 'parenArgs' ? n : n - 1;
}

function scatterIn(ctx: MigrateCtx, t: Token, params: Param[]): void {
  const text = ctx.src.slice(t.loc.offset, end(t));
  for (const m of text.matchAll(SCATTER)) {
    const start = t.loc.offset + m.index! + m[1]!.length;
    const stop = t.loc.offset + m.index! + m[0].length;
    const trailing = ctx.src.charAt(stop) === ' ' ? 1 : 0;
    const value = m[3] !== undefined ? m[3].replace(/\\(["\\])/g, '$1') : m[4]!.replace(/\\(.)/g, '$1');
    params.push({ name: m[2]!, value });
    ctx.edits.push({ start, end: stop + trailing, text: '' });
  }
}
