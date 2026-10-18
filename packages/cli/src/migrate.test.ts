// `wit migrate`: rewrite Wit 0.2 syntax as 0.3, keeping the meaning.

import { describe, expect, it } from 'vitest';

import { migrate, scanDefs } from './migrate.js';

function run(src: string, extra: string[] = []): string {
  const defs = scanDefs([src, ...extra]);
  return migrate(src, '<test>', { defs }).output;
}

describe('migrate — pipe params', () => {
  it('rewrites a pipe run as parens', () => {
    expect(run('@img |src a.png| |alt A lamp|')).toBe('@img(src: a.png, alt: A lamp)');
  });

  it('reads `k - v`, a flag and a quoted value as 0.2 did', () => {
    expect(run('@x |a - b c| |open!| |note "q, r"| body x@'))
      .toBe('@x(a: b c, open: true, note: q, r) body x@');
  });

  it('keeps pipes on the lines after the open', () => {
    expect(run('@x\n|k v|\nbody\nx@')).toBe('@x(k: v)\nbody\nx@');
  });

  it('names a positional value for a definition without a header', () => {
    expect(run('#hi\nHi ::who::.\nhi#\n\n@hi |Ada|')).toBe('#hi\nHi ::who::.\nhi#\n\n@hi(who: Ada)');
  });

  it('leaves prose pipes alone', () => {
    expect(run('a | b | c')).toBe('a | b | c');
  });

  it('rewrites `key - value` in a record passed as a value', () => {
    expect(run('@x |meta { kind - test, n - 2 }|')).toBe('@x(meta: { kind: test, n: 2 })');
  });

  it('rewrites `key - value` in a record inside parens', () => {
    expect(run('@x(meta: { kind - test })')).toBe('@x(meta: { kind: test })');
  });

  it('joins a multi-word key into one identifier', () => {
    expect(run('@panel |background colour - dark slate| panel@')).toBe('@panel(background_colour: dark slate) panel@');
  });

  it('escapes an unbalanced paren in a value', () => {
    expect(run('@img |alt a) b|')).toBe('@img(alt: a\\) b)');
  });
});

describe('migrate — record and parens calls', () => {
  it('rewrites a `{ … }` call as parens', () => {
    expect(run('@card { title: Beta, status - draft }')).toBe('@card(title: Beta, status: draft)');
  });

  it('keeps a multi-line record call multi-line', () => {
    expect(run('@card {\n  title: Delta\n  status: draft\n}'))
      .toBe('@card(\n  title: Delta\n  status: draft\n)');
  });

  it('adds the colon to a space-separated declared name', () => {
    expect(run('@a(href https://x.org) link a@')).toBe('@a(href: https://x.org) link a@');
  });

  it('names every space-separated attribute of @node', () => {
    expect(run('@node(type callout, tone info) x node@')).toBe('@node(type: callout, tone: info) x node@');
  });

  it('reads `key - value` inside parens', () => {
    expect(run('@panel(background colour - dark slate)')).toBe('@panel(background_colour: dark slate)');
  });

  it('turns a flag inside parens into `name: true`', () => {
    expect(run('@figure(src: a.png, full width!)')).toBe('@figure(src: a.png, full_width: true)');
  });

  it('leaves 0.3 parens untouched', () => {
    const src = '#cite(author, year): ::author:: !!\n\n@cite(Simone Weil, 1952)';
    expect(run(src)).toBe(src);
  });
});

