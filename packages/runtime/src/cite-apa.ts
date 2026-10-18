// APA 7: `(Weil, 1952, p. 117)`, `Weil (1952)`, and reference entries for
// books, articles, chapters, theses, reports and web pages.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import {
  entryType, link, stop, surnames, year, type Cited, type Name, type Piece, type Source, type Style,
} from './cite-common.js';

function initials(first: string): string {
  return first.split(/\s+/).filter(Boolean)
    .map((w) => w.split('-').map((p) => `${p.charAt(0)}.`).join('-')).join(' ');
}

function ampersandList(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  if (names.length === 2) return `${names[0]}, & ${names[1]}`;
  return `${names.slice(0, -1).join(', ')}, & ${names[names.length - 1]}`;
}

// Reference-list authors: `Weil, S.`, `Berger, J., & Blomberg, S.`.
function authors(names: Name[]): string {
  return ampersandList(names.map((n) => (n.first === '' ? n.last : `${n.last}, ${initials(n.first)}`)));
}

// Editors in a chapter entry: `M. Cole & T. Hart (Eds.)`.
function editors(names: Name[]): string {
  const written = names.map((n) => (n.first === '' ? n.last : `${initials(n.first)} ${n.last}`));
  const list = written.length === 2 ? `${written[0]} & ${written[1]}` : ampersandList(written);
  return `${list} (${names.length === 1 ? 'Ed.' : 'Eds.'}), `;
}

function locator(written: string): string {
  if (/^\d+$/.test(written)) return `p. ${written}`;
  return /^\d+\s*[–-]\s*\d+$/.test(written) ? `pp. ${written}` : written;
}

function inText(cites: Cited[], narrative: boolean): Piece[] {
  const one = (c: Cited): string => {
    const who = surnames(c.source.authors, narrative ? 'and' : '&', 2); // "and" in running text
    const at = c.locator === undefined ? '' : `, ${locator(c.locator)}`;
    return narrative ? `${who} (${year(c.source)}${at})` : `${who}, ${year(c.source)}${at}`;
  };
  const all = cites.map(one).join('; ');
  return [narrative ? all : `(${all})`];
}

function degree(s: Source): string {
  if (s.degree === undefined) return 'Doctoral dissertation';
  return /master/i.test(s.degree) ? "Master's thesis" : 'Doctoral dissertation';
}

function after(value: string | undefined): string {
  return value === undefined ? '' : ` ${stop(value)}`;
}

function entry(s: Source): Piece[] {
  const head = `${stop(authors(s.authors))} (${year(s)}). `;
  const title: Piece = { em: s.title ?? '' };
  switch (entryType(s)) {
    case 'article': return [head, stop(s.title ?? ''), ' ', { em: s.journal ?? '' }, ...volume(s), s.pages === undefined ? '' : `, ${s.pages}`, '.', link(s)];
    case 'chapter': return [head, stop(s.title ?? ''), ' In ', s.editors.length === 0 ? '' : editors(s.editors), { em: s.booktitle ?? '' },
      s.pages === undefined ? '' : ` (pp. ${s.pages})`, '.', after(s.publisher), link(s)];
    case 'thesis': return [head, title, ` [${degree(s)}${s.school === undefined ? '' : `, ${s.school}`}].`, link(s)];
    case 'report': return [head, title, s.number === undefined ? '' : ` (Report No. ${s.number})`, '.', after(s.institution ?? s.publisher), link(s)];
    case 'web': return [head, title, '.', after(s.site), link(s)];
    default: return [head, title, '.', after(s.publisher), link(s)];
  }
}

function volume(s: Source): Piece[] {
  return s.volume === undefined ? [] : [', ', { em: s.volume }, s.issue === undefined ? '' : `(${s.issue})`];
}

export const APA: Style = { heading: 'References', inText, entry };
