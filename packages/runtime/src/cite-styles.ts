// The bundled citation styles, and the step that tells one author's works
// apart before formatting: author-date styles (APA, Chicago) suffix a
// shared year — 1952a, 1952b, by title — and MLA adds a short title to an
// author's citations when the list holds several of their works.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import { APA } from './cite-apa.js';
import { CHICAGO } from './cite-chicago.js';
import { MLA } from './cite-mla.js';
import type { Source, Style } from './cite-common.js';

export type StyleName = 'apa' | 'mla' | 'chicago';

export const STYLES: Record<StyleName, Style> = { apa: APA, mla: MLA, chicago: CHICAGO };

export function disambiguate(list: Source[], style: StyleName): void {
  const byAuthor = groupBy(list, authorKey);
  if (style === 'mla') {
    for (const works of byAuthor.values()) for (const s of works) s.sharedAuthor = works.length > 1;
    return;
  }
  for (const works of groupBy(list, (s) => `${authorKey(s)}\u0000${s.year ?? ''}`).values()) {
    const sorted = [...works].sort((a, b) => (a.title ?? '').localeCompare(b.title ?? ''));
    sorted.forEach((s, i) => { s.yearSuffix = sorted.length > 1 ? String.fromCharCode(97 + i) : undefined; });
  }
}

function authorKey(s: Source): string {
  return s.authors.map((n) => `${n.last}, ${n.first}`).join('; ').toLowerCase();
}

function groupBy(list: Source[], key: (s: Source) => string): Map<string, Source[]> {
  const out = new Map<string, Source[]>();
  for (const s of list) out.set(key(s), [...(out.get(key(s)) ?? []), s]);
  return out;
}
