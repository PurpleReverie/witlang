// `(each @name as entry)` over an additive list (B15): `name` collects
// `+#name` entries (resolver-entries.ts), and the loop binds `entry` to
// each one in turn — as a definition, so `@entry` renders that entry's
// content, or, for an entry that is one record, as that record, so
// `@entry.caption` reads its field. `@entry.index` / `.count` / `.last`
// work as for data loops.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import type { Block, EachStatement, NodeDef, Record as RecordNode } from '@witlang/parser';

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
      ctx.pushFrame(bindEntry(each, entry, index, entries.length, ctx));
      try { out.push(...ctx.expandBody(each.body)); } finally { ctx.popFrame(); }
    });
  } finally {
    if (shadowed === undefined) ctx.defs.delete(name);
    else ctx.defs.set(name, shadowed);
  }
  return out;
}

function bindEntry(
  each: EachStatement, entry: NodeDef, index: number, count: number, ctx: EntryLoopCtx,
): IterFrame {
  const name = each.itemName;
  const frame = positionFrame(name, index, count, each.collection.loc);
  const record = soleRecord(entry);
  if (record === null) ctx.defs.set(name, { ...entry, name, additive: false });
  else frame.set(name, record);
  return frame;
}

function soleRecord(entry: NodeDef): RecordNode | null {
  const items = entry.body.filter((b) => !(b.kind === 'text' && b.value.trim() === ''));
  return items.length === 1 && items[0]!.kind === 'record' ? items[0] as RecordNode : null;
}
