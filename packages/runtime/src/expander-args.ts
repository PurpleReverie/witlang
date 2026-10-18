// Bind a use's `(…)` params to the definition it calls.
//
// The parser split the raw text without knowing the definition; here it is
// re-split against the declared parameters (header names, or the inferred
// captures), so a value runs until the next `key:` the definition really
// declares. Positional values are turned into named ones in header order,
// and every mistake is reported at the use:
//
//   E_POSITIONAL_WITHOUT_HEADER  positional values, but no header to bind them
//   E_TOO_MANY_ARGUMENTS         more positional values than header names
//   E_UNKNOWN_PARAM              a leading `key:` the definition doesn't declare
//   E_REMOVED_SYNTAX             `name value` — the 0.2 space-separated form
//   E_MISSING_PARAM              a declared parameter with no value
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import type { IterFrame } from './expander-iteration.js';
import { CORE_PARAMS, splitArgs, type DataValue, type NodeDef, type NodeUse, type Param } from '@witlang/parser';
import { ExpanderError, RuntimeErrorCode, type RuntimeErrorCodeName } from './errors.js';

const KEY_RE = /^([A-Za-z_][\w-]*):(?:\s|$)/;

export function rebindArgs(use: NodeUse, def: NodeDef): NodeUse {
  if (use.argsRaw === undefined) {
    // A bare `@cite` of a definition whose header declares parameters.
    if (def.header !== undefined) checkMissing(use, def, def.header.map((h) => h.name), use.params);
    return use;
  }
  const declared = def.header?.map((h) => h.name) ?? def.captures;
  const split = splitArgs(use.argsRaw, declared, use.loc);
  const positional = split.filter((p) => p.name === null);
  checkPositional(use, def, positional, declared);
  const named = split.filter((p) => p.name !== null);
  const params = [...positional.map((p, i) => ({ ...p, name: def.header![i]!.name })), ...named];
  checkMissing(use, def, declared, params);
  return { ...use, params: params.map((p) => (isLiteral(def, p.name) ? asLiteral(p) : p)) };
}

// A core use (`@img(src: a.png, alt: Note: a ruler)`) is split against
// the names core nodes read; `class note` with one of them is the removed
// space-separated form.
export function rebindCoreArgs(use: NodeUse): NodeUse {
  if (use.argsRaw === undefined) return use;
  // `@node` passes any attribute through: every identifier is a key.
  const params = splitArgs(use.argsRaw, use.name === 'node' ? null : CORE_PARAMS, use.loc);
  for (const p of params.filter((q) => q.name === null)) {
    const old = CORE_PARAMS.find((d) => p.value.startsWith(`${d} `));
    if (old !== undefined) {
      fail(use, RuntimeErrorCode.E_REMOVED_SYNTAX,
        `\`${old} …\` is the removed 0.2 form — write \`${old}: …\` (or run wit migrate)`);
    }
  }
  return { ...use, params };
}

function isLiteral(def: NodeDef, name: string | null): boolean {
  return def.header?.some((h) => h.literal && h.name === name) ?? false;
}

