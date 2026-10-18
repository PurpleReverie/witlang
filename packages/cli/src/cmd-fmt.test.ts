// `wit fmt` argument handling: --check, unknown options, one file.

import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { runFmt } from './cmd-fmt.js';

function file(src: string): string {
  const path = join(mkdtempSync(join(tmpdir(), 'wit-fmt-')), 'a.wit');
  writeFileSync(path, src);
  return path;
}

function run(args: string[]): { code: number; err: string } {
  let err = '';
  const code = runFmt(args, { stdout: () => {}, stderr: (s) => { err += s; } });
  return { code, err };
}

describe('wit fmt', () => {
  it('--check passes a formatted file and fails one that would change', () => {
    expect(run(['--check', file('ok\n')]).code).toBe(0);
    const r = run(['--check', file('@section\nx\n    section@\n')]);
    expect(r.code).toBe(1);
    expect(r.err).toMatch(/not formatted/);
  });

  it('rejects an unknown option by name', () => {
    expect(run(['--strict', file('ok\n')]).err).toMatch(/unknown option --strict/);
  });
});
