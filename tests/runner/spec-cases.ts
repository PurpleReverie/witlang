// Spec conformance cases — collected from two places:
//
//   1. docs/spec.md: a ```wit block followed directly (blank lines allowed)
//      by one or more expectation blocks — ```html expected, ```md expected,
//      ```text expected-error. A ```wit block without one is illustration.
//      Case id: `spec.md › <nearest heading> #<n>` (stable across line moves).
//   2. tests/spec/**: `<case>.wit` next to `<case>.expected.html`,
//      `<case>.expected.md` and/or `<case>.expected-error`; a directory with a
//      `main.wit` is one multi-file case, expectations beside `main.wit`.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';

export interface Expectation {
  html?: string;
  md?: string;
  error?: string; // `E_CODE` optionally followed by ` at line:col`
}

export interface SpecCase extends Expectation {
  id: string;
  source: string; // inline source (spec.md) — or '' when `file` is set
  file?: string; // absolute path of the entry `.wit` (tests/spec)
}

interface Fence { lang: string; tag: string; body: string; line: number; }

// ---------------------------------------------------------------------------
// docs/spec.md.
// ---------------------------------------------------------------------------

export function casesFromSpec(specPath: string): SpecCase[] {
  const lines = readFileSync(specPath, 'utf8').split('\n');
  const out: SpecCase[] = [];
  const perHeading = new Map<string, number>();
  let heading = 'top';
  for (let i = 0; i < lines.length; i++) {
    const h = /^#{1,6}\s+(.*)$/.exec(lines[i]!);
    if (h) { heading = h[1]!.trim(); continue; }
    const fence = readFence(lines, i);
    if (fence === null) continue;
    i = fence.end;
    if (fence.fence.lang !== 'wit') continue;
    const { expectation, end } = readExpectations(lines, i + 1);
    if (expectation === null) continue;
    i = end;
    const n = (perHeading.get(heading) ?? 0) + 1;
    perHeading.set(heading, n);
    out.push({ id: `spec.md › ${heading} #${n}`, source: fence.fence.body, ...expectation });
  }
  return out;
}

// A fenced block starting at line `i` (```lang tag … ```), or null.
function readFence(lines: string[], i: number): { fence: Fence; end: number } | null {
  const open = /^```(\w*)\s*(.*)$/.exec(lines[i]!);
  if (open === null) return null;
  const body: string[] = [];
  for (let j = i + 1; j < lines.length; j++) {
    if (/^```\s*$/.test(lines[j]!)) {
      return { fence: { lang: open[1]!, tag: open[2]!.trim(), body: body.join('\n') + '\n', line: i + 1 }, end: j };
    }
    body.push(lines[j]!);
  }
  return null;
}

function readExpectations(
  lines: string[], from: number,
): { expectation: Expectation | null; end: number } {
  const exp: Expectation = {};
  let i = from;
  let end = from - 1;
  for (;;) {
    while (i < lines.length && lines[i]!.trim() === '') i += 1;
    const fence = readFence(lines, i);
    if (fence === null || !applyExpectation(exp, fence.fence)) break;
    end = fence.end;
    i = fence.end + 1;
  }
  return { expectation: Object.keys(exp).length > 0 ? exp : null, end };
}

function applyExpectation(exp: Expectation, f: Fence): boolean {
  if (f.lang === 'html' && f.tag === 'expected') exp.html = f.body;
  else if (f.lang === 'md' && f.tag === 'expected') exp.md = f.body;
  else if (f.lang === 'text' && f.tag === 'expected-error') exp.error = f.body.trim();
  else return false;
  return true;
}

// ---------------------------------------------------------------------------
// tests/spec/.
// ---------------------------------------------------------------------------

export function casesFromDir(root: string, repoRoot: string): SpecCase[] {
  return listEntries(root).flatMap((witPath) => {
    const exp = expectationsFor(witPath);
    if (exp === null) return [];
    return [{ id: relative(repoRoot, caseName(witPath)), source: '', file: witPath, ...exp }];
  });
}

// Entry files: every `*.wit` except those inside a multi-file case
// directory (a directory holding `main.wit`), which contributes `main.wit`.
function listEntries(dir: string): string[] {
  if (!existsSync(dir)) return [];
  if (existsSync(join(dir, 'main.wit'))) return [join(dir, 'main.wit')];
  return readdirSync(dir).sort().flatMap((name) => {
    const abs = join(dir, name);
    if (statSync(abs).isDirectory()) return listEntries(abs);
    return name.endsWith('.wit') ? [abs] : [];
  });
}

function caseName(witPath: string): string {
  return basename(witPath) === 'main.wit' ? dirname(witPath) : witPath.replace(/\.wit$/, '');
}

function expectationsFor(witPath: string): Expectation | null {
  const stem = witPath.replace(/\.wit$/, '');
  const exp: Expectation = {};
  const read = (suffix: string): string | undefined =>
    existsSync(stem + suffix) ? readFileSync(stem + suffix, 'utf8') : undefined;
  exp.html = read('.expected.html');
  exp.md = read('.expected.md');
  exp.error = read('.expected-error')?.trim();
  const found = Object.fromEntries(Object.entries(exp).filter(([, v]) => v !== undefined));
  return Object.keys(found).length > 0 ? (found as Expectation) : null;
}

// ---------------------------------------------------------------------------
// Pending list.
// ---------------------------------------------------------------------------

// tests/spec/pending.txt — one case id per line. A comment is `#`
// followed by a space (so ids like `spec.md › Records #4` survive).
export function readPending(path: string): Set<string> {
  if (!existsSync(path)) return new Set();
  return new Set(
    readFileSync(path, 'utf8').split('\n')
      .map((l) => l.replace(/(^|\s)#(\s.*)?$/, '').trim())
      .filter((l) => l !== ''),
  );
}
