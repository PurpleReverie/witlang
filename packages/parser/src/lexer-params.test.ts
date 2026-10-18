import { describe, expect, it } from 'vitest';

import { lex } from './lexer.js';
import type { TextRun, Token } from './tokens.js';

function kinds(tokens: Token[]): string[] {
  return tokens.map((t) => t.kind);
}

describe('lex — glued parens are one raw token', () => {
  function args(src: string): { kinds: string[]; raw?: string } {
    const toks = lex(src);
    const a = toks.find((t) => t.kind === 'parenArgs');
    return { kinds: kinds(toks), raw: a?.kind === 'parenArgs' ? a.raw : undefined };
  }

  it('empty parens: @x()', () => {
    expect(args('@x()')).toEqual({ kinds: ['nodeOpen', 'parenArgs', 'eof'], raw: '' });
  });

  it('keeps the raw text for the splitter', () => {
    expect(args('@img(src: a.png, alt: A, b)').raw).toBe('src: a.png, alt: A, b');
  });

  it('balances nested parens', () => {
    expect(args('@a(href: x_(planet)) M a@').raw).toBe('href: x_(planet)');
  });

  it('spans lines', () => {
    expect(args('@img(\n  src: a.png\n  alt: A\n)').raw).toBe('\n  src: a.png\n  alt: A\n');
  });

  it('leaves escapes in the raw text', () => {
    expect(args('@x(a: b\\)c)').raw).toBe('a: b\\)c');
  });

  it('a blank line before the close is E_UNCLOSED_PAREN at the paren', () => {
    expect(() => lex('@img(src: a.png,\n\nMore.')).toThrow(/unclosed `\(`/);
  });

  it('a glued statement is not parameters', () => {
    expect(kinds(lex('@a(end)'))).toEqual(['nodeOpen', 'parenStatementOpen', 'keyword', 'parenClose', 'eof']);
  });
});

describe('lex — pipes (param state)', () => {
  it('basic named pipe: |mood calm|', () => {
    const toks = lex('|mood calm|');
    expect(kinds(toks)).toEqual(['pipeOpen', 'textRun', 'pipeClose', 'eof']);
    expect((toks[1] as TextRun).value).toBe('mood calm');
  });

  it('empty pipe: `||` is tokenized as captureOpen/Close (longest-match)', () => {
    // M2.parse-nodes added `||` as the capture-list delimiter. The
    // parser disambiguates capture-vs-empty-pipe by context.
    const toks = lex('||');
    expect(kinds(toks)).toEqual(['captureOpen', 'captureClose', 'eof']);
  });

  it('flag-with-bang inside pipe: |full width!|', () => {
    const toks = lex('|full width!|');
    expect(kinds(toks)).toEqual([
      'pipeOpen', 'textRun', 'bang', 'pipeClose', 'eof',
    ]);
    expect((toks[1] as TextRun).value).toBe('full width');
  });

  it('literal hyphen inside pipe: |well-known|', () => {
    const toks = lex('|well-known|');
    expect(kinds(toks)).toEqual([
      'pipeOpen', 'textRun', 'pipeClose', 'eof',
    ]);
    expect((toks[1] as TextRun).value).toBe('well-known');
  });

  it('hyphen-separator inside pipe: |key - value|', () => {
    const toks = lex('|key - value|');
    expect(kinds(toks)).toEqual([
      'pipeOpen', 'textRun', 'hyphenSeparator', 'textRun', 'pipeClose', 'eof',
    ]);
  });

  it('comma is literal inside pipes', () => {
    const toks = lex('|a, b|');
    expect(kinds(toks)).toEqual([
      'pipeOpen', 'textRun', 'pipeClose', 'eof',
    ]);
    expect((toks[1] as TextRun).value).toBe('a, b');
  });

  it('backslash escapes pipe char: |a\\|b|', () => {
    const toks = lex('|a\\|b|');
    expect(kinds(toks)).toEqual([
      'pipeOpen', 'textRun', 'pipeClose', 'eof',
    ]);
    expect((toks[1] as TextRun).value).toBe('a|b');
  });

  it('multiple pipe-slots on one line: @x |a x| |b y|', () => {
    const toks = lex('@x |a x| |b y|');
    expect(kinds(toks)).toEqual([
      'nodeOpen', 'textRun',
      'pipeOpen', 'textRun', 'pipeClose',
      'textRun',
      'pipeOpen', 'textRun', 'pipeClose',
      'eof',
    ]);
  });

  it('pipe-shaped run in body prose: greedy lex, parser disambiguates', () => {
    // Per 06/_notes.md lean (a), parser treats these as literal mid-prose.
    // The lexer is allowed to emit pipe tokens; pairing is parser's job.
    const toks = lex('red | white | red');
    expect(kinds(toks)).toEqual([
      'textRun', 'pipeOpen', 'textRun', 'pipeClose', 'textRun', 'eof',
    ]);
  });
});

describe('lex — fixture round-trips (categories 04, 05, 06)', () => {
  it('04 dotted-access fixture shape', () => {
    const toks = lex('The title is @book.title for this edition.');
    expect(kinds(toks)).toEqual([
      'textRun', 'nodeOpen', 'dot', 'accessSegment', 'textRun', 'eof',
    ]);
  });

  it('04 block-name-body fixture shape', () => {
    const toks = lex('@aside\nFresnel lenses rarely fail. Keepers do.\naside@');
    expect(kinds(toks)).toEqual([
      'nodeOpen', 'textRun', 'nodeClose', 'eof',
    ]);
  });

  it('06 basic-named fixture shape', () => {
    const toks = lex('@scene |mood calm|\nThe harbour was still.\nscene@');
    expect(kinds(toks)).toEqual([
      'nodeOpen', 'textRun',
      'pipeOpen', 'textRun', 'pipeClose',
      'textRun', 'nodeClose', 'eof',
    ]);
  });
});
