// Warnings: things that build but probably aren't what the author meant.
// `wit check` and `wit build` print them; none stops a build.
//
//   W_UNRESOLVED_FIELD   `@r.autor` names no value (it renders as a marker)
//   W_UNUSED_DEFINITION  a definition in the root file nothing uses — its
//                        text never appears (a forgotten `!!`, a typo'd use)
//   W_SUSPECT_PARAM      `@img(src: a.png, bogus: 1)` — a `, key:` inside a
//                        value that the node doesn't declare
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import { CORE_PARAMS, splitArgs } from '@witlang/parser';
import type { Block, Inline, Loc, NodeUse } from '@witlang/parser';

import type { ExpandedDocument } from './expanded-ast.js';
import type { ResolvedDocument } from './resolved-ast.js';

export interface WitWarning {
  code: 'W_UNRESOLVED_FIELD' | 'W_UNUSED_DEFINITION' | 'W_SUSPECT_PARAM';
  message: string;
  loc: Loc;
}

type Item = Block | Inline;

// Without the expanded document (an editor, which never runs scripts)
// field references can't be checked; the rest still are.
export function collectWarnings(resolved: ResolvedDocument, expanded?: ExpandedDocument): WitWarning[] {
  const sources = [resolved.children, ...[...resolved.resolvedFiles.values()].map((r) => r.children)];
  return [
    ...(expanded === undefined ? [] : unresolvedFields(expanded.children)),
    ...unusedDefinitions(resolved, sources),
    ...suspectParams(resolved, sources),
  ].sort((a, b) => a.loc.offset - b.loc.offset);
}

// ---------------------------------------------------------------------------
// A walk over every node, into bodies, branches and definitions.
// ---------------------------------------------------------------------------

function walk(items: readonly unknown[], visit: (n: Item) => void): void {
  for (const raw of items) {
    const n = raw as Item & Record<string, unknown>;
    if (n === null || typeof n !== 'object' || typeof n.kind !== 'string') continue;
    visit(n);
    for (const key of ['children', 'body', 'then', 'else']) {
      const child = n[key];
      if (Array.isArray(child)) walk(child, visit);
    }
  }
}

function unresolvedFields(children: readonly Block[]): WitWarning[] {
  const out: WitWarning[] = [];
  walk(children, (n) => {
    if (n.kind !== 'nodeUse' || n.raw === true || (n.access ?? []).length === 0) return;
    const path = [n.name, ...n.access!].join('.');
    out.push({ code: 'W_UNRESOLVED_FIELD', message: `@${path} names no value — check the field name`, loc: n.loc });
  });
  return out;
}

// ---------------------------------------------------------------------------
// Definitions nothing uses.
// ---------------------------------------------------------------------------

function unusedDefinitions(resolved: ResolvedDocument, sources: readonly Block[][]): WitWarning[] {
  const used = new Set<string>();
  let scripted = false;
  for (const children of sources) {
    walk(children, (n) => {
      if (n.kind === 'scriptBlock' || n.kind === 'scriptCall') scripted = true;
      for (const name of namesUsed(n)) used.add(name);
    });
  }
  // A script may read any definition; a file of definitions alone is a
  // library, used by whatever references it.
  if (scripted || !hasContent(resolved.children)) return [];
  return [...resolved.definitions.values()]
    .filter((d) => d.loc.file === resolved.loc.file && !d.additive && !used.has(d.name) &&
      !d.name.startsWith('wit_')) // settings, read by the academic pass
    .map((d) => ({ code: 'W_UNUSED_DEFINITION' as const, message: `#${d.name} is defined but never used, so its text never appears`, loc: d.loc }));
}

const NOT_CONTENT = new Set(['nodeDef', 'dataDef', 'reference', 'comment']);

function hasContent(children: readonly Block[]): boolean {
  return children.some((b) => !NOT_CONTENT.has(b.kind) &&
    !(b.kind === 'nodeUse' && b.raw === true && b.name === 'style'));
}

function namesUsed(n: Item): string[] {
  if (n.kind === 'nodeUse') {
    // `@badge(tone: @lens)` uses lens through its parameter.
    const args = n.argsRaw ?? n.params.map((p) => p.value).join(' ');
    return [n.name, ...[...args.matchAll(/@([A-Za-z][\w-]*)/g)].map((m) => m[1]!)];
  }
  if (n.kind === 'eachStatement') return [n.collection.segments[0]!];
  if (n.kind === 'ifStatement') {
    const path = n.cond.kind === 'existenceCondition' ? n.cond.path : n.cond.left;
    return [path.segments[0]!];
  }
  return [];
}

// ---------------------------------------------------------------------------
// A misspelt parameter swallowed into the value before it.
// ---------------------------------------------------------------------------

const SWALLOWED_KEY = /,\s*([A-Za-z_][\w-]*):(?:\s|$)/g;

function suspectParams(resolved: ResolvedDocument, sources: readonly Block[][]): WitWarning[] {
  const out: WitWarning[] = [];
  for (const children of sources) {
    walk(children, (n) => {
      if (n.kind !== 'nodeUse' || n.argsRaw === undefined || n.raw === true) return;
      const declared = declaredParams(n, resolved);
      if (declared === null) return;
      out.push(...swallowed(n, declared));
    });
  }
  return out;
}

function declaredParams(use: NodeUse, resolved: ResolvedDocument): readonly string[] | null {
  const def = resolved.definitions.get(use.name);
  if (def !== undefined) return def.header?.map((h) => h.name) ?? def.captures;
  return use.name === 'node' ? null : CORE_PARAMS;
}

function swallowed(use: NodeUse, declared: readonly string[]): WitWarning[] {
  const out: WitWarning[] = [];
  let params;
  try { params = splitArgs(use.argsRaw!, declared, use.loc); } catch { return out; }
  for (const p of params) {
    for (const m of outsideBrackets(p.value).matchAll(SWALLOWED_KEY)) {
      if (declared.includes(m[1]!)) continue;
      out.push({ code: 'W_SUSPECT_PARAM', loc: use.loc,
        message: `@${use.name} has no parameter "${m[1]}" — it was read as part of ${p.name ?? 'a value'}` });
    }
  }
  return out;
}

// Keys inside a record or list literal (`schema: { name: …, pros: … }`)
// are the literal's own.
function outsideBrackets(value: string): string {
  let depth = 0;
  let out = '';
  for (const c of value) {
    if (c === '{' || c === '[' || c === '(') depth += 1;
    if (depth === 0) out += c;
    if ((c === '}' || c === ']' || c === ')') && depth > 0) depth -= 1;
  }
  return out;
}
