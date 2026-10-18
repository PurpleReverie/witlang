// Prose safety — ordinary prose must survive verbatim (BUG_AUDIT.md A1–A8).
//
// Structural markers (`name@`, `C#`, `!!`, `...`, `(if`, `|`) that appear
// where no construct can use them used to be swallowed: the text vanished
// or the paragraph split, silently. They now render as the literal text.

import { describe, expect, it } from 'vitest';
import { parse } from '@witlang/parser';
import { resolve, expand } from '@witlang/runtime';
import { renderHtml } from './render.js';

function html(src: string): string {
  const expanded = expand(resolve(parse(src, 't.wit')));
  return renderHtml(expanded, { fragment: true } as never);
}

function onePara(src: string): string {
  const out = html(src);
  const paras = out.match(/<p>[\s\S]*?<\/p>/g) ?? [];
  expect(paras, out).toHaveLength(1);
  return paras[0];
}

describe('stray closers stay literal (A8)', () => {
  it('keeps email addresses', () => {
    expect(onePara('Contact jane.doe@uni.edu today.\n'))
      .toContain('jane.doe@uni.edu today.');
  });

  it('keeps C# and F#', () => {
    expect(onePara('We used C# and F# here.\n')).toContain('C# and F# here.');
  });

  it('keeps URL fragments', () => {
    expect(onePara('See https://x.org/docs#intro for more.\n'))
      .toContain('docs#intro for more.');
  });

  it('keeps a hashtag that is not a definition', () => {
    expect(onePara('Movements such as #MeToo spread online.\n'))
      .toContain('#MeToo spread online.');
  });
});

describe('`!!` outside a value-block stays literal (A3)', () => {
  it('keeps `!!` in prose', () => {
    expect(onePara('The result was surprising!! Really.\n'))
      .toContain('surprising!! Really.');
  });

  it('keeps `!!` inside a block-form def body', () => {
    const out = html('#intro\nIt worked!! Really.\nintro#\n\n@intro\n');
    expect(out).toContain('It worked!! Really.');
  });

  it('still closes a single-line def', () => {
    expect(html('#d: hello !!\n\n@d\n')).toContain('hello');
  });
});

describe('`...` outside a def stays literal (A2)', () => {
  it('keeps an elided quotation', () => {
    expect(onePara('"the data [...] were incomplete"\n'))
      .toContain('[...] were');
  });

  it('keeps a spaced ellipsis', () => {
    expect(onePara('It goes on ... and on.\n')).toContain('on ... and');
  });

  it('still marks the body slot inside a def', () => {
    const out = html('#w\n[::body::]\nw#\n\n@w filled w@\n');
    expect(out).toContain('filled');
    expect(out).not.toContain('...');
  });
});

describe('statement keywords in prose stay literal (A1)', () => {
  it('keeps "(if any)"', () => {
    expect(onePara('Report all effects (if any) in the table.\n'))
      .toContain('effects (if any) in');
  });

  it('keeps "(each of whom ...)"', () => {
    expect(onePara('Participants (each of whom consented) were paid.\n'))
      .toContain('(each of whom consented) were');
  });

  it('keeps "(end)" and "(else)" when no statement is open', () => {
    expect(onePara('The (end) and the (else) case.\n'))
      .toContain('The (end) and the (else) case.');
  });

  it('still runs a real conditional', () => {
    const out = html('#c: { on: true } !!\n\n(if @c.on)\nYES\n(else)\nNO\n(end)\n');
    expect(out).toContain('YES');
    expect(out).not.toContain('NO');
  });
});

describe('a line starting with "reference" stays prose (A5)', () => {
  it('keeps a wrapped line', () => {
    expect(onePara('In this chapter we make\nreference to earlier work by Smith.\n'))
      .toContain('reference to earlier work by Smith.');
  });

  it('keeps a paragraph that opens with the word', () => {
    expect(onePara('reference implementations vary.\n'))
      .toContain('reference implementations vary.');
  });

  it('still reads a path-like directive', () => {
    const doc = parse('reference ./ch/one.wit\nreference two.wit\n', 't.wit');
    expect(doc.children.map((b) => b.kind)).toEqual(['reference', 'reference']);
  });
});

