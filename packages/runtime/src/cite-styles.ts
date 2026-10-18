// Citation styles: APA 7, MLA 9 and Chicago author-date. Each gives the
// in-text form — `(Weil, 1952, p. 117)`, `(Weil 117)`, `(Weil 1952, 117)` —
// and a reference-list entry for books and journal articles. Small, hand-
// written formatters; titles are used as written (no case changes).
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import type { Inline, Loc } from '@witlang/parser';

export interface Name { last: string; first: string }

export interface Source {
  id: string;
  authors: Name[];
  year?: string;
  title?: string;
  publisher?: string;
  place?: string;
  journal?: string;
  volume?: string;
  issue?: string;
  pages?: string;
  doi?: string;
  url?: string;
}

export interface Cited { source: Source; locator?: string }

export interface Style {
  heading: string;
  inText(cites: Cited[], narrative: boolean): string;
  entry(source: Source, loc: Loc): Inline[];
}

// ---------------------------------------------------------------------------
// Shared pieces.
// ---------------------------------------------------------------------------

type Piece = string | { em: string };

function pieces(parts: Piece[], loc: Loc): Inline[] {
  return parts.filter((p) => p !== '').map((p) => (typeof p === 'string'
    ? { kind: 'text', value: p, loc }
    : { kind: 'italic', children: [{ kind: 'text', value: p.em, loc }], loc }) as Inline);
}

function year(s: Source): string {
  return s.year ?? 'n.d.';
}

function link(s: Source): string {
  if (s.doi !== undefined) return ` https://doi.org/${s.doi.replace(/^https?:\/\/doi\.org\//, '')}`;
  return s.url !== undefined ? ` ${s.url}` : '';
}

function stop(s: string): string {
  return /[.?!]$/.test(s) ? s : `${s}.`;
}

function fullName(n: Name): string {
  return n.first === '' ? n.last : `${n.first} ${n.last}`;
}

function inverted(n: Name): string {
  return n.first === '' ? n.last : `${n.last}, ${n.first}`;
}

function etAl(authors: Name[], two: string, max: number, list: (ns: string[]) => string): string {
  const lasts = authors.map((a) => a.last);
  if (lasts.length === 0) return '';
  if (lasts.length === 1) return lasts[0]!;
  if (lasts.length === 2) return `${lasts[0]} ${two} ${lasts[1]}`;
  return lasts.length > max ? `${lasts[0]} et al.` : list(lasts);
}

function sentenceList(names: string[], and: string): string {
  return `${names.slice(0, -1).join(', ')}, ${and} ${names[names.length - 1]}`;
}

// ---------------------------------------------------------------------------
// APA 7.
// ---------------------------------------------------------------------------

function initials(first: string): string {
  return first.split(/\s+/).filter(Boolean)
    .map((w) => w.split('-').map((p) => `${p.charAt(0)}.`).join('-')).join(' ');
}

function apaNames(authors: Name[]): string {
  const names = authors.map((n) => (n.first === '' ? n.last : `${n.last}, ${initials(n.first)}`));
  if (names.length <= 1) return names[0] ?? '';
  if (names.length === 2) return `${names[0]}, & ${names[1]}`;
  return `${names.slice(0, -1).join(', ')}, & ${names[names.length - 1]}`;
}

function apaLocator(locator: string): string {
  if (/^\d+$/.test(locator)) return `p. ${locator}`;
  return /^\d+\s*[–-]\s*\d+$/.test(locator) ? `pp. ${locator}` : locator;
}

const APA: Style = {
  heading: 'References',
  inText(cites, narrative) {
    const one = (c: Cited, n: boolean): string => {
      const who = etAl(c.source.authors, n ? 'and' : '&', 2, () => ''); // "and" in running text
      const loc = c.locator === undefined ? '' : `, ${apaLocator(c.locator)}`;
      return n ? `${who} (${year(c.source)}${loc})` : `${who}, ${year(c.source)}${loc}`;
    };
    return narrative ? cites.map((c) => one(c, true)).join('; ') : `(${cites.map((c) => one(c, false)).join('; ')})`;
  },
  entry(s, loc) {
    const head = `${stop(apaNames(s.authors))} (${year(s)}). `;
    if (s.journal === undefined) return pieces([head, { em: s.title ?? '' }, '.', s.publisher === undefined ? '' : ` ${stop(s.publisher)}`, link(s)], loc);
    const vol: Piece[] = s.volume === undefined ? [] : [', ', { em: s.volume }, s.issue === undefined ? '' : `(${s.issue})`];
    return pieces([head, stop(s.title ?? ''), ' ', { em: s.journal }, ...vol, s.pages === undefined ? '' : `, ${s.pages}`, '.', link(s)], loc);
  },
};

