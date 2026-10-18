// Resolver pass 1: collect every NodeDef and DataDef of a file into the
// name-keyed tables, on top of what its references merged in. A file's
// own definition overrides a referenced one of the same name — a format's
// `#title` can be replaced without copying the format. Two definitions in
// one file are still E_DUPLICATE_DEFINITION.

import type {
  Block, Collection, DataDef, EachStatement, IfStatement, Inline, NodeDef,
  Record as RecordNode,
} from '@witlang/parser';
import { ResolverError, RuntimeErrorCode } from './errors.js';
import { sameLoad, type MergeTargets } from './resolver-files.js';

interface CollectCtx {
  defs: Map<string, NodeDef>;
  data: Map<string, DataDef>;
  partials: Map<string, NodeDef[]>;
  // Names merged in from referenced files. The file's own definition of
  // one replaces it, once: a second own definition is still a duplicate.
  inherited: Set<string>;
}

export function collectDefs(blocks: readonly Block[], targets: MergeTargets): void {
  const ctx: CollectCtx = {
    defs: targets.definitions,
    data: targets.dataDefs,
    partials: targets.partials,
    inherited: new Set([...targets.definitions.keys(), ...targets.dataDefs.keys()]),
  };
  for (const block of blocks) collectFromBlock(block, ctx);
}

function collectFromBlock(block: Block, ctx: CollectCtx): void {
  if (block.kind === 'nodeDef') {
    recordNodeDef(block, ctx);
    collectFromChildren(block.body, ctx);
    return;
  }
  if (block.kind === 'dataDef') {
    recordDataDef(block, ctx);
    return;
  }
  if (block.kind === 'ifStatement') return collectFromIf(block, ctx);
  if (block.kind === 'eachStatement') return collectFromEach(block, ctx);
  if (block.kind === 'nodeUse') {
    if (block.body) collectFromChildren(block.body, ctx);
    return;
  }
  if (block.kind === 'paragraph') collectFromInlines(block.children, ctx);
}

function recordNodeDef(def: NodeDef, ctx: CollectCtx): void {
  if (def.additive) {
    const acc = ctx.partials.get(def.name) ?? [];
    acc.push(def);
    ctx.partials.set(def.name, acc);
    return;
  }
  if (ctx.defs.has(def.name) && !ctx.inherited.delete(def.name)) {
    throw new ResolverError(
      RuntimeErrorCode.E_DUPLICATE_DEFINITION,
      `Duplicate definition #${def.name}`,
      def.loc,
    );
  }
  ctx.defs.set(def.name, def);
}

function recordDataDef(def: DataDef, ctx: CollectCtx): void {
  const data = ctx.data;
  if (sameLoad(data.get(def.name), def)) return;
  if (data.has(def.name) && !ctx.inherited.delete(def.name)) {
    throw new ResolverError(
      RuntimeErrorCode.E_DUPLICATE_DEFINITION,
      `Duplicate data definition #${def.name}`,
      def.loc,
    );
  }
  data.set(def.name, def);
}

function collectFromIf(block: IfStatement, ctx: CollectCtx): void {
  for (const b of block.then) collectFromBlock(b, ctx);
  if (block.else) for (const b of block.else) collectFromBlock(b, ctx);
}

function collectFromEach(block: EachStatement, ctx: CollectCtx): void {
  for (const b of block.body) collectFromBlock(b, ctx);
}

function collectFromChildren(
  items: readonly (Block | Inline | RecordNode | Collection)[],
  ctx: CollectCtx,
): void {
  for (const item of items) collectFromChild(item, ctx);
}

function collectFromChild(
  item: Block | Inline | RecordNode | Collection,
  ctx: CollectCtx,
): void {
  if (item.kind === 'record' || item.kind === 'collection') return;
  if (isBlockKind(item.kind)) {
    collectFromBlock(item as Block, ctx);
    return;
  }
  if (item.kind === 'nodeUse' && item.body) {
    collectFromChildren(item.body, ctx);
  }
}

function collectFromInlines(
  items: readonly Inline[],
  ctx: CollectCtx,
): void {
  for (const item of items) {
    if (item.kind === 'nodeUse' && item.body) {
      collectFromChildren(item.body, ctx);
    }
  }
}

const BLOCK_KINDS = new Set<string>([
  'paragraph',
  'comment',
  'nodeUse',
  'nodeDef',
  'dataDef',
  'reference',
  'ifStatement',
  'eachStatement',
  'scriptBlock',
]);

export function isBlockKind(kind: string): boolean {
  return BLOCK_KINDS.has(kind);
}
