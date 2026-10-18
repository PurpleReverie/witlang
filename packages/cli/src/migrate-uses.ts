// `wit migrate`: params on a use — pipe runs, `{ … }` calls and
// space-separated parens become 0.3 `(k: v)` parens. Body forms (form-fill,
// colon-scatter) are in migrate-bodies.ts.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import { CORE_PARAMS, CORE_VOCAB_NAMES, type NodeOpen, type ParenArgs, type Token } from '@witlang/parser';

import { warn, type MigrateCtx } from './migrate.js';
import { closeIndex, migrateBody } from './migrate-bodies.js';
import { fixRecordText, recordEdits } from './migrate-defs.js';
import { param, splitPieces, unquote } from './migrate-text.js';

const end = (t: Token): number => t.loc.offset + t.loc.length;
const KEY_RE = /^([A-Za-z_][\w-]*):(?:\s|$)/;


export interface UseTarget {
  names: readonly string[]; // declared parameter names
  captures: readonly string[]; // binding order for positional values, when no header
  header: boolean;
  user: boolean; // a definition (not core vocabulary)
  anyName?: boolean; // every identifier is a parameter name (`@node`)
}

export interface Param { name: string | null; value: string; }

export function migrateUse(ctx: MigrateCtx, i: number): number {
  const open = ctx.tokens[i] as NodeOpen;
  let k = i + 1;
  while (ctx.tokens[k]?.kind === 'dot' || ctx.tokens[k]?.kind === 'accessSegment') k += 1;
  const nameEnd = end(ctx.tokens[k - 1]!);
  const target = targetOf(ctx, open.name);
  const parens = ctx.tokens[k]?.kind === 'parenArgs' ? ctx.tokens[k] as ParenArgs : null;
  if (parens !== null) k += 1;
  const run = pipeRun(ctx, k, target);
  const mid = open.paired === true ? midBodyPipes(ctx, i, run?.next ?? k) : [];
  if (mid.length > 0) {
    const before = [...(parens === null ? [] : parensParams(parens, target)), ...(run?.params ?? [])];
    const upTo = run?.end ?? (parens === null ? nameEnd : end(parens));
    const merged = lastWins(namePositional([...before, ...mid], target));
    ctx.edits.push({ start: nameEnd, end: upTo, text: `(${merged.map((p) => param(p.name, p.value)).join(', ')})` });
    warn(ctx, open.loc.offset, 'mid-body pipes moved into the params — 0.2 applied the last value to the whole use');
    return run?.next ?? k;
  }
  if (parens !== null) {
    fixSpaceSeparated(ctx, parens, target);
    ctx.edits.push(...recordEdits(parens.raw, parens.rawOffset));
  }
  if (run !== null) {
    writeParams(ctx, nameEnd, parens, run.end, run.params);
    return run.next;
  }
  if (ctx.tokens[k]?.kind === 'recordArg') return migrateRecordArg(ctx, k, nameEnd);
  if (open.paired === true) migrateBody(ctx, i, k, nameEnd, target, parens);
  return k;
}

function targetOf(ctx: MigrateCtx, name: string): UseTarget {
  const def = ctx.defs.get(name);
  if (def !== undefined) {
    return { names: def.captures, captures: def.captures, header: def.header, user: true };
  }
  if (CORE_VOCAB_NAMES.includes(name)) {
    return { names: CORE_PARAMS, captures: [], header: true, user: false };
  }
  // `@node` passes any attribute through, and a node with no definition in
  // reach has nothing to check against: 0.2 named every `name value`.
  return { names: [], anyName: true, captures: [], header: true, user: false };
}

// `(k: v)` text for a use: into existing parens, or new parens glued to
// the name, replacing everything up to `upTo`.
function writeParams(
  ctx: MigrateCtx, nameEnd: number, parens: ParenArgs | null, upTo: number, params: Param[],
): void {
  const text = params.map((p) => param(p.name, p.value)).join(', ');
  if (parens === null) {
    ctx.edits.push({ start: nameEnd, end: upTo, text: `(${text})` });
    return;
  }
  const close = end(parens) - 1;
  ctx.edits.push({ start: close, end: upTo, text: `${parens.raw.trim() === '' ? '' : ', '}${text})` });
}