// ---------------------------------------------------------------------------
// MLA 9.
// ---------------------------------------------------------------------------

function mlaNames(authors: Name[]): string {
  if (authors.length === 0) return '';
  if (authors.length === 1) return inverted(authors[0]!);
  if (authors.length === 2) return `${inverted(authors[0]!)}, and ${fullName(authors[1]!)}`;
  return `${inverted(authors[0]!)}, et al.`;
}

const MLA: Style = {
  heading: 'Works Cited',
  inText(cites, narrative) {
    const one = (c: Cited): string => {
      const who = etAl(c.source.authors, 'and', 2, () => '');
      return c.locator === undefined ? who : `${who} ${c.locator.replace(/^pp?\.\s*/, '')}`;
    };
    if (narrative) return cites.map((c) => etAl(c.source.authors, 'and', 2, () => '') + (c.locator === undefined ? '' : ` (${c.locator})`)).join('; ');
    return `(${cites.map(one).join('; ')})`;
  },
  entry(s, loc) {
    const head = `${stop(mlaNames(s.authors))} `;
    if (s.journal === undefined) {
      return pieces([head, { em: s.title ?? '' }, '. ', s.publisher === undefined ? '' : `${s.publisher}, `, `${year(s)}.`, link(s)], loc);
    }
    const parts = [s.volume && `vol. ${s.volume}`, s.issue && `no. ${s.issue}`, year(s), s.pages && `pp. ${s.pages}`].filter(Boolean);
    return pieces([head, `“${stop(s.title ?? '')}” `, { em: s.journal }, `, ${parts.join(', ')}.`, link(s)], loc);
  },
};

// ---------------------------------------------------------------------------
// Chicago author-date (17th).
// ---------------------------------------------------------------------------

function chicagoNames(authors: Name[]): string {
  if (authors.length === 0) return '';
  if (authors.length === 1) return inverted(authors[0]!);
  const rest = authors.slice(1).map(fullName);
  return sentenceList([inverted(authors[0]!), ...rest], 'and').replace(/^([^,]+, [^,]+), and/, '$1, and');
}

const CHICAGO: Style = {
  heading: 'References',
  inText(cites, narrative) {
    const who = (c: Cited): string => etAl(c.source.authors, 'and', 3, (ls) => sentenceList(ls, 'and'));
    const when = (c: Cited): string => `${year(c.source)}${c.locator === undefined ? '' : `, ${c.locator.replace(/^pp?\.\s*/, '')}`}`;
    if (narrative) return cites.map((c) => `${who(c)} (${when(c)})`).join('; ');
    return `(${cites.map((c) => `${who(c)} ${when(c)}`).join('; ')})`;
  },
  entry(s, loc) {
    const head = `${stop(chicagoNames(s.authors))} ${year(s)}. `;
    if (s.journal === undefined) {
      const pub = s.publisher === undefined ? '' : stop(s.place === undefined ? s.publisher : `${s.place}: ${s.publisher}`);
      return pieces([head, { em: s.title ?? '' }, '.', pub === '' ? '' : ` ${pub}`, link(s)], loc);
    }
    const vol = `${s.volume ?? ''}${s.issue === undefined ? '' : ` (${s.issue})`}${s.pages === undefined ? '' : `: ${s.pages}`}`;
    return pieces([head, `“${stop(s.title ?? '')}” `, { em: s.journal }, vol === '' ? '.' : ` ${vol}.`, link(s)], loc);
  },
};

export const STYLES: Record<'apa' | 'mla' | 'chicago', Style> = { apa: APA, mla: MLA, chicago: CHICAGO };
