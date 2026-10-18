// Chicago author-date (17th): `(Weil 1952, 117)`, `Weil (1952)`, and
// reference entries for books, articles, chapters, theses, reports and web
// pages.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import {
  bareLocator, entryType, fullName, inverted, link, sentenceList, stop, surnames, year,
  type Cited, type Name, type Piece, type Source, type Style,
} from './cite-common.js';

function authors(names: Name[]): string {
  if (names.length === 0) return '';
  if (names.length === 1) return inverted(names[0]!);
  return sentenceList([inverted(names[0]!), ...names.slice(1).map(fullName)], 'and')
    .replace(/^([^,]+, [^,]+) and /, '$1, and ');
}

function inText(cites: Cited[], narrative: boolean): Piece[] {
  const who = (c: Cited): string => surnames(c.source.authors, 'and', 3, (ls) => sentenceList(ls, 'and'));
  const when = (c: Cited): string => `${year(c.source)}${c.locator === undefined ? '' : `, ${bareLocator(c.locator)}`}`;
  if (narrative) return [cites.map((c) => `${who(c)} (${when(c)})`).join('; ')];
  return [`(${cites.map((c) => `${who(c)} ${when(c)}`).join('; ')})`];
}

function publisher(s: Source, name: string | undefined): string {
  if (name === undefined) return '';
  return ` ${stop(s.place === undefined ? name : `${s.place}: ${name}`)}`;
}

function editedBy(s: Source): string {
  return s.editors.length === 0 ? '' : `, edited by ${sentenceList(s.editors.map(fullName), 'and')}`;
}

function entry(s: Source): Piece[] {
  const head = `${stop(authors(s.authors))} ${year(s)}. `;
  const quoted = `“${stop(s.title ?? '')}”`;
  switch (entryType(s)) {
    case 'article': {
      const vol = `${s.volume ?? ''}${s.issue === undefined ? '' : ` (${s.issue})`}${s.pages === undefined ? '' : `: ${s.pages}`}`;
      return [head, `${quoted} `, { em: s.journal ?? '' }, vol === '' ? '.' : ` ${vol}.`, link(s)];
    }
    case 'chapter': return [head, `${quoted} In `, { em: s.booktitle ?? '' }, editedBy(s),
      s.pages === undefined ? '' : `, ${s.pages}`, '.', publisher(s, s.publisher), link(s)];
    case 'thesis': return [head, `${quoted} `, /master/i.test(s.degree ?? '') ? "Master's thesis" : 'PhD diss.',
      s.school === undefined ? '' : `, ${s.school}`, '.', link(s)];
    case 'report': return [head, { em: s.title ?? '' }, '.', s.number === undefined ? '' : ` Report ${s.number}.`,
      publisher(s, s.institution ?? s.publisher), link(s)];
    case 'web': return [head, quoted, s.site === undefined ? '' : ` ${stop(s.site)}`, s.url === undefined ? '' : ` ${s.url}.`];
    default: return [head, { em: s.title ?? '' }, '.', publisher(s, s.publisher), link(s)];
  }
}

export const CHICAGO: Style = { heading: 'References', inText, entry };
