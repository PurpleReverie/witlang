// Tests for the `wit fmt` structural re-indenter.

import { describe, it, expect } from 'vitest';
import { format } from './format.js';

describe('format — structural re-indent', () => {
  it('re-indents a nested container tree by nesting depth', () => {
    const messy = '@div(class a)\n     @div(class b)\n@p hi p@\n  div@\ndiv@\n';
    expect(format(messy)).toBe(
      '@div(class a)\n  @div(class b)\n    @p hi p@\n  div@\ndiv@\n',
    );
  });

  it('keeps a definition body flush; only containers indent', () => {
    const src = '#foreword\n@div(class band)\n@p hi p@\ndiv@\nforeword#\n';
    expect(format(src)).toBe(
      '#foreword\n@div(class band)\n  @p hi p@\ndiv@\nforeword#\n',
    );
  });

  it('leaves a prose-first document flat', () => {
    const src = '#chapter\n\nFirst para.\n\nSecond para.\n\nchapter#\n';
    expect(format(src)).toBe(src);
  });

  it('leaves a raw @@ body exactly as written', () => {
    const src = '@div(class x)\n@@style\n.a { color: red }\n    .b { margin: 0 }\nstyle@@\ndiv@\n';
    expect(format(src)).toContain('.a { color: red }\n    .b { margin: 0 }');
  });

  it('collapses blank/whitespace-only lines to truly empty lines', () => {
    expect(format('@div(class a)\n   \n@p x p@\ndiv@\n')).toBe(
      '@div(class a)\n\n  @p x p@\ndiv@\n',
    );
  });

  it('is idempotent', () => {
    const src = '@div(class a)\n@div(class b)\nprose\ndiv@\ndiv@\n';
    const once = format(src);
    expect(format(once)).toBe(once);
  });
});

describe('format — keeps meaning (T3)', () => {
  it('leaves the lines inside @pre / @code as written', () => {
    const src = '@section\n@pre\ndef f():\n    return 1\npre@\nsection@\n';
    expect(format(src)).toBe('@section\n  @pre\ndef f():\n    return 1\n  pre@\nsection@\n');
  });

  it('leaves a multi-line record without !! untouched', () => {
    const src = '#x: { a:\n  multi\n  line\n, b: 2 }\n';
    expect(format(src)).toBe(src);
  });

  it('puts a nested (else) at its (if)', () => {
    const src = '(if @a)\n(if @b)\nx\n(else)\ny\n(end)\n(end)\n';
    expect(format(src)).toBe('(if @a)\n  (if @b)\n    x\n  (else)\n    y\n  (end)\n(end)\n');
  });

  it('reads CRLF sources', () => {
    expect(format('@section\r\nx\r\nsection@\r\n')).toBe('@section\n  x\nsection@\n');
  });

  it('is idempotent', () => {
    const src = '(if @a)\n(if @b)\n@aside x aside@\n(else)\ny\n(end)\n(end)\n';
    expect(format(format(src))).toBe(format(src));
  });
});
