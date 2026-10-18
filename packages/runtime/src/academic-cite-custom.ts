// A house citation style as a library. A template or project defines
//
//   #wit_reference(author, year, title, journal, publisher)
//   ::author:: (::year::). _::title::_.(if ::journal::) ::journal::.(end)
//   wit_reference#
//
// and every `@bibliography` entry is that definition, given the source's
// fields. `#wit_citation(surnames, year, locator)` does the same for one
// source in an in-text citation; several are joined with `; `, and the
// whole is put in parentheses unless it is narrative. A definition takes
// the fields its header names — any of: id, type, author, editor,
// surnames, year, title, short, publisher, place, journal, booktitle,
// volume, issue, pages, school, degree, institution, number, site, doi,
// url, locator, narrative. A field the source lacks is empty. Values are
// literal text.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import type { Block, Inline, Loc, NodeDef, NodeUse, Param } from '@witlang/parser';

import type { ResolvedDocument } from './resolved-ast.js';
import { fullName, surnames, year, type Cited, type Name, type Source } from './cite-common.js';

export type ExpandBlocks = (blocks: Block[]) => Block[];

export function customEntry(s: Source, loc: Loc, resolved: ResolvedDocument, expand: ExpandBlocks): Inline[] | null {
  const def = resolved.definitions.get('wit_reference');
  return def === undefined ? null : call(def, fields(s, undefined, false), loc, expand);
}

export function customCitation(
  cites: Cited[], narrative: boolean, loc: Loc, resolved: ResolvedDocument, expand: ExpandBlocks,
): Inline[] | null {
  const def = resolved.definitions.get('wit_citation');
  if (def === undefined) return null;
  const parts = cites.flatMap((c, i) => [
    ...(i > 0 ? [text('; ', loc)] : []), ...call(def, fields(c.source, c.locator, narrative), loc, expand),
  ]);
  return narrative ? parts : [text('(', loc), ...parts, text(')', loc)];
}

function fields(s: Source, locator: string | undefined, narrative: boolean): Map<string, string> {
  const out = new Map<string, string>(Object.entries({
    id: s.id, author: nameList(s.authors), editor: nameList(s.editors),
    surnames: surnames(s.authors, 'and', 2), year: year(s), locator: locator ?? '',
    narrative: narrative ? 'true' : '',
  }));
  for (const key of ['type', 'title', 'short', 'publisher', 'place', 'journal', 'booktitle', 'volume', 'issue',
    'pages', 'school', 'degree', 'institution', 'number', 'site', 'doi', 'url'] as const) {
    out.set(key, s[key] ?? '');
  }
  return out;
}

function nameList(names: Name[]): string {
  return names.map((n) => (n.first === '' ? n.last : `${n.last}, ${n.first}`)).join('; ') ||
    names.map(fullName).join('; ');
}

// Expand `@name(field: value, …)` for the fields the header declares.
function call(def: NodeDef, values: Map<string, string>, loc: Loc, expand: ExpandBlocks): Inline[] {
  const declared = def.header?.map((h) => h.name) ?? def.captures;
  const params: Param[] = declared.map((name) => ({ name, value: literal(values.get(name) ?? ''), loc }));
  const use: NodeUse = {
    kind: 'nodeUse', name: def.name, params, paramsSource: 'parens', body: null, inline: true, closeStyle: 'parens', loc,
  };
  const out = expand([{ kind: 'paragraph', children: [use], loc }]);
  return out.flatMap((b) => (b.kind === 'paragraph' ? b.children : []));
}

// Escaped once, as a `literal` parameter is, so no value is read as Wit.
function literal(value: string): string {
  return value.replace(/[!-+\-/;-@[-`{-~]/g, '\\$&');
}

function text(value: string, loc: Loc): Inline {
  return { kind: 'text', value, loc };
}
