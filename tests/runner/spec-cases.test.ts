import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { casesFromDir, casesFromSpec, readPending } from './spec-cases.js';

const dir = mkdtempSync(join(tmpdir(), 'spec-cases-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('casesFromSpec', () => {
  const md = join(dir, 'spec.md');
  writeFileSync(md, [
    '# Prose', '', '```wit', 'Hello.', '```', '', '```html expected', '<p>Hello.</p>', '```', '',
    '```wit', 'Illustration only.', '```', '',
    '## Errors', '```wit', '@x', 'unclosed', '```', '```text expected-error', 'E_UNCLOSED_NODE at 1:1', '```',
    '```wit', 'Two.', '```', '```html expected', '<p>Two.</p>', '```', '```md expected', 'Two.', '```',
  ].join('\n'));
  const cases = casesFromSpec(md);

  it('pairs examples with their expectations and skips illustrations', () => {
    expect(cases.map((c) => c.id)).toEqual(['spec.md › Prose #1', 'spec.md › Errors #1', 'spec.md › Errors #2']);
    expect(cases[0]).toMatchObject({ source: 'Hello.\n', html: '<p>Hello.</p>\n' });
    expect(cases[1]!.error).toBe('E_UNCLOSED_NODE at 1:1');
    expect(cases[2]).toMatchObject({ html: '<p>Two.</p>\n', md: 'Two.\n' });
  });
});

describe('casesFromDir', () => {
  const root = join(dir, 'spec');
  mkdirSync(join(root, 'multi', 'ch'), { recursive: true });
  writeFileSync(join(root, 'a.wit'), 'A.\n');
  writeFileSync(join(root, 'a.expected.html'), '<p>A.</p>\n');
  writeFileSync(join(root, 'no-expectation.wit'), 'B.\n');
  writeFileSync(join(root, 'multi', 'main.wit'), 'reference ./ch/one.wit\n');
  writeFileSync(join(root, 'multi', 'ch', 'one.wit'), 'One.\n');
  writeFileSync(join(root, 'multi', 'main.expected-error'), 'E_X\n');

  it('finds single and multi-file cases, ignoring files without expectations', () => {
    const cases = casesFromDir(root, dir);
    expect(cases.map((c) => c.id)).toEqual(['spec/a', 'spec/multi']);
    expect(cases[1]!.error).toBe('E_X');
  });

  it('reads pending ids, ignoring comments and blanks', () => {
    writeFileSync(join(root, 'pending.txt'), '# header\nspec/a  # not yet\nspec.md › Records #4   # reason\n\n');
    expect([...readPending(join(root, 'pending.txt'))]).toEqual(['spec/a', 'spec.md › Records #4']);
  });
});
