// AsciiMath → MathML converter tests.

import { describe, it, expect } from 'vitest';
import { parse } from '@witlang/parser';
import { resolve, expand } from '@witlang/runtime';
import { renderMath } from './render-math.js';
import { renderHtml } from './render.js';

describe('renderMath — AsciiMath → MathML', () => {
  it('renders E = mc^2 as a superscript', () => {
    const m = renderMath('E = mc^2');
    expect(m.startsWith('<math>')).toBe(true);
    expect(m).toContain('<mo>=</mo>');
    expect(m).toContain('<msup><mi>c</mi><mn>2</mn></msup>');
  });

  it('renders a/b as a fraction', () => {
    expect(renderMath('a/b')).toContain('<mfrac><mi>a</mi><mi>b</mi></mfrac>');
  });

  it('renders sqrt and strips the argument brackets', () => {
    expect(renderMath('sqrt(2)')).toContain('<msqrt><mn>2</mn></msqrt>');
  });

  it('renders a combined sub/superscript', () => {
    expect(renderMath('x_i^2')).toContain(
      '<msubsup><mi>x</mi><mi>i</mi><mn>2</mn></msubsup>',
    );
  });

  it('maps AsciiMath words to Greek letters and relations', () => {
    const m = renderMath('alpha <= pi');
    expect(m).toContain('<mi>α</mi>');
    expect(m).toContain('<mo>≤</mo>');
    expect(m).toContain('<mi>π</mi>');
  });

  it('escapes a literal < operator', () => {
    expect(renderMath('a < b')).toContain('<mo>&lt;</mo>');
  });

  it('sets display="block" for block math', () => {
    expect(renderMath('x', { display: true }).startsWith('<math display="block">')).toBe(true);
  });

  it('falls back to AsciiMath for an unknown engine', () => {
    expect(renderMath('x^2', { engine: 'nope' })).toContain('<msup>');
  });

  it('does not crash on empty or unbalanced input', () => {
    expect(renderMath('')).toBe('<math><mrow></mrow></math>');
    expect(() => renderMath('(a+b')).not.toThrow();
  });
});

describe('renderHtml — @@math nodes', () => {
  const render = (src: string): string =>
    renderHtml(expand(resolve(parse(src, 'm.wit'))));

  it('renders an inline @@math node to inline MathML', () => {
    const html = render('mass is @@math E = mc^2 math@@ today');
    expect(html).toContain('<math><mrow><mi>E</mi>');
    expect(html).not.toContain('display="block"');
  });

  it('renders @@mathblock as display MathML', () => {
    const html = render('@@mathblock sum_(i=1)^n i mathblock@@');
    expect(html).toContain('<math display="block">');
    expect(html).toContain('∑');
  });
});

describe('renderHtml — @@diagram nodes', () => {
  const render = (src: string): string =>
    renderHtml(expand(resolve(parse(src, 'd.wit'))));

  it('emits a mermaid <pre> container with escaped source', () => {
    const html = render('@@diagram\ngraph TD\n  A-->B\ndiagram@@');
    expect(html).toContain('<pre class="wit-diagram mermaid">');
    expect(html).toContain('A--&gt;B');
  });

  it('names the class from the engine param and is not wrapped in <p>', () => {
    const html = render('see @@diagram(engine: graphviz) digraph{a->b} diagram@@ here');
    expect(html).toContain('<pre class="wit-diagram graphviz">');
    expect(html).not.toContain('<p><pre');
  });
});

describe('renderMath — B21 gaps', () => {
  it('reads whole symbol words instead of mangling them', () => {
    const m = renderMath('forall x exists y');
    expect(m).toContain('<mo>∀</mo>');
    expect(m).toContain('<mo>∃</mo>');
    expect(m).not.toContain('ξ');
    expect(renderMath('upsilon')).toContain('<mi>υ</mi>');
    expect(renderMath('RR')).toContain('<mi>ℝ</mi>');
  });

  it('spells an unknown word letter by letter, never as Greek', () => {
    expect(renderMath('rexi')).toBe('<math><mrow><mi>r</mi><mi>e</mi><mi>x</mi><mi>i</mi></mrow></math>');
  });

  it('applies a function to its argument', () => {
    expect(renderMath('sin x')).toContain('<mi>sin</mi><mo>&#x2061;</mo><mi>x</mi>');
    expect(renderMath('sinx')).toContain('<mi>sin</mi><mo>&#x2061;</mo><mi>x</mi>');
    expect(renderMath('arcsin x')).toContain('<mi>arcsin</mi>');
  });

  it('renders text(…) as text', () => {
    expect(renderMath('x text( if ) y')).toContain('<mtext> if </mtext>');
  });

  it('keeps the dots after a number', () => {
    expect(renderMath('x_1...x_n')).toContain('<msub><mi>x</mi><mn>1</mn></msub><mo>…</mo>');
  });

  it('puts display limits under and over sum, prod and lim', () => {
    expect(renderMath('sum_(i=1)^n i')).toContain('<munderover><mo>∑</mo>');
    expect(renderMath('lim_(x->0) f')).toContain('<munder><mi>lim</mi>');
    expect(renderMath('int_0^1 x')).toContain('<msubsup><mo>∫</mo>');
  });

  it('keeps everything after an unmatched closing bracket', () => {
    expect(renderMath('a) + b')).toContain('<mi>b</mi>');
  });

  it('renders a matrix as a table', () => {
    const m = renderMath('[[a,b],[c,d]]');
    expect(m).toContain('<mtable><mtr><mtd><mi>a</mi></mtd><mtd><mi>b</mi></mtd></mtr>');
    expect(m).toContain('<mo>[</mo><mtable>');
  });

  it('renders cases with an invisible right bracket', () => {
    const m = renderMath('{(1, x > 0),(0, x <= 0):}');
    expect(m).toContain('<mo>{</mo><mtable>');
    expect(m).not.toContain('<mo>:}</mo>');
  });
});