describe('"Label: text" lines stay prose (A6)', () => {
  it('keeps an interview transcript', () => {
    const out = html('@blockquote\nInterviewer: How was it?\nP12: Honestly fine.\nblockquote@\n');
    expect(out).toContain('Interviewer: How was it?');
    expect(out).toContain('P12: Honestly fine.');
  });

  it('keeps a structured abstract', () => {
    const out = html('#abstract\nBackground: Prior work shows X.\nMethods: We did Y.\nabstract#\n\n@abstract\n');
    expect(out).toContain('Background: Prior work shows X.');
    expect(out).toContain('Methods: We did Y.');
  });

  it('keeps a def body that opens with a label', () => {
    const out = html('#intro\nNote: covers X.\nIt continues.\nintro#\n\n@intro\n');
    expect(out).toContain('Note: covers X.');
  });

  it('still reads lowercase form-fill fields', () => {
    const out = html('#card(title, year)\n::title:: (::year::)\ncard#\n\n@card(\n  title: Gravity\n  year: 1947\n)\n');
    expect(out).toContain('Gravity (1947)');
  });
});

describe('identifiers with colons survive colon-scatter (A7)', () => {
  it('keeps a DOI', () => {
    expect(html('@li See doi:10.1/abc li@\n')).toContain('See doi:10.1/abc');
  });

  it('keeps arXiv and ISBN identifiers', () => {
    const out = html('@aside\nSee arXiv:2101.00001 and ISBN:0262033844 here.\naside@\n');
    expect(out).toContain('arXiv:2101.00001 and ISBN:0262033844 here.');
  });

  it('keeps a ratio', () => {
    expect(html('@span odds:2.5 overall span@\n')).toContain('odds:2.5 overall');
  });

  it('keeps a colon inside a URL path', () => {
    expect(html('@span https://x.org/a:b today span@\n')).toContain('x.org/a:b today');
  });

  it('keeps a nested list after an item ending in a colon', () => {
    const out = html('@ul\n@li Supplies aboard the tender:\n@ul\n@li rope li@\nul@\nli@\nul@\n');
    expect(out).toContain('Supplies aboard the tender:');
    expect(out).toContain('<li>rope</li>');
  });

  it('still lifts a scatter param', () => {
    const out = html('#cue(who)\n::who:: says ::body::\ncue#\n\n@cue(who: MIA) Then we go. cue@\n');
    expect(out).toContain('MIA says');
    expect(out).toContain('Then we go.');
  });

  it('honours an escaped colon in the value', () => {
    const out = html('#k(key)\n[::key::] ::body::\nk#\n\n@k(key: name:Nu) rest k@\n');
    expect(out).toContain('[name:Nu]');
    expect(out).not.toContain(':Nu rest');
  });
});

describe('a line break after inline content is a space (A9)', () => {
  it('after a citation that ends the line', () => {
    expect(onePara('#weil: Weil (1952) !!\n\nAttention, as argued by @weil\nis a moral act.\n'))
      .toContain('Weil (1952) is a moral act.');
  });

  it('after a data reference that ends the line', () => {
    expect(onePara('#a: { name: Mara } !!\n\nBy @a.name\nand more.\n'))
      .toContain('Mara and more.');
  });

  it('after an inline close that ends the line', () => {
    expect(onePara('And @em z em@\nword.\n')).toContain('</em> word.');
  });
});

describe('an unbalanced quote cannot swallow the document (A10)', () => {
  it('keeps an inch mark in an image alt', () => {
    const out = html('@img(src: r.png, alt: A 12" ruler)\n\nMore text.\n\nEven more.\n');
    expect(out).toContain('alt="A 12&quot; ruler"');
    expect(out).toContain('More text.');
    expect(out).toContain('Even more.');
  });

  it('keeps later paragraphs after a stray quote in a pipe', () => {
    const out = html('Odd | pipe with a "quote\n\nNext paragraph here.\n\nThird.\n');
    expect(out.match(/<p>/g)).toHaveLength(3);
  });

  it('still reads a quoted value', () => {
    expect(html('@a(href: https://x.org/a|b) site a@\n')).toContain('href="https://x.org/a|b"');
  });
});

