// Raw `@@name … name@@` bodies and core-vocab params: `{{ path }}` holes
// in a raw body, and a param value that is a bare data reference
// (`@table(rows: @sales)`), resolved against data and loop variables.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import type { DataValue, NodeDef, NodeUse, Loc } from '@witlang/parser';

import { walkAccess } from './canonical-key.js';
import { ExpanderError, RuntimeErrorCode } from './errors.js';
import type { DataLookups } from './expander-conditions.js';
import { scalarToString } from './expander-inline.js';
import { lookupIterEnv } from './expander-iteration.js';

// `{{ path }}` interpolation hole — the one active construct inside an
// `@@` raw body. Single braces (CSS, etc.) are left alone; only a doubled
// pair with a dotted handle path between substitutes.
const INTERP_HOLE = /\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}/g;

export function expandRawUse(use: NodeUse, ctx: DataLookups): NodeUse {
  const clone = structuredClone(use) as NodeUse;
  if (clone.frozen === true || clone.body === null) return clone;
  clone.body = clone.body.map((child) =>
    child.kind === 'text'
      ? { ...child, value: interpolateRaw(child.value, ctx, child.loc) }
      : child,
  );
  return clone;
}

export function interpolateRaw(text: string, ctx: DataLookups, loc: Loc): string {
  return text.replace(INTERP_HOLE, (_m, path: string) =>
    resolveInterpScalar(path, ctx, loc),
  );
}

export function resolveInterpScalar(path: string, ctx: DataLookups, loc: Loc): string {
  const segments = path.split('.');
  const head = segments[0]!;
  // 1. iteration variable / data def (records, collections, typed scalars) —
  //    supports dotted access (`{{theme.accent}}`).
  const root = lookupIterEnv(ctx.iterEnv ?? [], head) ?? ctx.dataDefs.get(head)?.value;
  if (root !== undefined) {
    const value = walkAccess(root, segments.slice(1));
    const str = value === null ? null : scalarToString(value);
    if (str !== null) return str;
  }
  // 2. scalar node-def (`#name: value`) — bare name only.
  if (segments.length === 1) {
    const defStr = nodeDefScalar(ctx.defs.get(head));
    if (defStr !== null) return defStr;
  }
  throw new ExpanderError(
    RuntimeErrorCode.E_UNRESOLVED_REFERENCE,
    `Unresolved interpolation {{${path}}}`,
    loc,
  );
}

// A node-def whose body is plain text (`#accent: green`) is usable as a
// scalar; one with rich/templated body is not (returns null → unresolved).
export function nodeDefScalar(def: NodeDef | undefined): string | null {
  if (def === undefined) return null;
  let out = '';
  for (const child of def.body) {
    if (child.kind !== 'text') return null;
    out += child.value;
  }
  return out;
}

// A core-vocab param whose value is a bare data reference (`@sales`,
// `@report.rows`) is resolved against data defs / iteration and its
// DataValue stashed on `param.typedValue`. This is what lets
// `@table |rows @sales|` consume a loaded (or hand-written) collection —
// the renderer reads the typed value instead of re-parsing literal text.
const PARAM_REF = /^@([A-Za-z0-9_-]+)((?:\.[A-Za-z0-9_-]+)*)$/;

export function resolveRefParams(use: NodeUse, ctx: DataLookups): void {
  for (const param of use.params) {
    if (param.typedValue !== undefined) continue;
    const m = PARAM_REF.exec(param.value.trim());
    if (m === null) continue;
    const head = m[1]!;
    const root = lookupIterEnv(ctx.iterEnv ?? [], head) ?? ctx.dataDefs.get(head)?.value ??
      (m[2] ? undefined : textDefValue(ctx.defs.get(head)));
    if (root === undefined) continue;
    const segments = m[2] ? m[2].split('.').filter((s) => s.length > 0) : [];
    const value = segments.length === 0 ? root : walkAccess(root, segments);
    if (value !== null) param.typedValue = value;
  }
}


// `caption: @cap` with `#cap: Dunmore _Head_ !!` — an attribute takes the
// definition's words; emphasis can't sit in an attribute.
function textDefValue(def: NodeDef | undefined): DataValue | undefined {
  if (def === undefined || def.captures.length > 0) return undefined;
  const words = flatWords(def.body as readonly unknown[]);
  return words === null ? undefined : { kind: 'stringValue', value: words.trim(), literal: true, loc: def.loc };
}

function flatWords(items: readonly unknown[]): string | null {
  let out = '';
  for (const raw of items) {
    const n = raw as { kind: string; value?: string; children?: unknown[] };
    if (n.kind === 'text') out += n.value ?? '';
    else if (n.kind === 'italic' || n.kind === 'bold') {
      const inner = flatWords(n.children ?? []);
      if (inner === null) return null;
      out += inner;
    } else return null;
  }
  return out;
}
