// Shared pieces of the citation styles (cite-apa.ts, cite-mla.ts,
// cite-chicago.ts): the source model, its entry type, names, and the
// small text builders. Titles are used as written (no case changes).
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import type { Inline, Loc } from '@witlang/parser';

export interface Name { last: string; first: string }

export interface Source {
  id: string;
  type?: string;
  authors: Name[];
  editors: Name[];
  year?: string;
  title?: string;
  short?: string;
  publisher?: string;
  place?: string;
  journal?: string;
  booktitle?: string;
  volume?: string;
  issue?: string;
  pages?: string;
  school?: string;
  degree?: string;
  institution?: string;
  number?: string;
  site?: string;
  doi?: string;
  url?: string;
  // Set before formatting (cite-styles.ts):
  yearSuffix?: string;   // 1952a, 1952b — one author, one year, several works
  sharedAuthor?: boolean; // the author has several works in the list (MLA)
}

export interface Cited { source: Source; locator?: string }

export type Piece = string | { em: string };

export interface Style {
  heading: string;
  inText(cites: Cited[], narrative: boolean): Piece[];
  entry(source: Source): Piece[];
}

export type EntryType = 'book' | 'article' | 'chapter' | 'thesis' | 'report' | 'web';

// The kind of work: `type:` when written, else read from its fields.
export function entryType(s: Source): EntryType {
  const t = s.type?.toLowerCase();
  if (t === 'book' || t === 'article' || t === 'chapter' || t === 'thesis' || t === 'report' || t === 'web') return t;
  if (s.journal !== undefined) return 'article';
  if (s.booktitle !== undefined) return 'chapter';
  if (s.school !== undefined) return 'thesis';
  if (s.institution !== undefined) return 'report';
  if (s.url !== undefined && s.publisher === undefined) return 'web';
  return 'book';
}

export function toInlines(parts: Piece[], loc: Loc): Inline[] {
  return parts.filter((p) => p !== '').map((p) => (typeof p === 'string'
    ? { kind: 'text', value: p, loc }
    : { kind: 'italic', children: [{ kind: 'text', value: p.em, loc }], loc }) as Inline);
}

export function year(s: Source): string {
  return `${s.year ?? 'n.d.'}${s.yearSuffix ?? ''}`;
}

export function link(s: Source): string {
  if (s.doi !== undefined) return ` https://doi.org/${s.doi.replace(/^https?:\/\/doi\.org\//, '')}`;
  return s.url !== undefined ? ` ${s.url}` : '';
}

export function stop(s: string): string {
  return /[.?!]$/.test(s) ? s : `${s}.`;
}

export function fullName(n: Name): string {
  return n.first === '' ? n.last : `${n.first} ${n.last}`;
}

export function inverted(n: Name): string {
  return n.first === '' ? n.last : `${n.last}, ${n.first}`;
}

// Surnames for an in-text citation: one, two joined by `two`, and `et al.`
// beyond `max`; `list` writes those up to `max`.
export function surnames(authors: Name[], two: string, max: number, list?: (ns: string[]) => string): string {
  const lasts = authors.map((a) => a.last);
  if (lasts.length === 0) return '';
  if (lasts.length === 1) return lasts[0]!;
  if (lasts.length === 2) return `${lasts[0]} ${two} ${lasts[1]}`;
  return lasts.length > max || list === undefined ? `${lasts[0]} et al.` : list(lasts);
}

export function sentenceList(names: string[], and: string): string {
  if (names.length === 2) return `${names[0]} ${and} ${names[1]}`;
  return `${names.slice(0, -1).join(', ')}, ${and} ${names[names.length - 1]}`;
}

// MLA's short title: `short:` when written, else the title up to a colon.
export function shortTitle(s: Source): string {
  return s.short ?? (s.title ?? '').split(':')[0]!.trim();
}

// A locator as written, without a leading `p.` / `pp.` (MLA, Chicago).
export function bareLocator(locator: string): string {
  return locator.replace(/^pp?\.\s*/, '');
}
