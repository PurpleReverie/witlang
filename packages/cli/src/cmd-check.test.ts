// Smoke test for `wit check`.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { runCheck } from './cmd-check.js';

interface Cap { out: string; err: string }
function mkIo(): { io: { stdout: (s: string) => void; stderr: (s: string) => void }; cap: Cap } {
  const cap: Cap = { out: '', err: '' };
  return { io: { stdout: (s) => { cap.out += s; }, stderr: (s) => { cap.err += s; } }, cap };
}

describe('runCheck', () => {
  let tmpDir = '';
  beforeEach(() => { tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wit-cli-')); });
  afterEach(() => { fs.rmSync(tmpDir, { recursive: true, force: true }); });

  it('passes on a clean file', () => {
    const file = path.join(tmpDir, 'a.wit');
    fs.writeFileSync(file, 'just prose\n');
    const { io, cap } = mkIo();
    const code = runCheck([file], io);
    expect(code).toBe(0);
    expect(cap.out).toContain('ok:');
  });

  it('prints warnings with their location and still passes', () => {
    const file = path.join(tmpDir, 'a.wit');
    fs.writeFileSync(file, '#note:\nHidden.\n!!\n\nProse.\n');
    const { io, cap } = mkIo();
    expect(runCheck([file], io)).toBe(0);
    expect(cap.err).toMatch(/a\.wit:1:1: warning: W_UNUSED_DEFINITION: #note is defined but never used/);
  });

  it('returns 2 on missing arg', () => {
    const { io, cap } = mkIo();
    const code = runCheck([], io);
    expect(code).toBe(2);
    expect(cap.err).toContain('missing');
  });

  it('fails when build would fail at expansion', () => {
    const file = path.join(tmpDir, 'loop.wit');
    fs.writeFileSync(file, '#a:\n@a\n!!\n\n@a\n');
    const { io, cap } = mkIo();
    expect(runCheck([file], io)).toBe(1);
    expect(cap.err).toContain('E_EXPANSION_DEPTH_LIMIT');
  });

  it('names the referenced file an error is in', () => {
    fs.mkdirSync(path.join(tmpDir, 'ch'));
    fs.writeFileSync(path.join(tmpDir, 'ch', 'one.wit'), 'Fine.\n\n@missing_def\n');
    const main = path.join(tmpDir, 'main.wit');
    fs.writeFileSync(main, 'reference ./ch/one.wit\n\nBody.\n');
    const { io, cap } = mkIo();
    expect(runCheck([main], io)).toBe(1);
    expect(cap.err).toMatch(/ch[\\/]one\.wit:3:1: E_UNRESOLVED_REFERENCE/);
  });

  it('checks every file given', () => {
    const good = path.join(tmpDir, 'good.wit');
    const bad = path.join(tmpDir, 'bad.wit');
    fs.writeFileSync(good, 'fine\n');
    fs.writeFileSync(bad, '@open\nnever closed\n');
    const { io, cap } = mkIo();
    expect(runCheck([good, bad], io)).toBe(1);
    expect(cap.out).toContain('ok: ' + good);
    expect(cap.err).toContain('bad.wit');
  });
});
