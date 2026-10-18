// Asset paths written in a referenced file (C19). `@img(src: figs/a.png)`
// in `chapters/one.wit` means `chapters/figs/a.png`, but the page is built
// for the root file, so its relative paths are rebased onto the root's
// folder — when the file is there and not beside the root. URLs, absolute
// paths and `#fragments` are left alone, and so is
// a value that isn't written at the node in that file — one filled in
// from a capture (`@img(src: ::src::)` in a shared definition) was written
// by the caller.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import * as fs from 'node:fs';
import * as path from 'node:path';
import type { ExpandedDocument } from '@witlang/runtime';

const PATH_PARAMS = new Set(['src', 'href', 'poster']);

interface Walk { rootDir: string; sources: Map<string, string>; }
interface Loc { file: string; offset: number; length: number; }
type Params = { name: string | null; value: string }[];

export function rebaseAssetPaths(doc: ExpandedDocument, rootFile: string): void {
  const walk: Walk = { rootDir: path.dirname(path.resolve(rootFile)), sources: new Map() };
  for (const child of doc.children) visit(child, walk);
}

function visit(node: unknown, walk: Walk): void {
  if (node === null || typeof node !== 'object') return;
  if (Array.isArray(node)) { for (const n of node) visit(n, walk); return; }
  const n = node as { kind?: string; params?: Params; loc?: Loc };
  if (n.kind === 'nodeUse' && n.params !== undefined && n.loc !== undefined) rebase(n.params, n.loc, walk);
  for (const key of ['body', 'children', 'then', 'else']) visit((node as Record<string, unknown>)[key], walk);
}

function rebase(params: Params, loc: Loc, walk: Walk): void {
  const file = loc.file;
  if (!path.isAbsolute(file) || path.dirname(file) === walk.rootDir) return;
  const written = sourceAt(loc, walk);
  const rootDir = walk.rootDir;
  for (const p of params) {
    if (p.name === null || !PATH_PARAMS.has(p.name) || !isRelativePath(p.value)) continue;
    if (!written.includes(p.value)) continue;
    // A path that already works from the root (a link to another page of
    // the built site) stays; one that only exists beside the referenced
    // file (its image) is rebased.
    const local = path.join(path.dirname(file), p.value);
    if (fs.existsSync(path.join(rootDir, p.value)) || !fs.existsSync(local)) continue;
    p.value = path.relative(rootDir, local).split(path.sep).join('/');
  }
}

function sourceAt(loc: Loc, walk: Walk): string {
  if (!walk.sources.has(loc.file)) {
    let text = '';
    try { text = fs.readFileSync(loc.file, 'utf8').replace(/\r\n?/g, '\n'); } catch { /* unreadable: rebase nothing */ }
    walk.sources.set(loc.file, text);
  }
  return walk.sources.get(loc.file)!.slice(loc.offset, loc.offset + loc.length);
}

function isRelativePath(value: string): boolean {
  const v = value.trim();
  return v !== '' && !/^([a-z][a-z0-9+.-]*:|\/|#|@|\?)/i.test(v);
}