// 0.2 slots inside parens: `full width!` → `full_width: true`,
// `background colour - slate` → `background_colour: slate`, and
// `href url` → `href: url` — the last only for a name the node declares, so
// a positional value with spaces (`@cite(Simone Weil, 1952)`) stays.
function fixSpaceSeparated(ctx: MigrateCtx, parens: ParenArgs, target: UseTarget): void {
  for (const piece of splitPieces(parens.raw)) {
    const at = parens.rawOffset + piece.start;
    const text = KEY_RE.test(piece.text) ? null : slotText(piece.text, target);
    if (text !== null) ctx.edits.push({ start: at, end: at + piece.text.length, text });
  }
}

function slotText(piece: string, target: UseTarget): string | null {
  const flag = /^([A-Za-z_][\w -]*?)\s*!$/.exec(piece);
  if (flag !== null) return param(flag[1]!, 'true');
  const dash = /^([A-Za-z_][\w ]*?)[ \t]+-[ \t]+([\s\S]+)$/.exec(piece);
  if (dash !== null) return param(dash[1]!, dash[2]!);
  const m = /^([A-Za-z_][\w-]*)[ \t]+(\S[\s\S]*)$/.exec(piece);
  if (m === null || !(target.anyName === true || target.names.includes(m[1]!))) return null;
  return `${m[1]}: ${m[2]}`;
}

// ---------------------------------------------------------------------------
// Pipe runs `|k v| |k - v| |flag!| |v|`.
// ---------------------------------------------------------------------------

interface Run { params: Param[]; end: number; next: number; }

