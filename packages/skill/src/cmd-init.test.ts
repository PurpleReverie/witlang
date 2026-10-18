// `wit-skill init`: a clean --force reinstall and a checked --name.

import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { runInit } from './cmd-init.js';

const quiet = { stdout: () => {}, stderr: () => {} };

describe('wit-skill init', () => {
  it('--force removes files a previous install left behind', () => {
    const dir = mkdtempSync(join(tmpdir(), 'wit-skill-'));
    expect(runInit(['--dir', dir], quiet)).toBe(0);
    const stale = join(dir, '.claude', 'skills', 'wit', 'stale.md');
    writeFileSync(stale, 'old');
    expect(runInit(['--dir', dir, '--force'], quiet)).toBe(0);
    expect(existsSync(stale)).toBe(false);
    expect(existsSync(join(dir, '.claude', 'skills', 'wit', 'SKILL.md'))).toBe(true);
  });

  it('rejects a name that is not one folder', () => {
    const dir = mkdtempSync(join(tmpdir(), 'wit-skill-'));
    mkdirSync(join(dir, 'x'));
    expect(runInit(['--dir', dir, '--name', ''], quiet)).toBe(2);
    expect(runInit(['--dir', dir, '--name', '../escape'], quiet)).toBe(2);
  });
});
