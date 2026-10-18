// Canonical key matching for record field access (M4.fuzzy-keys).
//
// Record fields named `years at post` should be accessible as
// `@x.years_at_post`, `@x.yearsAtPost`, `@x.years at post`, etc. All
// forms collapse to a single canonical key for lookup.
//
// Canonicalization (per M1.11 lean):
//   - Lowercase the segment.
//   - Strip every non-alphanumeric character. Spaces, hyphens, and
//     underscores all drop. CamelCase boundaries collapse (since we
//     only lowercase; the casing carries no segmenter).
//   - Result: `[a-z0-9]*`.
//
// Index build:
//   - Given a Record, build Map<canonicalKey, fieldValue>. Cached on a
//     WeakMap so the same Record instance pays the cost once.
//   - If two field keys collapse to the same canonical key, the Record
//     is ambiguous → E_AMBIGUOUS_RECORD_KEY at index-build time.

import type { DataValue, Record as RecordNode } from '@witlang/parser';
import { ResolverError, RuntimeErrorCode } from './errors.js';

// Letters and digits of any script count (`名前`, `café`); only spaces,
// `_`, `-` and other punctuation are ignored. Dropping non-ASCII letters
// made `名前` and `姓` both canonicalise to '' — a spurious ambiguity.
export function canonicalizeKey(segment: string): string {
  let out = '';
  for (const ch of segment.toLowerCase()) {
    if (/[\p{L}\p{N}]/u.test(ch)) out += ch;
  }
  return out;
}

const indexCache = new WeakMap<RecordNode, Map<string, DataValue>>();

export function getRecordIndex(record: RecordNode): Map<string, DataValue> {
  const cached = indexCache.get(record);
  if (cached !== undefined) return cached;
  const built = buildRecordIndex(record);
  indexCache.set(record, built);
  return built;
}

function buildRecordIndex(record: RecordNode): Map<string, DataValue> {
  const index = new Map<string, DataValue>();
  const seen = new Map<string, string>();
  for (const field of record.fields) {
    const canon = canonicalizeKey(field.key);
    const prior = seen.get(canon);
    if (prior !== undefined) throwAmbiguous(record, prior, field.key, canon);
    seen.set(canon, field.key);
    index.set(canon, field.value);
  }
  return index;
}

function throwAmbiguous(
  record: RecordNode,
  priorKey: string,
  duplicateKey: string,
  canon: string,
): never {
  throw new ResolverError(
    RuntimeErrorCode.E_AMBIGUOUS_RECORD_KEY,
    `Record fields "${priorKey}" and "${duplicateKey}" both canonicalize to "${canon}"`,
    record.loc,
  );
}

export function lookupRecordField(
  record: RecordNode,
  accessSegment: string,
): DataValue | undefined {
  const index = getRecordIndex(record);
  return index.get(canonicalizeKey(accessSegment));
}

// Walk an access path (`findings.0.claim`) into a DataValue. Records match a
// field by canonical key; collections match a zero-based numeric index. Any
// non-numeric segment on a collection, an out-of-range index, a missing field,
// or a scalar reached before the path ends resolves to null (rendered as an
// unresolved marker). Shared by prose access (expander-inline) and condition /
// iteration access (expander-conditions) so both behave identically.
export function walkAccess(
  value: DataValue,
  segments: readonly string[],
): DataValue | null {
  let current: DataValue = value;
  for (const seg of segments) {
    if (current.kind === 'collection') {
      if (!/^\d+$/.test(seg)) return null;
      const i = Number(seg);
      if (i < 0 || i >= current.items.length) return null;
      current = current.items[i]!;
      continue;
    }
    if (current.kind !== 'record') return null;
    const found = lookupRecordField(current, seg);
    if (found === undefined) return null;
    current = found;
  }
  return current;
}