// A `literal` parameter's value is used exactly as written. Escaping its
// punctuation once (the universal `\` escape) means every later re-parse
// reads it as plain text. `:` and `,` are left alone: prose keeps their
// escapes, and they carry no markup meaning there.
function asLiteral(p: Param): Param {
  return { ...p, value: p.value.replace(/[!-+\-/;-@[-`{-~]/g, '\\$&') };
}

function checkPositional(
  use: NodeUse, def: NodeDef, positional: Param[], declared: readonly string[],
): void {
  for (const p of positional) {
    const key = KEY_RE.exec(p.value)?.[1];
    if (key !== undefined) fail(use, RuntimeErrorCode.E_UNKNOWN_PARAM, `@${def.name} has no parameter "${key}"`);
    const old = declared.find((d) => p.value.startsWith(`${d} `));
    if (old !== undefined) {
      fail(use, RuntimeErrorCode.E_REMOVED_SYNTAX,
        `\`${old} …\` is the removed 0.2 form — write \`${old}: …\` (or run wit migrate)`);
    }
  }
  if (positional.length === 0) return;
  if (def.header === undefined) {
    fail(use, RuntimeErrorCode.E_POSITIONAL_WITHOUT_HEADER,
      `@${def.name} has no header to bind positional values — pass them by name, or declare #${def.name}(…)`);
  }
  if (positional.length > def.header!.length) {
    fail(use, RuntimeErrorCode.E_TOO_MANY_ARGUMENTS,
      `@${def.name} takes ${def.header!.length} positional values, got ${positional.length} — a value with a comma must be passed by name`);
  }
}

function checkMissing(
  use: NodeUse, def: NodeDef, declared: readonly string[], params: Param[],
): void {
  const given = new Set(params.map((p) => p.name));
  const missing = declared.filter((d) => d !== 'body' && !given.has(d));
  if (missing.length > 0) {
    fail(use, RuntimeErrorCode.E_MISSING_PARAM,
      `@${def.name} needs ${missing.map((m) => `"${m}"`).join(', ')}`);
  }
}

function fail(use: NodeUse, code: RuntimeErrorCodeName, message: string): never {
  throw new ExpanderError(code, message, use.loc);
}

// B12: a value that is one data reference (`@m.met` inside a loop) is
// looked up once here, so a condition on its capture (`(if ::met::)`)
// tests the data — `false` — rather than the reference text, which is
// always present. Only scalars are kept, and they replace the capture text.
const LONE_REF = /^@([A-Za-z][\w-]*(?:\.[\w-]+)*)$/;

export function referencedScalars(
  use: NodeUse, lookup: (segments: string[]) => DataValue | null,
): Map<string, string> {
  const out = new Map<string, string>();
  for (const p of use.params) {
    const m = p.name === null ? null : LONE_REF.exec(p.value.trim());
    const v = m === null ? null : lookup(m[1]!.split('.'));
    if (v !== null && v.kind !== 'record' && v.kind !== 'collection') {
      out.set(p.name!, v.kind === 'nullValue' ? 'null' : String(v.value));
    }
  }
  return out;
}

// C13: a value naming a record or collection (`@tags(items: @list)` inside
// a definition whose `list` is a collection) carries that data, so the
// definition can loop over it or read its fields.
export function attachReferencedData(
  use: NodeUse, lookup: (segments: string[]) => DataValue | null,
): NodeUse {
  const params = use.params.map((p) => {
    if (p.typedValue !== undefined) return p;
    const m = LONE_REF.exec(p.value.trim());
    const v = m === null ? null : lookup(m[1]!.split('.'));
    return v !== null && (v.kind === 'record' || v.kind === 'collection') ? { ...p, typedValue: v } : p;
  });
  return { ...use, params };
}

// A use's typed values (records, collections) as an iteration frame for
// its definition's body: by name, or positional in capture order.
export function buildTypedParamFrame(
  use: NodeUse,
  def: NodeDef,
): IterFrame | null {
  if (use.params.length === 0) return null;
  const frame: IterFrame = new Map();
  // Field-keyed: match each param name against the def's captures.
  // Positional: zip in capture order.
  const fieldByName = new Map<string, DataValue>();
  let posIdx = 0;
  for (const p of use.params) {
    if (p.typedValue === undefined) {
      if (p.name === null) posIdx++;
      continue;
    }
    if (p.name !== null) {
      fieldByName.set(p.name, p.typedValue);
      continue;
    }
    const target = def.captures[posIdx++];
    if (target !== undefined) frame.set(target, p.typedValue);
  }
  for (const cap of def.captures) {
    const v = fieldByName.get(cap);
    if (v !== undefined) frame.set(cap, v);
  }
  return frame.size > 0 ? frame : null;
}
