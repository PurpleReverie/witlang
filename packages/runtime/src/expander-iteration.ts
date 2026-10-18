// Iteration evaluation helpers for the expander.
//
// An EachStatement `(each @col as item) BODY (end)` resolves the
// collection access path (re-using `resolveAccessPath` from
// expander-conditions), then for each item:
//   1. Push `{ [itemName]: item }` as a new frame onto the iteration env.
//   2. Expand a fresh clone of BODY blocks.
//   3. Pop the frame.
//   4. Concatenate per-item outputs.
//
// Loop variable scope is body-local and lexical (M1.13 reconciliation).
// Nested each gets its own frame; inner shadows outer when names collide.
//
// Lookup precedence (for `@<name>` and `@<name>.field` resolutions):
//   iteration env (innermost-first) → DataDefs → NodeDefs.
// The iteration-env check lives in `lookupIterEnv` and `resolveAccessPath`
// (the latter already accepts an optional iterEnv via `DataLookups`).
//
// Errors:
//   - Collection access not resolving to a Collection → E_NOT_ITERABLE.
//   - Empty collection → emit no body (not an error).

import type { Block, DataValue, EachStatement, Loc } from '@witlang/parser';
import { ExpanderError, RuntimeErrorCode } from './errors.js';
import { resolveAccessPath, type DataLookups } from './expander-conditions.js';

export type IterFrame = Map<string, DataValue>;
export type IterEnv = IterFrame[];

export function createIterEnv(): IterEnv {
  return [];
}

export function lookupIterEnv(
  env: IterEnv,
  name: string,
): DataValue | undefined {
  for (let i = env.length - 1; i >= 0; i--) {
    const found = env[i]!.get(name);
    if (found !== undefined) return found;
  }
  return undefined;
}

export interface EachEvalCtx {
  lookups: DataLookups;
  expandBody: (body: readonly Block[]) => Block[];
  pushFrame: (frame: IterFrame) => void;
  popFrame: () => void;
}

export function evalEachStatement(
  each: EachStatement,
  ctx: EachEvalCtx,
): Block[] {
  const collection = resolveAccessPath(each.collection, ctx.lookups);
  if (collection === null || collection.kind !== 'collection') {
    throw new ExpanderError(
      RuntimeErrorCode.E_NOT_ITERABLE,
      `Iteration target is not a collection: @${each.collection.segments.join('.')} ${describe(collection)}`,
      each.collection.loc,
    );
  }
  if (collection.items.length === 0) return [];
  return expandPerItem(each, collection.items, ctx);
}

function describe(value: DataValue | null): string {
  if (value === null) return '(not found)';
  return value.kind === 'record' ? '(it is a record)' : `(it is a single value: ${String((value as { value?: unknown }).value)})`;
}

function expandPerItem(
  each: EachStatement,
  items: readonly DataValue[],
  ctx: EachEvalCtx,
): Block[] {
  const out: Block[] = [];
  items.forEach((item, index) => {
    const frame = itemFrame(each, item, index, items.length);
    ctx.pushFrame(frame);
    try {
      for (const b of ctx.expandBody(each.body)) out.push(b);
    } finally {
      ctx.popFrame();
    }
  });
  return out;
}

// The loop variable, plus its position: `@a.index` (from 0), `@a.count`,
// `@a.last`. Records can't use those field names (E_RESERVED_FIELD), so
// the position is never ambiguous.
function itemFrame(each: EachStatement, item: DataValue, index: number, count: number): IterFrame {
  const frame = positionFrame(each.itemName, index, count, each.collection.loc);
  frame.set(each.itemName, item);
  return frame;
}

export function positionFrame(name: string, index: number, count: number, loc: Loc): IterFrame {
  return new Map<string, DataValue>([
    [`${name}.index`, { kind: 'numberValue', value: index, loc }],
    [`${name}.count`, { kind: 'numberValue', value: count, loc }],
    [`${name}.last`, { kind: 'booleanValue', value: index === count - 1, loc }],
  ]);
}

export const POSITION_FIELDS: ReadonlySet<string> = new Set(['index', 'count', 'last']);

// `@a.index` / `@a.count` / `@a.last` for a loop variable `a`, else undefined.
export function lookupPosition(
  env: IterEnv | undefined, head: string, segments: readonly string[],
): DataValue | undefined {
  if (env === undefined || segments.length !== 1 || !POSITION_FIELDS.has(segments[0]!)) return undefined;
  return lookupIterEnv(env, `${head}.${segments[0]}`);
}
