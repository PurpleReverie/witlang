import { describe, expect, it } from 'vitest';
import { parse } from '@witlang/parser';

import { expand } from './expander.js';
import { resolve } from './resolver.js';
import { collectWarnings } from './warnings.js';

function warn(src: string): string[] {
  const resolved = resolve(parse(src, '/p/main.wit'), { rootPath: '/p/main.wit' });
  return collectWarnings(resolved, expand(resolved)).map((w) => `${w.code} ${w.loc.line}`);
}

describe('collectWarnings', () => {
  it('names a field that resolves to nothing', () => {
    expect(warn('#refs: [{ author: Weil }] !!\n\n(each @refs as r)\n(p @r.autor p)\n(end)\n'))
      .toEqual(['W_UNRESOLVED_FIELD 4']);
  });

  it('names a definition nothing uses', () => {
    expect(warn('#note:\nHidden text.\n!!\n\n#used: shown !!\n\nSee @used.\n'))
      .toEqual(['W_UNUSED_DEFINITION 1']);
  });

  it('counts uses inside definitions, conditions and loops', () => {
    expect(warn('#draft: true !!\n#a: A !!\n#b\n@a\nb#\n+#bib: X !!\n\n(if @draft)@b(end)\n(each @bib as e)@e(end)\n'))
      .toEqual([]);
  });

  it('counts a use inside a parameter value', () => {
    expect(warn('#lens: the lens !!\n#badge(tone)\n[::tone::]\nbadge#\n\n@badge(tone: @lens)\n')).toEqual([]);
  });

  it('names a misspelt parameter swallowed into a value', () => {
    expect(warn('@img(src: a.png, bogus: 1)\n')).toEqual(['W_SUSPECT_PARAM 1']);
    expect(warn('@img(src: a.png, alt: Note: a ruler)\n')).toEqual([]);
  });

  it('says nothing when scripts may use a definition', () => {
    expect(warn('#n: x !!\n\n<% lh.data %>\n')).toEqual([]);
  });
});
