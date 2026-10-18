// `wit fmt` core — a safe, structural re-indenter.
//
// It parses the source, computes each line's nesting depth from the AST,
// then rewrites ONLY the leading whitespace of each line. Content is never
// reparsed or reflowed, so prose is preserved exactly. Regions whose inner
// whitespace is significant — raw `@@` bodies, `<% %>` scripts, record/data
// values, and form-fill bodies — are marked verbatim and left untouched.
//
// Depth is a function of structural nesting alone: flat prose stays flat, a
// nested container tree gets indented. So it never *forces* indentation on a
// prose-first document — there's simply nothing to indent.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import { parse } from './parser.js';
import { normalizeNewlines } from './lexer.js';
import type { Block, Inline } from './ast.js';
import type { Loc } from './loc.js';

export interface FormatOptions {
  indent: string;
  // Closeless names from referenced files (as `wit build` scans them), so
  // a multi-file document parses the same way it builds.
  closeless?: Iterable<string>;
  names?: Iterable<string>;
}

type Node = Block | Inline;

interface Ctx {
  lines: string[];
  lineStarts: number[];
  depth: number[];
  verbatim: boolean[];
}

export function format(raw: string, opts: FormatOptions = { indent: '  ' }): string {
  const source = normalizeNewlines(raw);
  const doc = parse(source, '<inline>', { closeless: opts.closeless, names: opts.names });
  const lines = source.split('\n');
  const ctx: Ctx = {
    lines,
    lineStarts: computeLineStarts(lines),
    depth: new Array<number>(lines.length).fill(0),
    verbatim: new Array<boolean>(lines.length).fill(false),
  };
  layout(doc.children, 0, ctx);
  return lines
    .map((line, i) => reindent(line, ctx.depth[i]!, ctx.verbatim[i]!, opts.indent))
    .join('\n');
}

function layout(children: readonly Node[], d: number, ctx: Ctx): void {
  for (const child of children) {
    const start = child.loc.line - 1;
    const end = nodeEnd(child, ctx.lineStarts);
    if (isVerbatim(child)) {
      for (let i = start; i <= end; i++) mark(ctx.verbatim, i, true);
      continue;
    }
    if (isPreformatted(child)) {
      setDepth(ctx.depth, start, d);
      setDepth(ctx.depth, end, d);
      for (let i = start + 1; i < end; i++) mark(ctx.verbatim, i, true);
      continue;
    }
    const body = bodyOf(child);
    if (body !== null && body.length > 0 && end > start) {
      layout(body, indentsBody(child) ? d + 1 : d, ctx);
      setDepth(ctx.depth, start, d);
      setDepth(ctx.depth, end, d);
      if (child.kind === 'ifStatement') setElseDepth(child, d, ctx);
    } else {
      for (let i = start; i <= end; i++) setDepth(ctx.depth, i, d);
    }
  }
}

// Layout containers (`@div … div@`) and statements indent their bodies. A
// definition does NOT — its body sits flush under the `#name`, matching how
// prose-first documents are written (a chapter's prose stays at the margin).
function indentsBody(node: Node): boolean {
  return node.kind === 'nodeUse'
    || node.kind === 'ifStatement'
    || node.kind === 'eachStatement';
}

// A container whose children indent one level. Raw / script / data / form-fill
// bodies are NOT containers here — they are verbatim (handled separately).
function bodyOf(node: Node): readonly Node[] | null {
  if (node.kind === 'nodeUse') return node.body;
  if (node.kind === 'nodeDef') return node.body as readonly Node[];
  if (node.kind === 'eachStatement') return node.body;
  if (node.kind === 'ifStatement') return [...node.then, ...(node.else ?? [])];
  return null;
}

// Regions whose interior whitespace carries meaning — leave them exactly as
// written so the formatter can never corrupt a value or a raw payload.
function isVerbatim(node: Node): boolean {
  if (node.kind === 'scriptBlock') return true;
  if (node.kind === 'dataDef') return true;
  if (node.kind === 'nodeUse') {
    return node.raw === true;
  }
  return false;
}

// The `(else)` of an `(if)` sits at the statement's own depth (T3: a
// nested one went to the margin).
function setElseDepth(node: Node & { kind: 'ifStatement' }, d: number, ctx: Ctx): void {
  const first = node.else?.[0];
  if (first === undefined) return;
  for (let i = first.loc.line - 2; i >= node.loc.line - 1; i -= 1) {
    if (/^\s*\(else\)/.test(ctx.lines[i] ?? '')) { setDepth(ctx.depth, i, d); return; }
  }
}

// A data definition without `!!` ends where its value does.
function nodeEnd(node: Node, lineStarts: number[]): number {
  const end = endLine(node.loc, lineStarts);
  if (node.kind !== 'dataDef') return end;
  return Math.max(end, endLine(node.value.loc, lineStarts));
}

// `@pre` / `@code` bodies keep their own indentation (T3: re-indenting
// them changed code — Python broke).
function isPreformatted(node: Node): boolean {
  return node.kind === 'nodeUse' && (node.name === 'pre' || node.name === 'code');
}

function reindent(line: string, d: number, verbatim: boolean, unit: string): string {
  if (verbatim) return line;
  const content = line.replace(/^[ \t]+/, '');
  if (content.length === 0) return '';
  return unit.repeat(Math.max(0, d)) + content;
}

function setDepth(depth: number[], line: number, d: number): void {
  if (line >= 0 && line < depth.length) depth[line] = d;
}

function mark(flags: boolean[], line: number, value: boolean): void {
  if (line >= 0 && line < flags.length) flags[line] = value;
}

function endLine(loc: Loc, lineStarts: number[]): number {
  const lastCharOffset = loc.offset + Math.max(0, loc.length - 1);
  return lineOf(lastCharOffset, lineStarts);
}

function computeLineStarts(lines: string[]): number[] {
  const starts: number[] = [0];
  let offset = 0;
  for (const line of lines) {
    offset += line.length + 1;
    starts.push(offset);
  }
  return starts;
}

function lineOf(offset: number, starts: number[]): number {
  let lo = 0;
  let hi = starts.length - 1;
  let ans = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (starts[mid]! <= offset) { ans = mid; lo = mid + 1; } else { hi = mid - 1; }
  }
  return ans;
}
