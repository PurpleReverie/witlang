// External data sources: CSV is read quote-aware (C18).

import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { makeDataLoader } from './data-sources.js';

function loadCsv(csv: string): unknown {
  const dir = mkdtempSync(join(tmpdir(), 'wit-csv-'));
  writeFileSync(join(dir, 'd.csv'), csv);
  const sources = join(dir, 'wit.sources.json');
  writeFileSync(sources, JSON.stringify({ sources: { d: { run: ['cat', 'd.csv'], format: 'csv' } } }));
  const load = makeDataLoader({ sourcesPath: sources, allowExec: true, cwd: dir });
  return load({ alias: 'd', args: [] } as never);
}

describe('CSV sources', () => {
  it('keeps a quoted comma inside its field', () => {
    expect(loadCsv('name,year\n"Smith, J.",2020\n')).toEqual([{ name: 'Smith, J.', year: '2020' }]);
  });

  it('reads doubled quotes and a quoted line break', () => {
    expect(loadCsv('note\n"said ""hi""\nthen left"\n')).toEqual([{ note: 'said "hi"\nthen left' }]);
  });

  it('accepts CRLF rows', () => {
    expect(loadCsv('a,b\r\n1,2\r\n')).toEqual([{ a: '1', b: '2' }]);
  });
});