describe('unclosed constructs are errors, not silent swallows (A11, A12)', () => {
  it('reports an unclosed paren param', () => {
    expect(() => parse('See @a(href https://x.org the site.\n\nSecond paragraph.\n', 't.wit'))
      .toThrow(/E_UNCLOSED_PAREN|unclosed/);
  });

  it('reports a conditional with no (end)', () => {
    expect(() => parse('#p: { draft: true } !!\n\n(if @p.draft)\nDRAFT.\n\nRest of paper.\n', 't.wit'))
      .toThrow(/E_UNCLOSED_STATEMENT|\(end\)/);
  });

  it('reports a loop with no (end)', () => {
    expect(() => parse('#xs: [ a, b ] !!\n\n(each @xs as x)\n@x\n', 't.wit'))
      .toThrow(/E_UNCLOSED_STATEMENT|\(end\)/);
  });
});

describe('pipes in prose stay literal (A4)', () => {
  it('keeps a conditional probability', () => {
    expect(onePara('We compute P(A|B) using Bayes.\n')).toContain('P(A|B)');
  });

  it('keeps an absolute value', () => {
    expect(onePara('The norm |x| is positive.\n')).toContain('|x| is');
  });

  it('keeps a logical or', () => {
    expect(onePara('The condition a || b holds.\n')).toContain('a || b');
  });

  it('still reads a pipe param', () => {
    expect(html('@a(href: https://x.org) site a@\n'))
      .toContain('href="https://x.org"');
  });
});

describe('non-ASCII letters are word characters, not emphasis edges (B1)', () => {
  it('leaves subscripts and compounds alone', () => {
    expect(onePara('λ_1 and λ_2, café_menu and bar_.')).toBe('<p>λ_1 and λ_2, café_menu and bar_.</p>');
  });

  it('keeps an asterisk between Greek letters', () => {
    expect(onePara('α*β*γ')).toBe('<p>α*β*γ</p>');
  });

  it('still emphasises a non-ASCII word', () => {
    expect(onePara('the _naïve_ view')).toBe('<p>the <em>naïve</em> view</p>');
  });
});

describe('a lone pipe after a reference is prose', () => {
  it('keeps the pipe and the text after it', () => {
    expect(onePara('#weil: Weil !!\n\nAs @weil | said, and @weil | wrote.'))
      .toBe('<p>As Weil | said, and Weil | wrote.</p>');
  });
});

describe('an indented statement line keeps the space before it', () => {
  it('reads the line break as a space', () => {
    expect(onePara('#xs: [a, b] !!\n\nPatterns:\n  (each @xs as x)@x (end)'))
      .toBe('<p>Patterns: a b </p>');
  });
});

describe('a comment or prose line right above a block use', () => {
  it('leaves the block a block after a comment line', () => {
    expect(html('~ note\n@aside x aside@\n')).toContain('<aside><p>x</p></aside>');
    expect(html('~ note\n@img(src: a.png)\n')).not.toContain('<p><img');
  });

  it('lets a block opened under prose span paragraphs', () => {
    expect(html('Some prose.\n(section\nA.\n\nB.\nsection)\n'))
      .toContain('<p>Some prose.</p><section><p>A.</p><p>B.</p></section>');
    expect(html('~ c\n(section\nA.\n\nB.\nsection)\n'))
      .toContain('<section><p>A.</p><p>B.</p></section>');
  });

  it('keeps an emphasis alone on a line inside its paragraph', () => {
    expect(onePara('the text\n@em word em@\nmore')).toBe('<p>the text <em>word</em> more</p>');
  });
});

describe('@node in a sentence', () => {
  it('attaches to a word and renders inline', () => {
    expect(onePara('Days@node(type: footnote) a note node@ later.'))
      .toBe('<p>Days<span data-type="footnote">a note</span> later.</p>');
  });

  it('opens the parenthesis form', () => {
    expect(onePara('A (node(type: term) word node) here.'))
      .toBe('<p>A <span data-type="term">word</span> here.</p>');
  });

  it('leaves an address at node alone', () => {
    expect(onePara('Mail ops@node.example.com today.')).toBe('<p>Mail ops@node.example.com today.</p>');
  });
});

describe('an inline node with no close in its paragraph is prose', () => {
  it('keeps the marker as text instead of an empty element', () => {
    expect(onePara('Use @code accent @ here.')).toBe('<p>Use @code accent @ here.</p>');
    expect(onePara('The @code style@ block at the top.')).toBe('<p>The @code style@ block at the top.</p>');
    expect(onePara('Say @em really, then stop.')).toBe('<p>Say @em really, then stop.</p>');
  });

  it('still reads a closed one', () => {
    expect(onePara('Use @code accent code@ here.')).toBe('<p>Use <code>accent</code> here.</p>');
  });
});
