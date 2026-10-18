// Spec conformance — the target behaviour of the language, written by
// hand. Cases come from docs/spec.md (each example with an expectation
// block) and from tests/spec/** (edge cases, errors, multi-file); see
// spec-cases.ts for the formats.
//
// A case listed in tests/spec/pending.txt is not implemented yet: it must
// still FAIL, and the run fails if it starts passing ("remove it from
// pending"), so progress is recorded and can't silently regress.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';

import { runBuild } from '../../packages/cli/src/cmd-build.js';
import { casesFromDir, casesFromSpec, readPending, type SpecCase } from './spec-cases.js';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SPEC_DIR = join(REPO_ROOT, 'tests', 'spec');
const PENDING = readPending(join(SPEC_DIR, 'pending.txt'));
const CASES = [
  ...casesFromSpec(join(REPO_ROOT, 'docs', 'spec.md')),
  ...casesFromDir(SPEC_DIR, REPO_ROOT),
  // Examples carry their target output as `<name>.expected.html`.
  ...casesFromDir(join(REPO_ROOT, 'examples'), REPO_ROOT),
];
const TMP = mkdtempSync(join(tmpdir(), 'wit-spec-'));
afterAll(() => rmSync(TMP, { recursive: true, force: true }));

describe('spec conformance', () => {
  it('every pending id names a real case', () => {
    const ids = new Set(CASES.map((c) => c.id));
    expect([...PENDING].filter((id) => !ids.has(id))).toEqual([]);
  });

  for (const c of CASES) {
    it(PENDING.has(c.id) ? `[pending] ${c.id}` : c.id, () => runCase(c));
  }

  it('summary', () => {
    const done = CASES.length - PENDING.size;
    console.log(`spec conformance: ${done} of ${CASES.length} cases pass`);
  });
});

function runCase(c: SpecCase): void {
  const failure = check(c);
  if (!PENDING.has(c.id)) {
    if (failure !== null) throw new Error(failure);
    return;
  }
  if (failure === null) {
    throw new Error(`${c.id} now passes — remove it from tests/spec/pending.txt`);
  }
}

// null when the case meets every expectation, else a description.
function check(c: SpecCase): string | null {
  const file = c.file ?? writeTemp(c);
  if (c.error !== undefined) return checkError(file, c.error);
  const problems: string[] = [];
  if (c.html !== undefined) problems.push(...compare('html', build(file, []), c.html));
  if (c.md !== undefined) problems.push(...compare('md', build(file, ['--format', 'md']), c.md));
  return problems.length === 0 ? null : problems.join('\n\n');
}

function writeTemp(c: SpecCase): string {
  const path = join(TMP, `${c.id.replace(/[^\w]+/g, '-')}.wit`);
  writeFileSync(path, c.source);
  return path;
}

interface Built { code: number; out: string; }

// Warnings go to stderr and aren't part of the output; a failed build
// reports what it printed there.
function build(file: string, extra: string[]): Built {
  let out = '';
  let err = '';
  const io = { stdout: (s: string) => { out += s; }, stderr: (s: string) => { err += s; } };
  const code = runBuild([file, '--fragment', ...extra], io);
  return { code, out: code === 0 ? out : err + out };
}

function compare(kind: 'html' | 'md', got: Built, want: string): string[] {
  if (got.code !== 0) return [`${kind}: build failed\n${got.out}`];
  const norm = kind === 'html' ? normalizeHtml : normalizeMd;
  const a = norm(got.out);
  const b = norm(want);
  return a === b ? [] : [`${kind} differs\n  expected: ${b}\n  actual:   ${a}`];
}

// Ignore the <article> wrapper, collapse whitespace runs, drop whitespace
// between tags and just inside block-level tags (a browser never shows
// it). Whitespace inside text and between inline elements still counts,
// so a glued word ("Weil (1952)is") is a failure.
const BLOCK = 'p|li|dt|dd|td|th|tr|thead|tbody|tfoot|table|caption|ul|ol|dl|' +
  'blockquote|aside|section|article|header|footer|nav|main|div|figure|figcaption|h[1-6]';
const AFTER_OPEN = new RegExp(`(<(?:${BLOCK})(?:\\s[^>]*)?>) `, 'g');
const BEFORE_CLOSE = new RegExp(` (</(?:${BLOCK})>)`, 'g');

function normalizeHtml(s: string): string {
  const wrapped = /^\s*<article class="wit-doc">/.test(s);
  const body = wrapped
    ? s.replace(/^\s*<article class="wit-doc">/, '').replace(/<\/article>\s*$/, '')
    : s;
  // <pre> content is compared exactly: indentation in code is meaning.
  return body.split(/(<pre[^>]*>[\s\S]*?<\/pre>)/)
    .map((part, i) => (i % 2 === 1 ? part : normalizeFlow(part)))
    .join('')
    .trim();
}

function normalizeFlow(s: string): string {
  return s
    .replace(/\s+/g, ' ')
    .replace(/>\s+</g, '><')
    .replace(AFTER_OPEN, '$1')
    .replace(BEFORE_CLOSE, '$1')
    .replace(/^ +| +$/g, '');
}

function normalizeMd(s: string): string {
  return s.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
}

function checkError(file: string, want: string): string | null {
  const got = build(file, []);
  const [code, at] = want.split(/\s+at\s+/);
  if (got.code === 0) return `expected error ${want}, but the build succeeded`;
  if (!got.out.includes(`: ${code}:`)) return `expected ${code}, got:\n${got.out}`;
  if (at !== undefined && !got.out.includes(`:${at}: ${code}:`)) {
    return `expected ${code} at ${at}, got:\n${got.out}`;
  }
  return null;
}
