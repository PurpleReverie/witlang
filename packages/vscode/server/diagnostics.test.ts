// LSP diagnostics for errors in referenced files (T2), and keeping the
// last good resolve when an edit breaks it (T4).

import { mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { DocumentCache } from './document-cache.js';
import { uriFromFsPath } from './cross-file.js';
import { diagnosticsFromState } from './diagnostics.js';

function project(files: Record<string, string>): string {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'wit-lsp-')));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  return dir;
}

describe('diagnostics for a referenced file (T2)', () => {
  it('sit on the reference line, name the real file, and link to it', () => {
    const dir = project({ 'a.wit': 'x\n\n#a: one !!\n#a: two !!\n' });
    const main = 'Intro.\n\nreference ./a.wit\n';
    const state = new DocumentCache().update(uriFromFsPath(join(dir, 'main.wit')), main);
    const [d] = diagnosticsFromState(state);
    expect(d?.range.start.line).toBe(2);
    expect(d?.message).toMatch(/^a\.wit:\d+:\d+: /);
    expect(d?.relatedInformation?.[0]?.location.uri).toBe(uriFromFsPath(join(dir, 'a.wit')));
  });
});

describe('last good resolve (T4)', () => {
  it('keeps the previous resolve when an edit breaks it', () => {
    const dir = project({ 'a.wit': '#a: one !!\n' });
    const uri = uriFromFsPath(join(dir, 'main.wit'));
    const cache = new DocumentCache();
    cache.update(uri, 'reference ./a.wit\n\n@a\n');
    const broken = cache.update(uri, 'reference ./missing.wit\n\n@a\n');
    expect(broken.resolveErrors.length).toBeGreaterThan(0);
    expect(broken.resolved?.definitions.has('a')).toBe(true);
  });
});

describe('warnings', () => {
  it('shows an unused definition as a warning', () => {
    const dir = project({});
    const state = new DocumentCache().update(uriFromFsPath(join(dir, 'main.wit')), '#note:\nHidden.\n!!\n\nProse.\n');
    const [d] = diagnosticsFromState(state);
    expect(d?.code).toBe('W_UNUSED_DEFINITION');
    expect(d?.severity).toBe(2);
    expect(d?.range.start.line).toBe(0);
  });
});
