import { describe, expect, it } from 'vitest';
import { runTokens } from './cmd-tokens.js';

function run(args: string[]): { code: number; out: string; err: string } {
  let out = '';
  let err = '';
  const code = runTokens(args, {
    stdout: (s) => { out += s; },
    stderr: (s) => { err += s; },
  });
  return { code, out, err };
}

describe('wit tokens', () => {
  it('prints one lexer token per line with position, kind and source', () => {
    const { code, out } = run(['-e', 'Mail jo@x.org']);
    expect(code).toBe(0);
    expect(out).toContain('1:6');
    expect(out).toContain('nodeClose');
    expect(out).toContain('"jo@"');
  });

  it('shows the parser stream with --parser', () => {
    const { out } = run(['--parser', '-e', 'Mail jo@x.org']);
    expect(out).not.toContain('nodeClose');
    expect(out).toContain('"Mail jo@x.org"');
  });

  it('reads a file', () => {
    const { code, out } = run(['examples/01-prose.wit']);
    expect(code).toBe(0);
    expect(out).toContain('textRun');
  });

  it('reports a missing argument', () => {
    expect(run([]).code).toBe(2);
  });
});
