// `(each @name as entry)` over an additive list (B15): `name` collects
// `+#name` entries (resolver-entries.ts), and the loop binds `entry` to
// each one in turn — as a definition, so `@entry` renders that entry's
// content. `@entry.index` / `.count` / `.last` work as for data loops.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import type { Block, EachStatement, NodeDef } from '@witlang/parser';

import type { MergedNodeDef } from './resolved-ast.js';
import { positionFrame, type IterFrame } from './expander-iteration.js';

export interface EntryLoopCtx {
  defs: Map<string, NodeDef>;
  expandBody: (body: readonly Block[]) => Block[];
  pushFrame: (frame: IterFrame) => void;
  popFrame: () => void;
}

// The entries of the list `@name` iterates, or null when it isn't one.
export function loopEntries(each: EachStatement, defs: Map<string, NodeDef>): NodeDef[] | null {
  const segs = each.collection.segments;
  if (segs.length !== 1) return null;
  return (defs.get(segs[0]!) as MergedNodeDef | undefined)?.entries ?? null;
}

export function expandEntries(
  each: EachStatement, entries: readonly NodeDef[], ctx: EntryLoopCtx,
): Block[] {
  const name = each.itemName;
  const shadowed = ctx.defs.get(name);
  const out: Block[] = [];
  try {
    entries.forEach((entry, index) => {
      ctx.defs.set(name, { ...entry, name, additive: false });
      ctx.pushFrame(positionFrame(name, index, entries.length, each.collection.loc));
      try { out.push(...ctx.expandBody(each.body)); } finally { ctx.popFrame(); }
    });
  } finally {
    if (shadowed === undefined) ctx.defs.delete(name);
    else ctx.defs.set(name, shadowed);
  }
  return out;
}
