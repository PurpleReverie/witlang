// MLA 9: `(Weil 117)`, with a short title when the author has several
// works in the list — `(Weil, Gravity 117)` — and Works Cited entries for
// books, articles, chapters, theses, reports and web pages.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import {
  bareLocator, entryType, fullName, inverted, link, sentenceList, shortTitle, stop, surnames, year,
  type Cited, type Name, type Piece, type Source, type Style,
} from './cite-common.js';

function authors(names: Name[]): string {
  if (names.length === 0) return '';
  if (names.length === 1) return inverted(names[0]!);
  if (names.length === 2) return `${inverted(names[0]!)}, and ${fullName(names[1]!)}`;
  return `${inverted(names[0]!)}, et al.`;
}

// A whole work is italic; a part of one (an article, a chapter, a page) is
// in quotation marks.
function workTitle(s: Source, title: string): Piece {
  const t = entryType(s);
  return t === 'article' || t === 'chapter' || t === 'web' ? `“${title}”` : { em: title };
}

function one(c: Cited, narrative: boolean): Piece[] {
  const who = surnames(c.source.authors, 'and', 2);
  const at = c.locator === undefined ? '' : ` ${bareLocator(c.locator)}`;
  const title: Piece[] = c.source.sharedAuthor === true ? [workTitle(c.source, shortTitle(c.source))] : [];
  if (narrative) return [who, ...(title.length + at.length > 0 ? [' (', ...title, at, ')'] : [])];
  return [who, ...(title.length > 0 ? [', ', ...title] : []), at];
}

function inText(cites: Cited[], narrative: boolean): Piece[] {
  const parts = cites.flatMap((c, i) => [...(i > 0 ? ['; '] : []), ...one(c, narrative)]);
  return narrative ? parts : ['(', ...parts, ')'];
}

function editedBy(s: Source): string {
  return s.editors.length === 0 ? '' : `, edited by ${sentenceList(s.editors.map(fullName), 'and')}`;
}

function entry(s: Source): Piece[] {
  const head = `${stop(authors(s.authors))} `;
  const title = s.title ?? '';
  switch (entryType(s)) {
    case 'article': {
      const parts = [s.volume && `vol. ${s.volume}`, s.issue && `no. ${s.issue}`, year(s), s.pages && `pp. ${s.pages}`].filter(Boolean);
      return [head, `“${stop(title)}” `, { em: s.journal ?? '' }, `, ${parts.join(', ')}.`, link(s)];
    }
    case 'chapter': return [head, `“${stop(title)}” `, { em: s.booktitle ?? '' }, editedBy(s),
      s.publisher === undefined ? '' : `, ${s.publisher}`, `, ${year(s)}`, s.pages === undefined ? '' : `, pp. ${s.pages}`, '.', link(s)];
    case 'thesis': return [head, { em: title }, `. ${year(s)}. `, s.school === undefined ? '' : `${s.school}, `, `${s.degree ?? 'PhD'} dissertation.`, link(s)];
    case 'report': return [head, { em: title }, '. ', `${(s.institution ?? s.publisher) === undefined ? '' : `${s.institution ?? s.publisher}, `}${year(s)}.`, link(s)];
    case 'web': return [head, `“${stop(title)}” `, s.site === undefined ? '' : { em: s.site }, `${s.site === undefined ? '' : ', '}${year(s)}${s.url === undefined ? '' : `, ${s.url}`}.`];
    default: return [head, { em: title }, '. ', s.publisher === undefined ? '' : `${s.publisher}, `, `${year(s)}.`, link(s)];
  }
}

export const MLA: Style = { heading: 'Works Cited', inText, entry };