describe('migrate — definitions', () => {
  it('turns a capture list into a header', () => {
    expect(run('#pair ||a, b||\n::a::/::b::\npair#')).toBe('#pair(a, b)\n::a::/::b::\npair#');
    expect(run('#x: ||a|| [::a::] !!')).toBe('#x(a): [::a::] !!');
  });

  it('turns the `...` body slot into ::body::', () => {
    expect(run('#box\n[...]\nbox#')).toBe('#box\n[::body::]\nbox#');
  });

  it('turns `key - value` record fields into `key: value`', () => {
    expect(run('#w: { location - Bag End, year: 2 } !!')).toBe('#w: { location: Bag End, year: 2 } !!');
  });

  it('rewrites a record definition that runs to the end of the file', () => {
    expect(run('#keeper: {\n  name - Aldous Vane\n  years at post - 31\n}')).toBe('#keeper: {\n  name: Aldous Vane\n  years at post: 31\n}');
  });

  it('rewrites fields of nested brace-form records', () => {
    expect(run('#x: { y { z { w - deep } } } !!')).toBe('#x: { y { z { w: deep } } } !!');
  });

  it('names the engine of a raw node', () => {
    expect(run('@@diagram(engine mermaid) a->b diagram@@')).toBe('@@diagram(engine: mermaid) a->b diagram@@');
  });

  it('warns about a record field 0.3 reserves', () => {
    const res = migrate('#a: [ { first: Simone, last - Weil } ] !!', '<t>', { defs: new Map() });
    expect(res.warnings.map((w) => w.message).join()).toMatch(/"last" is reserved/);
  });

  it('turns `equals` into `is`', () => {
    expect(run('(if @w.year equals 2) a (end)')).toBe('(if @w.year is 2) a (end)');
  });
});

describe('migrate — body forms', () => {
  it('turns a form-fill use into parens', () => {
    const def = '#cite\n::author:: (::year::)\ncite#\n\n';
    expect(run(`${def}@cite\n  author: Smith\n  year: 2024\ncite@`))
      .toBe(`${def}@cite(\n  author: Smith\n  year: 2024\n)`);
  });

  it('lifts a scatter value that is emphasis or a node use', () => {
    expect(run('@thing key:*bold* k:@a body-a a@ s:@x(y: 1) thing@')).toBe('@thing(key: *bold*, k: @a body-a a@, s: @x(y: 1)) thing@');
  });

  it('adds scatter params to existing parens', () => {
    expect(run('@thing(mode: fast) key:@a body-a a@ thing@')).toBe('@thing(mode: fast, key: @a body-a a@) thing@');
  });

  it('keeps the last of a repeated scatter key', () => {
    expect(run('@thing mode:a mode:b prose thing@')).toBe('@thing(mode: b) prose thing@');
  });

  it('keeps comment lines and key-shaped continuations in a form-fill body', () => {
    const def = '#cite(author, year) ::author:: (::year::) cite#\n\n';
    expect(run(`${def}@cite\n  ~ first\n  author: Smith\n    year: not a field\n  year: 2024\ncite@`))
      .toBe(`${def}@cite(\n  ~ first\n  author: Smith\n    year: not a field\n  year: 2024\n)`);
  });

  it('lifts colon-scatter params', () => {
    expect(run('@card title:Kappa status:draft card@')).toBe('@card(title: Kappa, status: draft) card@');
  });

  it('folds mid-body pipes into the params, last value winning, as 0.2 read them', () => {
    const res = migrate('@scene(mood: calm)\nCalm.\n|mood tense|\nStorm.\nscene@', '<t>', { defs: new Map() });
    expect(res.output).toBe('@scene(mood: tense)\nCalm.\nStorm.\nscene@');
    expect(res.warnings.map((w) => w.message).join()).toMatch(/mid-body/);
  });
});

describe('migrate — 0.2 names', () => {
  it('renames a capture called body, which 0.3 reserves', () => {
    expect(run('#post ||body|| [::body::] post#\n\n@post |body Hi|'))
      .toBe('#post(body_text) [::body_text::] post#\n\n@post(body_text: Hi)');
  });

  it('warns when a form-fill value spans paragraphs', () => {
    const src = '#post ||text|| ::text:: post#\n\n@post\n  text:\n    One.\n\n    Two.\npost@';
    const res = migrate(src, '<t>', { defs: scanDefs([src]) });
    expect(res.warnings.map((w) => w.message).join()).toMatch(/spanning paragraphs/);
  });

  it('keeps an identifier with colons as prose', () => {
    expect(run('@code file:line:col: CODE code@')).toBe('@code file:line:col: CODE code@');
  });
});