function pipeRun(ctx: MigrateCtx, k: number, target: UseTarget): Run | null {
  const params: Param[] = [];
  let last = -1;
  for (let j = skipBlank(ctx, k); ; j = skipBlank(ctx, last + 1)) {
    const t = ctx.tokens[j];
    if (t?.kind === 'captureOpen' && ctx.tokens[j + 1]?.kind === 'captureClose') {
      last = j + 1; // `||` — an empty pipe pair
      continue;
    }
    if (t?.kind !== 'pipeOpen') break;
    const close = findKind(ctx.tokens, j + 1, 'pipeClose');
    if (close === -1) break;
    for (let c = j; c <= close; c += 1) ctx.consumed.add(c);
    const p = slotParam(ctx, j, close);
    if (p !== null) params.push(p);
    last = close;
  }
  if (last === -1) return null;
  const fixed = params.map((p) => ({ ...p, value: /^[{[]/.test(p.value) ? fixRecordText(p.value) : p.value }));
  return { params: namePositional(fixed, target), end: end(ctx.tokens[last]!), next: last + 1 };
}

function skipBlank(ctx: MigrateCtx, k: number): number {
  let j = k;
  while (ctx.tokens[j]?.kind === 'textRun' && /^\s+$/.test((ctx.tokens[j] as { value: string }).value)) j += 1;
  return j;
}

function findKind(tokens: Token[], from: number, kind: Token['kind']): number {
  for (let k = from; k < tokens.length; k += 1) {
    if (tokens[k]!.kind === kind) return k;
    if (tokens[k]!.kind === 'paragraphBreak') return -1;
  }
  return -1;
}

// One pipe slot read as 0.2 did: `k - v`, `flag!`, `k v`, or a lone value.
function slotParam(ctx: MigrateCtx, open: number, close: number): Param | null {
  const from = end(ctx.tokens[open]!);
  const to = ctx.tokens[close]!.loc.offset;
  const slice = (a: number, b: number): string => ctx.src.slice(a, b).replace(/\\\|/g, '|').trim();
  const hyphen = ctx.tokens.slice(open + 1, close).find((t) => t.kind === 'hyphenSeparator');
  if (hyphen !== undefined) {
    return { name: slice(from, hyphen.loc.offset), value: unquote(slice(end(hyphen), to)) };
  }
  const text = slice(from, to);
  if (text === '') return null;
  if (ctx.tokens[close - 1]?.kind === 'bang') return { name: text.replace(/!$/, '').trim(), value: 'true' };
  const m = /^(\S+)\s+([\s\S]*)$/.exec(text);
  return m === null ? { name: null, value: unquote(text) } : { name: m[1]!, value: unquote(m[2]!.trim()) };
}

// `body` is reserved in 0.3; a 0.2 capture of that name is `body_text`.
export function paramName(name: string, target: UseTarget): string {
  return name === 'body' && target.captures.includes('body_text') ? 'body_text' : name;
}

// ---------------------------------------------------------------------------
// Mid-body pipes: a `|k v|` line inside the body. 0.2 let the last value
// of each key win for the whole use, so they fold into the params.
// ---------------------------------------------------------------------------

function midBodyPipes(ctx: MigrateCtx, i: number, from: number): Param[] {
  const close = closeIndex(ctx, i);
  const out: Param[] = [];
  let depth = 0;
  for (let j = from; j < close; j += 1) {
    const t = ctx.tokens[j]!;
    if (t.kind === 'nodeOpen' && t.paired === true) depth += 1;
    else if (t.kind === 'nodeClose') depth -= 1;
    else if (t.kind === 'pipeOpen' && depth === 0 && !ctx.consumed.has(j) && startsLine(ctx, t.loc.offset)) {
      const c = findKind(ctx.tokens, j + 1, 'pipeClose');
      if (c === -1) continue;
      for (let x = j; x <= c; x += 1) ctx.consumed.add(x);
      const p = slotParam(ctx, j, c);
      if (p !== null) out.push(p);
      deleteSpan(ctx, t.loc.offset, end(ctx.tokens[c]!));
      j = c;
    }
  }
  return out;
}

function startsLine(ctx: MigrateCtx, offset: number): boolean {
  return ctx.src.slice(ctx.src.lastIndexOf('\n', offset - 1) + 1, offset).trim() === '';
}

// Remove a pipe — and its whole line when nothing else is on it.
function deleteSpan(ctx: MigrateCtx, start: number, stop: number): void {
  const lineStart = ctx.src.lastIndexOf('\n', start - 1) + 1;
  const nl = ctx.src.indexOf('\n', stop);
  const lineEnd = nl === -1 ? ctx.src.length : nl;
  const alone = ctx.src.slice(lineStart, start).trim() === '' && ctx.src.slice(stop, lineEnd).trim() === '';
  if (alone) ctx.edits.push({ start: lineStart, end: Math.min(lineEnd + 1, ctx.src.length), text: '' });
  else ctx.edits.push({ start, end: stop, text: '' });
}

function parensParams(parens: ParenArgs, target: UseTarget): Param[] {
  return splitPieces(parens.raw).map((piece) => {
    const key = KEY_RE.exec(piece.text);
    if (key !== null) return { name: key[1]!, value: piece.text.slice(key[0].length).trim() };
    const m = /^([A-Za-z_][\w-]*)[ \t]+(\S[\s\S]*)$/.exec(piece.text);
    if (m !== null && target.names.includes(m[1]!)) return { name: m[1]!, value: m[2]! };
    return { name: null, value: piece.text };
  });
}

export function lastWins(params: Param[]): Param[] {
  const out: Param[] = [];
  for (const p of params) {
    const at = p.name === null ? -1 : out.findIndex((q) => q.name === p.name);
    if (at >= 0) out[at] = p; else out.push(p);
  }
  return out;
}

// 0.2 bound positional values to a headerless definition's captures in
// order; 0.3 needs names for that.
export function namePositional(params: Param[], target: UseTarget): Param[] {
  let pos = 0;
  return params.map((p) => {
    if (p.name !== null) return { ...p, name: paramName(p.name, target) };
    return target.header ? p : { ...p, name: target.captures[pos++] ?? null };
  });
}

// ---------------------------------------------------------------------------
// `@x { k: v, n - 2 }` calls.
// ---------------------------------------------------------------------------

function migrateRecordArg(ctx: MigrateCtx, k: number, nameEnd: number): number {
  const tok = ctx.tokens[k]!;
  const text = ctx.src.slice(tok.loc.offset, end(tok));
  const inner = text.slice(text.indexOf('{') + 1, text.lastIndexOf('}'));
  let out = '';
  let at = 0;
  for (const piece of splitPieces(inner)) {
    out += inner.slice(at, piece.start) + recordField(piece.text);
    at = piece.end;
  }
  out += inner.slice(at);
  const body = inner.includes('\n') ? out.replace(/[ \t]+$/, '') : out.trim();
  ctx.edits.push({ start: nameEnd, end: end(tok), text: `(${body})` });
  return k + 1;
}

function recordField(field: string): string {
  const dash = /^([^:{}[\]"\n]+?)[ \t]+-[ \t]+([\s\S]*)$/.exec(field);
  if (dash !== null) return param(dash[1]!.trim(), unquote(dash[2]!.trim()));
  const colon = /^([^:{}[\]"\n]+?):[ \t]*([\s\S]*)$/.exec(field);
  if (colon !== null) return param(colon[1]!.trim(), unquote(colon[2]!.trim()));
  return param(null, field);
}
