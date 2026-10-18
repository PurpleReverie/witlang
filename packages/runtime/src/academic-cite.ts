// Citations. Sources are records with an `id`, in a `#sources` collection,
// as `+#sources: { … } !!` entries (one per chapter file, say), or from a
// referenced .bib file — all of them count:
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
// A house style is a library, not a change to Wit: a template or project
// that defines `#wit_reference(…)` or `#wit_citation(…)` formats entries or
// in-text citations itself (academic-cite-custom.ts).
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import type { DataValue, Inline, NodeUse, Record as RecordNode } from '@witlang/parser';

import { ExpanderError, RuntimeErrorCode } from './errors.js';
import type { MergedNodeDef, ResolvedDocument } from './resolved-ast.js';
import { toInlines, type Cited, type Name, type Source, type Style } from './cite-common.js';
import { disambiguate, STYLES, type StyleName } from './cite-styles.js';
import { customCitation, customEntry, type ExpandBlocks } from './academic-cite-custom.js';
import { isUse, param, positional, rewrite, text, use, type Item } from './academic-tree.js';

interface Context {
  resolved: ResolvedDocument;
  style: Style;
  expand: ExpandBlocks;
}

export function formatCitations(
  children: Item[], resolved: ResolvedDocument, styleName: StyleName, expand: ExpandBlocks,
): void {
  const ctx: Context = { resolved, style: STYLES[styleName], expand };
  let sources: Map<string, Source> | null = null;
  const cited: Source[] = [];
  const found = new Map<NodeUse, Cited[]>();
  rewrite(children, (node) => {
    if (isCitation(node)) found.set(node, citesOf(node, (sources ??= readSources(resolved)), cited));
    return undefined;
  });
  const hasList = hasBibliography(children, resolved);
  const list = cited.length > 0 || !hasList ? cited : [...(sources ??= readSources(resolved)).values()];
  disambiguate(list, styleName);
  rewrite(children, (node) => (isCitation(node) ? inText(node, found.get(node) ?? [], ctx) : undefined));
  if (hasList) rewrite(children, (node) => (isBibliography(node, resolved) ? bibliography(node, list, ctx) : undefined));
}

function isCitation(node: Item): node is NodeUse {
  return isUse(node, 'cite') && node.body === null && node.params.some((p) => p.name === null);
}

function isBibliography(node: Item, resolved: ResolvedDocument): node is NodeUse {
  return isUse(node, 'bibliography') && node.body === null && !resolved.definitions.has('bibliography');
}

function hasBibliography(children: Item[], resolved: ResolvedDocument): boolean {
  let found = false;
  rewrite(children, (node) => { if (isBibliography(node, resolved)) found = true; return undefined; });
  return found;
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

function inText(cite: NodeUse, cites: Cited[], ctx: Context): Item[] {
  const narrative = param(cite, 'narrative') === 'true';
  const custom = customCitation(cites, narrative, cite.loc, ctx.resolved, ctx.expand);
  return custom ?? toInlines(ctx.style.inText(cites, narrative), cite.loc);
}

function bibliography(at: NodeUse, list: Source[], ctx: Context): Item[] {
  if (list.length === 0) return [];
  const entries: Item[] = [...list].sort(bySortKey).map((s) => {
    const body: Inline[] = customEntry(s, at.loc, ctx.resolved, ctx.expand) ?? toInlines(ctx.style.entry(s), at.loc);
    return { kind: 'paragraph', children: body, loc: at.loc } as Item;
  });
  const heading = use('h2', {}, [text(referencesHeading(ctx), at.loc)], at.loc, false);
  return [use('section', { class: 'wit-bibliography' }, [heading, ...entries], at.loc, false)];
}

function referencesHeading(ctx: Context): string {
  const label = ctx.resolved.dataDefs.get('wit_labels')?.value;
  const field = label?.kind === 'record' ? label.fields.find((f) => f.key.trim().toLowerCase() === 'references') : undefined;
  return field?.value.kind === 'stringValue' ? field.value.value.trim() : ctx.style.heading;
}

function bySortKey(a: Source, b: Source): number {
  const key = (s: Source): string =>
    `${s.authors.map((n) => `${n.last} ${n.first}`).join(' ')}\u0000${s.year ?? ''}${s.yearSuffix ?? ''}\u0000${s.title ?? ''}`.toLowerCase();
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

const TEXT_FIELDS = [
  'type', 'year', 'title', 'short', 'publisher', 'place', 'journal', 'booktitle', 'volume', 'issue',
  'pages', 'school', 'degree', 'institution', 'number', 'site', 'doi', 'url',
] as const;

function toSource(record: RecordNode): Source | null {
  const field = (name: string): string | undefined => {
    const f = record.fields.find((x) => x.key.trim().toLowerCase() === name);
    return f === undefined ? undefined : scalarText(f.value);
  };
  const id = field('id');
  if (id === undefined) return null;
  const s: Source = { id, authors: names(field('author') ?? field('authors') ?? ''), editors: names(field('editor') ?? '') };
  for (const key of TEXT_FIELDS) {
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
