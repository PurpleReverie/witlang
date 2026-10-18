import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { parse } from '@witlang/parser';

import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

import { findTemplate, templateNames, templatesDir } from './template-paths.js';
import { computeAbsPath } from './resolver-files.js';
import { resolve } from './resolver.js';

describe('bundled templates', () => {
  it('maps wit/<name> into the shipped templates folder', () => {
    expect(findTemplate('wit/paper', '/p/main.wit')).toBe(join(templatesDir(), 'paper.wit'));
    expect(computeAbsPath('/p/main.wit', 'wit/paper')).toMatch(/templates\/paper\.wit$/);
  });

  it('leaves ordinary paths alone', () => {
    expect(findTemplate('./wit/paper', '/p/main.wit')).toBeNull();
  });

  it('prefers a project template in .wit/templates, from any folder below it', () => {
    const root = mkdtempSync(join(tmpdir(), 'wit-tpl-'));
    mkdirSync(join(root, '.wit', 'templates'), { recursive: true });
    mkdirSync(join(root, 'chapters', 'one'), { recursive: true });
    writeFileSync(join(root, '.wit', 'templates', 'paper.wit'), '');
    const from = join(root, 'chapters', 'one', 'a.wit');
    expect(findTemplate('wit/paper', from)).toBe(join(root, '.wit', 'templates', 'paper.wit'));
    expect(templateNames(from)).toContain('thesis');
  });

});

describe('the bundled templates', () => {
  it('ships every template the docs name', () => {
    expect(templateNames()).toEqual(
      ['apa', 'article', 'book', 'document', 'letter', 'manuscript', 'mla', 'paper', 'report', 'thesis'],
    );
  });

  it('names the available templates when one is unknown', () => {
    const doc = parse('reference wit/nope\n', '/p/main.wit');
    expect(() => resolve(doc, { rootPath: '/p/main.wit' }))
      .toThrow(/No template wit\/nope — available: apa, article, book/);
  });

  it('defines the same pieces in every template', () => {
    const pieces = (name: string) => [...resolve(parse(`reference wit/${name}\n`, '/p/m.wit'),
      { rootPath: '/p/m.wit' }).definitions.keys()].filter((k) => !k.startsWith('wit_')).sort();
    const shared = pieces('document');
    expect(shared).toContain('abstract');
    for (const name of templateNames()) expect(pieces(name)).toEqual(shared);
  });
});
