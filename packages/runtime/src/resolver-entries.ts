// Additive entries (B15): each `+#name` contribution is one entry of the
// list `name`, rendered by the author's loop `(each @name as entry)`.
//
// Entries come in the order they are met: the document is walked top to
// bottom and each `reference` contributes its file's entries at that
// point. A file reached by two reference paths contributes once.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import type { Block, NodeDef } from '@witlang/parser';

import type { MergedNodeDef, ResolvedDocument } from './resolved-ast.js';
import { wrapPartialBody } from './resolver-partials.js';

interface Walk {
  rootPath: string;
  files: Map<string, ResolvedDocument>;
  absPath: (rootPath: string, refPath: string) => string;
  seen: Set<string>;
  out: Map<string, NodeDef[]>;
}

export function orderEntries(
  children: readonly Block[],
  rootPath: string,
  files: Map<string, ResolvedDocument>,
  absPath: (rootPath: string, refPath: string) => string,
): Map<string, NodeDef[]> {
  const walk: Walk = { rootPath, files, absPath, seen: new Set([rootPath]), out: new Map() };
  walkBlocks(children, walk);
  return walk.out;
}

function walkBlocks(blocks: readonly Block[], walk: Walk): void {
  for (const block of blocks) {
    if (block.kind === 'reference') walkFile(walk.absPath(walk.rootPath, block.path), walk);
    else if (block.kind === 'nodeDef') walkDef(block, walk);
    else if (block.kind === 'nodeUse' && block.body !== null) {
      walkBlocks(block.body.filter(isBlock), walk);
    }
  }
}

function walkFile(path: string, walk: Walk): void {
  const doc = walk.files.get(path);
  if (doc === undefined || walk.seen.has(path)) return;
  walk.seen.add(path);
  const rootPath = walk.rootPath;
  walk.rootPath = path;
  walkBlocks(doc.children, walk);
  walk.rootPath = rootPath;
}

function walkDef(def: NodeDef, walk: Walk): void {
  if (def.additive) walk.out.set(def.name, [...(walk.out.get(def.name) ?? []), def]);
  walkBlocks(def.body.filter(isBlock), walk);
}

function isBlock(n: { kind: string }): n is Block {
  return n.kind === 'nodeDef' || n.kind === 'nodeUse' || n.kind === 'reference';
}

// Rebuild each merged definition from its ordered entries: a base `#name`
// (if any) first, then every entry once.
export function applyEntries(
  definitions: Map<string, NodeDef>,
  entries: Map<string, NodeDef[]>,
): void {
  for (const [name, list] of entries) {
    const merged = definitions.get(name) as MergedNodeDef | undefined;
    if (merged === undefined || !merged.additive) continue;
    const base = merged.base;
    merged.entries = list;
    merged.body = [...(base ? wrapPartialBody(base) : []), ...list.flatMap(wrapPartialBody)];
    merged.partialSources = list.map((e) => e.loc);
  }
}
