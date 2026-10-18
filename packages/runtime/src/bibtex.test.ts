import { describe, expect, it } from 'vitest';

import { bibtexDocument } from './bibtex.js';

function fields(src: string): Record<string, string>[] {
  return bibtexDocument(src, '/p/refs.bib').children.map((d) => {
    const record = (d as { body: { fields: { key: string; value: { value: string } }[] }[] }).body[0]!;
    return Object.fromEntries(record.fields.map((f) => [f.key, f.value.value]));
  });
}

describe('bibtexDocument', () => {
  it('reads macros, # joins, accents and parenthesised entries', () => {
    const [e] = fields('@string{pub = "Penguin"}\n@book(berger, author = {John Berger and G{\\"o}del, Kurt}, title = "Ways " # "of Seeing", publisher = pub, year = 1972)');
    expect(e).toEqual({ id: 'berger', author: 'Berger, John; Gödel, Kurt', title: 'Ways of Seeing', publisher: 'Penguin', year: '1972' });
  });

  it('uses the editor when there is no author, and skips comments', () => {
    const list = fields('@comment{x}\n@collection{c, editor = {Ann Lee}, title = {Lamps}}');
    expect(list).toEqual([{ id: 'c', author: 'Lee, Ann', editor: 'Lee, Ann', title: 'Lamps' }]);
  });

  it('keeps an unknown field out and an empty file empty', () => {
    expect(fields('@misc{m, note = {x}, title = {T}}')).toEqual([{ id: 'm', title: 'T' }]);
    expect(fields('')).toEqual([]);
  });
});
