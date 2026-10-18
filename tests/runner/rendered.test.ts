// Rendered-output snapshots — the final HTML and Markdown of every `.wit`
// document in the repo (examples, docs, skill examples, fixtures).
//
// The fixture and integration harnesses snapshot the AST; this one pins
// what a reader actually sees, so a parser change that alters any page —
// a dropped word, a split paragraph — shows up as a reviewable diff.
// Each document is built in-process through the real `wit build` path
// (references, @load, both renderers), so the whole corpus takes seconds.
//
// Snapshots live under `tests/rendered/<source path>.txt`. Refresh with
// `WIT_SNAPSHOT_UPDATE=1 pnpm test`.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import { existsSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { runBuild } from '../../packages/cli/src/cmd-build.js';
import { readFlags, writeSnapshot } from './snapshot.js';
import { readPending } from './spec-cases.js';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SNAPSHOT_ROOT = join(REPO_ROOT, 'tests', 'rendered');
const SOURCE_DIRS = [
  'examples',
  'website/content',
  'packages/skill/skill/examples',
  'tests/integration',
  'tests/fixtures',
];

const FLAGS = readFlags(process.env);
// A source rewritten to syntax that isn't implemented yet is pending in the
// spec suite; snapshotting its current (error) output would pin the wrong
// thing, so it is skipped here until its pending line is removed.
const PENDING = readPending(join(REPO_ROOT, 'tests', 'spec', 'pending.txt'));
const ALL_SOURCES = SOURCE_DIRS.flatMap((d) => listWit(join(REPO_ROOT, d)))
  .map((abs) => relative(REPO_ROOT, abs))
  .sort();
const SOURCES = ALL_SOURCES.filter((rel) => !isPending(rel));

// A pending multi-file case (`…/master`, `…/main`, or a folder id) covers
// every file in its folder: chapters and shared files are its inputs.
function isPending(rel: string): boolean {
  const id = rel.replace(/\.wit$/, '');
  return PENDING.has(id) || [...PENDING].some((p) => {
    const folder = /\/(master|main)$/.test(p) ? dirname(p) : p;
    return rel.startsWith(folder + '/');
  });
}

describe('rendered-output snapshots', () => {
  it('discovers the corpus', () => {
    expect(SOURCES.length).toBeGreaterThan(100);
  });

  for (const rel of SOURCES) {
    it(rel, () => checkRendered(rel));
  }

  it('has no snapshot without a source', () => {
    const orphans = listFiles(SNAPSHOT_ROOT, '.txt')
      .map((abs) => relative(SNAPSHOT_ROOT, abs).replace(/\.txt$/, ''))
      .filter((rel) => !ALL_SOURCES.includes(rel));
    if (FLAGS.update) orphans.forEach((rel) => rmSync(snapshotPath(rel)));
    else expect(orphans, 'run with WIT_SNAPSHOT_UPDATE=1 to prune').toEqual([]);
  });
});

function checkRendered(rel: string): void {
  const actual = renderBoth(rel);
  const path = snapshotPath(rel);
  if (FLAGS.update) {
    writeSnapshot(path, actual);
    return;
  }
  if (!existsSync(path)) {
    throw new Error(`no snapshot for ${rel}; run with WIT_SNAPSHOT_UPDATE=1`);
  }
  expect(actual, `rendered output of ${rel} changed`).toBe(readFileSync(path, 'utf8'));
}

function snapshotPath(rel: string): string {
  return join(SNAPSHOT_ROOT, `${rel}.txt`);
}

// ---------------------------------------------------------------------------
// Building.
// ---------------------------------------------------------------------------

function renderBoth(rel: string): string {
  const html = build(rel, []);
  const md = build(rel, ['--format', 'md']);
  return [
    `=== html (exit ${html.code}) ===`, readableHtml(html.out), '',
    `=== md (exit ${md.code}) ===`, md.out.replace(/\s+$/, ''), '',
  ].join('\n');
}

interface BuildResult { code: number; out: string; }

function build(rel: string, extra: string[]): BuildResult {
  let out = '';
  const io = { stdout: (s: string) => { out += s; }, stderr: (s: string) => { out += s; } };
  const cwd = process.cwd();
  process.chdir(REPO_ROOT);
  try {
    const code = runBuild([rel, '--fragment', ...extra], io);
    // Some errors name absolute paths; keep snapshots machine-independent.
    return { code, out: out.split(REPO_ROOT).join('<repo>') };
  } finally {
    process.chdir(cwd);
  }
}

// One block element per line, so a diff points at the paragraph that
// changed instead of a single huge line.
function readableHtml(html: string): string {
  return html
    .replace(/(<\/(?:p|h[1-6]|li|ul|ol|dl|dt|dd|section|article|header|footer|nav|main|aside|blockquote|figure|figcaption|table|thead|tbody|tr|pre|div|details|summary)>)/g, '$1\n')
    .replace(/\n+$/, '');
}

// ---------------------------------------------------------------------------
// File discovery.
// ---------------------------------------------------------------------------

function listWit(dir: string): string[] {
  return listFiles(dir, '.wit');
}

function listFiles(dir: string, ext: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    if (name === 'node_modules' || name === 'build' || name === 'dist') return [];
    const abs = join(dir, name);
    if (statSync(abs).isDirectory()) return listFiles(abs, ext);
    return name.endsWith(ext) ? [abs] : [];
  });
}
