// Citations. Sources are records with an `id`, in a `#sources` collection
// or as `+#sources: { … } !!` entries (one per chapter file, say):
//
//   #sources: [{ id: weil, author: Weil, Simone, year: 1952, title: …,
//                publisher: Routledge }] !!
//
// `@cite(weil)`, `@cite(weil, p. 117)`, `@cite(weil, 117; murdoch, 3)` and
// `@cite(weil, narrative: true)` render in the document's style
// (`#wit_citation_style`). `@bibliography` lists the works cited — every
// source when none is — sorted by author and year. An unknown id is
// E_UNKNOWN_SOURCE. `@cite Gravity and Grace cite@`, with a body, is still
// the <cite> element.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import type { DataValue, NodeUse, Record as RecordNode } from '@witlang/parser';

import { ExpanderError, RuntimeErrorCode } from './errors.js';
import type { MergedNodeDef, ResolvedDocument } from './resolved-ast.js';
import { STYLES, type Cited, type Name, type Source, type Style } from './cite-styles.js';
import { isUse, param, positional, rewrite, text, use, type Item } from './academic-tree.js';

export function formatCitations(children: Item[], resolved: ResolvedDocument, styleName: keyof typeof STYLES): void {
  const style = STYLES[styleName];
  let sources: Map<string, Source> | null = null;
  const cited: Source[] = [];
  rewrite(children, (node) => {
    if (!isCitation(node)) return undefined;
    sources ??= readSources(resolved);
    return [text(style.inText(citesOf(node, sources, cited), param(node, 'narrative') === 'true'), node.loc)];
  });
  rewrite(children, (node) => {
    if (!isUse(node, 'bibliography') || node.body !== null || resolved.definitions.has('bibliography')) return undefined;
    sources ??= readSources(resolved);
    const list = cited.length > 0 ? cited : [...sources.values()];
    return list.length === 0 ? [] : [bibliography(node, list, style)];
  });
}

function isCitation(node: Item): node is NodeUse {
  return isUse(node, 'cite') && node.body === null && positional(node).length > 0 &&
    node.params.some((p) => p.name === null);
}

// `weil, 117; murdoch, 3` — sources separated by `;`, each with its own
// optional locator after the first comma.
function citesOf(cite: NodeUse, sources: Map<string, Source>, cited: Source[]): Cited[] {
  return positional(cite).join(', ').split(';').map((part) => {
    const at = part.indexOf(',');
    const id = (at === -1 ? part : part.slice(0, at)).trim();
    const locator = at === -1 ? undefined : part.slice(at + 1).trim() || undefined;
    const source = sources.get(id);
    if (source === undefined) {
      throw new ExpanderError(RuntimeErrorCode.E_UNKNOWN_SOURCE,
        sources.size === 0 ? `@cite(${id}): no #sources are defined` : `@cite(${id}): no source has id "${id}"`, cite.loc);
    }
    if (!cited.includes(source)) cited.push(source);
    return { source, locator };
  });
}

function bibliography(at: NodeUse, list: Source[], style: Style): NodeUse {
  const sorted = [...list].sort(bySortKey);
  const entries: Item[] = sorted.map((s) => ({ kind: 'paragraph', children: style.entry(s, at.loc), loc: at.loc }));
  const heading = use('h2', {}, [text(style.heading, at.loc)], at.loc, false);
  return use('section', { class: 'wit-bibliography' }, [heading, ...entries], at.loc, false);
}

function bySortKey(a: Source, b: Source): number {
  const key = (s: Source): string =>
    `${s.authors.map((n) => `${n.last} ${n.first}`).join(' ')}\u0000${s.year ?? ''}\u0000${s.title ?? ''}`.toLowerCase();
  return key(a).localeCompare(key(b));
}

// ---------------------------------------------------------------------------
// Reading sources.
// ---------------------------------------------------------------------------

function readSources(resolved: ResolvedDocument): Map<string, Source> {
  const out = new Map<string, Source>();
  for (const record of sourceRecords(resolved)) {
    const s = toSource(record);
    if (s !== null) out.set(s.id, s);
  }
  return out;
}

// Every source: a `#sources` collection (or record), `+#sources` entries,
// and referenced .bib files (which arrive as entries).
function sourceRecords(resolved: ResolvedDocument): RecordNode[] {
  const data = resolved.dataDefs.get('sources')?.value;
  const listed = data?.kind === 'collection' ? data.items.filter((v): v is RecordNode => v.kind === 'record')
    : data?.kind === 'record' ? [data] : [];
  const merged = resolved.definitions.get('sources') as MergedNodeDef | undefined;
  const entries = (merged?.entries ?? []).flatMap((e) => e.body.filter((b): b is RecordNode => b.kind === 'record'));
  return [...listed, ...entries];
}

function toSource(record: RecordNode): Source | null {
  const field = (name: string): string | undefined => {
    const f = record.fields.find((x) => x.key.trim().toLowerCase() === name);
    return f === undefined ? undefined : scalarText(f.value);
  };
  const id = field('id');
  if (id === undefined) return null;
  const s: Source = { id, authors: names(field('author') ?? field('authors') ?? '') };
  for (const key of ['year', 'title', 'publisher', 'place', 'journal', 'volume', 'issue', 'pages', 'doi', 'url'] as const) {
    const v = field(key);
    if (v !== undefined) s[key] = v;
  }
  return s;
}

function scalarText(value: DataValue): string | undefined {
  if (value.kind === 'stringValue') return value.value.trim();
  if (value.kind === 'numberValue') return value.raw ?? String(value.value);
  if (value.kind === 'collection') return value.items.map(scalarText).filter(Boolean).join('; ');
  return undefined;
}

// `Weil, Simone; Murdoch, Iris` — `Last, First`, `;` between authors. A
// name without a comma (an organisation) is kept whole.
function names(written: string): Name[] {
  return written.split(';').map((n) => n.trim()).filter(Boolean).map((n) => {
    const at = n.indexOf(',');
    return at === -1 ? { last: n, first: '' } : { last: n.slice(0, at).trim(), first: n.slice(at + 1).trim() };
  });
}
