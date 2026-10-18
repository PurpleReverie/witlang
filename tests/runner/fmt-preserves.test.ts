// `wit fmt` keeps meaning: every document that builds renders the same
// HTML after formatting (T3). Formatting only re-indents, and indentation is
// cosmetic — this pins both halves of that promise across the corpus.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { format } from '../../packages/parser/src/index.js';
import { renderHtml } from '../../packages/render-html/src/index.js';
import { scanCloseless } from '../../packages/runtime/src/index.js';
import { compile } from '../../packages/cli/src/pipeline.js';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIRS = ['examples', 'website/content', 'packages/skill/skill/examples', 'tests/fixtures', 'tests/spec'];
const NO_DATA = { sourcesPath: undefined, envPath: undefined, allowExec: false };

describe('wit fmt keeps meaning', () => {
  for (const abs of DIRS.flatMap((d) => listWit(join(REPO_ROOT, d)))) {
    it(relative(REPO_ROOT, abs), () => {
      const source = readFileSync(abs, 'utf8');
      const before = tryRender(abs, source);
      if (before === null) return; // documents that don't build have nothing to keep
      const formatted = format(source, { indent: '  ', closeless: scanCloseless(abs, source) });
      expect(tryRender(abs, formatted)).toBe(before);
    });
  }
});

function tryRender(file: string, source: string): string | null {
  try {
    return normalize(renderHtml(compile(file, source, NO_DATA), { fragment: true } as never));
  } catch {
    return null;
  }
}

// Whitespace runs and whitespace between tags are not meaning; <pre> is.
function normalize(html: string): string {
  return html.split(/(<pre[^>]*>[\s\S]*?<\/pre>)/)
    .map((part, i) => (i % 2 === 1 ? part : part.replace(/\s+/g, ' ').replace(/>\s+</g, '><')
      .replace(/(<(?:p|li|td|th|aside|section|div|dd|dt|h[1-6])(?:\s[^>]*)?>) /g, '$1')
      .replace(/ (<\/(?:p|li|td|th|aside|section|div|dd|dt|h[1-6])>)/g, '$1')))
    .join('');
}

function listWit(dir: string): string[] {
  return readdirSync(dir).sort().flatMap((name) => {
    const abs = join(dir, name);
    if (statSync(abs).isDirectory()) return listWit(abs);
    return name.endsWith('.wit') ? [abs] : [];
  });
}
