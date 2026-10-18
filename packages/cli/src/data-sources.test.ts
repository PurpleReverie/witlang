// External data sources: CSV is read quote-aware (C18).

import { describe, expect, it } from 'vitest';

import { parseDelimited } from './data-sources.js';

const csv = (text: string): unknown => parseDelimited(text, ',');

describe('CSV sources', () => {
  it('keeps a quoted comma inside its field', () => {
    expect(csv('name,year\n"Smith, J.",2020\n')).toEqual([{ name: 'Smith, J.', year: '2020' }]);
  });

  it('reads doubled quotes and a quoted line break', () => {
    expect(csv('note\n"said ""hi""\nthen left"\n')).toEqual([{ note: 'said "hi"\nthen left' }]);
  });

  it('accepts CRLF rows', () => {
    expect(csv('a,b\r\n1,2\r\n')).toEqual([{ a: '1', b: '2' }]);
  });
});
