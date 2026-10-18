import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { parse } from '@witlang/parser';

import { bundledTemplate, templateNames, templatesDir } from './template-paths.js';
import { computeAbsPath } from './resolver-files.js';
import { resolve } from './resolver.js';

describe('bundled templates', () => {
  it('maps wit/<name> into the shipped templates folder', () => {
    expect(bundledTemplate('wit/paper')).toBe(join(templatesDir(), 'paper.wit'));
    expect(computeAbsPath('/p/main.wit', 'wit/paper')).toMatch(/templates\/paper\.wit$/);
  });

  it('leaves ordinary paths alone', () => {
    expect(bundledTemplate('./wit/paper')).toBeNull();
  });

});

describe('the bundled templates', () => {
  it('ships every template the docs name', () => {
    expect(templateNames()).toEqual(
      ['article', 'book', 'document', 'letter', 'manuscript', 'paper', 'report', 'thesis'],
    );
  });

  it('names the available templates when one is unknown', () => {
    const doc = parse('reference wit/nope\n', '/p/main.wit');
    expect(() => resolve(doc, { rootPath: '/p/main.wit' }))
      .toThrow(/No bundled template wit\/nope — available: article, book/);
  });

  it('defines the same pieces in every template', () => {
    const pieces = (name: string) => [...resolve(parse(`reference wit/${name}\n`, '/p/m.wit'),
      { rootPath: '/p/m.wit' }).definitions.keys()].sort();
    const shared = pieces('document');
    expect(shared).toContain('abstract');
    for (const name of templateNames()) expect(pieces(name)).toEqual(shared);
  });
});
