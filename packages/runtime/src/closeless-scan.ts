// Pre-scan of a reference graph for names whose uses need no closing tag:
// definitions without a body slot, in any file the root reaches. The
// parser can only see one file's definitions; this lets a chapter use
// `@sig` (defined in shared/) at the start of a paragraph without a close.
// Token-level only — no full parse — so an unparseable file still scans.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import { closelessNames, parserTokens } from '@witlang/parser';
import { computeAbsPath, defaultFileReader, type FileReader } from './resolver-files.js';

export function scanCloseless(
  rootPath: string, rootSource: string, reader: FileReader = defaultFileReader,
): Set<string> {
  const out = new Set<string>();
  const seen = new Set<string>();
  const visit = (path: string, source: string): void => {
    if (seen.has(path)) return;
    seen.add(path);
    const tokens = safeTokens(source, path);
    for (const name of closelessNames(tokens)) out.add(name);
    for (const ref of referencePaths(tokens)) {
      const abs = computeAbsPath(path, ref);
      const child = safeRead(reader, abs);
      if (child !== null) visit(abs, child);
    }
  };
  visit(rootPath, rootSource);
  return out;
}

function safeTokens(source: string, path: string): ReturnType<typeof parserTokens> {
  try {
    return parserTokens(source, path);
  } catch {
    return []; // the real parse reports the error with its location
  }
}

function referencePaths(tokens: ReturnType<typeof parserTokens>): string[] {
  return tokens.flatMap((t) => (t.kind === 'referenceDirective' ? [t.path] : []));
}

function safeRead(reader: FileReader, path: string): string | null {
  try {
    return reader(path);
  } catch {
    return null; // missing files are reported by the resolver
  }
}
