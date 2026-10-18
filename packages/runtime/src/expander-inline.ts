// Inline NodeDef expansion helpers used by the expander pass.
//
// Given a NodeUse bound to a NodeDef, the expander asks this module for
// the spliced node sequence that replaces the use. Steps:
//   1. Build a capture environment by zipping use-site params against the
//      def's captures (positional args fill in order; named params
//      override by name).
//   2. Walk a deep clone of the def's body, replacing:
//        - Interpolation nodes (`::name::`) with the captured value's
//          Text node (or an empty Text if unbound).
//        - BodySlot nodes (`...`) with the use-site body (a list of
//          Block | Inline items).
//      Any nested NodeUse inside the def's body remains for the caller
//      to expand recursively — we never recurse here, the caller's
//      walker does.
//
// A NodeUse bound to a DataDef resolves to the data value reached via
// the use's `access` path. For terminal scalars (string/number/boolean)
// we emit a Text node. Container values without an access path are
// deferred (M1.11 iteration scope) — the use stays in the output for a
// later iteration pass to handle.
//
// Loop guard lives in expander.ts; this module is purely a transformer.

import type {
  Block,
  Inline,
  NodeUse,
  NodeDef,
  DataValue,
  Param,
  Loc,
  Text,
} from '@witlang/parser';
import { walkAccess } from './canonical-key.js';
import {
  conditionKey, expandInterpolationValue, substituteAll, textNode,
} from './expander-substitute.js';

export type Splice = (Block | Inline)[];

// ---------------------------------------------------------------------------
// NodeDef expansion.
// ---------------------------------------------------------------------------

export interface ExpandDefArgs {
  use: NodeUse;
  def: NodeDef;
  // Capture name → the scalar a lone `@ref` value names (expander-args.ts).
  scalars?: Map<string, string>;
}

export function expandNodeDef(args: ExpandDefArgs): Splice {
  const env = buildCaptureEnv(args.def.captures, args.use.params);
  // A value naming one scalar (`@l1(@ch.id)`) substitutes that scalar, so
  // it also reads inside other text (`href: #::id::`), and conditions test it.
  for (const [name, v] of args.scalars ?? []) {
    env.set(name, v);
    env.set(conditionKey(name), v);
  }
  // W-9: bodySlot is a def-side marker. Any `...` in the USE's body is
  // literal content and must not be re-substituted when the def-side
  // bodySlot splices the use body in. Convert use-body bodySlots to
  // literal text `...` before substitution.
  const body = literalizeBodySlots(args.use.body ?? []);
  const cloned = structuredClone(args.def.body) as (Block | Inline)[];
  return substituteAll(cloned, env, body);
}

// W-9: recursively replace bodySlot inline nodes inside a use's body
// with a Text("...") node. Preserves locs so error messages stay
// anchored. Doesn't touch bodySlots inside NodeDefs nested in the
// body (they own their own def-side semantics).
function literalizeBodySlots(
  items: readonly (Block | Inline)[],
): (Block | Inline)[] {
  return items.map((it) => literalizeOne(it));
}

function literalizeOne(item: Block | Inline): Block | Inline {
  if (item.kind === 'bodySlot') {
    return { kind: 'text', value: '...', loc: structuredClone(item.loc) };
  }
  if (item.kind === 'paragraph') {
    return { ...item, children: item.children.map((c) =>
      literalizeOne(c) as Inline) };
  }
  if (item.kind === 'italic' || item.kind === 'bold') {
    return { ...item, children: item.children.map((c) =>
      literalizeOne(c) as Inline) };
  }
  if (item.kind === 'nodeUse' && item.body !== null) {
    return { ...item, body: literalizeBodySlots(item.body) };
  }
  return item;
}

function buildCaptureEnv(
  captures: readonly string[],
  params: readonly Param[],
): Map<string, string> {
  const env = new Map<string, string>();
  let posIdx = 0;
  for (const p of params) {
    if (p.name === null) {
      const target = captures[posIdx++];
      if (target !== undefined) env.set(target, p.value);
      continue;
    }
    env.set(p.name, p.value);
  }
  return env;
}

// ---------------------------------------------------------------------------
// DataDef / iteration-item resolution.
// ---------------------------------------------------------------------------

export function expandDataValue(use: NodeUse, root: DataValue): Splice | null {
  const access = use.access ?? [];
  const value = walkAccess(root, access);
  if (value === null) return null;
  // M17: re-parse string values as full documents so block-level content
  // (headings, lists, multiple paragraphs) inside a captured field
  // renders as real blocks at block positions and as inline at inline
  // positions. The caller (expander.ts) does positional splicing.
  if (value.kind === 'stringValue') {
    if (value.literal === true) return [textNode(value.value, use.loc)];
    return expandInterpolationValue(value.value, use.loc);
  }
  const rendered = renderTerminal(value, use.loc);
  if (rendered === null) return null;
  return [rendered];
}

// Scalar (leaf) value as a string, or null for containers (record /
// collection). Used by `{{path}}` interpolation in raw bodies.
export function scalarToString(value: DataValue): string | null {
  if (value.kind === 'stringValue') return value.value;
  if (value.kind === 'numberValue') return value.raw ?? String(value.value);
  if (value.kind === 'booleanValue') return String(value.value);
  if (value.kind === 'nullValue') return '';
  return null;
}

// walkAccess now lives in canonical-key.ts (collection-aware, shared with
// expander-conditions). Re-exported here so existing importers keep working.
export { walkAccess };

function renderTerminal(value: DataValue, loc: Loc): Text | null {
  if (value.kind === 'stringValue') return textNode(value.value, loc);
  if (value.kind === 'numberValue') return textNode(value.raw ?? String(value.value), loc);
  if (value.kind === 'booleanValue') return textNode(String(value.value), loc);
  if (value.kind === 'nullValue') return textNode('', loc);
  // Container without access — deferred per M1.11.
  return null;
}

