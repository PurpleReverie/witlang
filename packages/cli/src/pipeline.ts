// The compile pipeline shared by `wit build` and `wit check`: parse →
// load external data → resolve references → expand. Sharing it is what
// makes `check` a faithful dry run — it used to stop after resolve, so it
// passed files that `build` then rejected.

import * as path from 'node:path';
import { parse, WitError, type Document } from '@witlang/parser';
import {
  collectWarnings, expand, loadExternalData, resolve, RuntimeError, scanNames,
  type ExpandedDocument, type WitWarning,
} from '@witlang/runtime';
import { makeDataLoader } from './data-sources.js';
import { rebaseAssetPaths } from './asset-paths.js';

export interface DataOptions {
  sourcesPath: string | undefined;
  envPath: string | undefined;
  allowExec: boolean;
}

export function compile(file: string, source: string, data: DataOptions): ExpandedDocument {
  const rootPath = path.resolve(file);
  // Definitions anywhere in the reference graph decide which uses are
  // closeless, so scan the graph before parsing any of it.
  const { closeless, defined: names } = scanNames(rootPath, source);
  const parsed = parse(source, file, { closeless, names });
  // External-data seam: rewrite `@load <alias>` uses into DataDefs before
  // resolution, so loaded data behaves like any other data def downstream.
  const loader = makeDataLoader({ ...data, cwd: path.dirname(path.resolve(file)) });
  const doc = loadExternalData(parsed, loader);
  const prepare = (d: Document): Document => loadExternalData(d, loader);
  const resolved = resolve(doc, { rootPath, closeless, names, prepare });
  const expanded = expand(resolved);
  expanded.warnings = collectWarnings(resolved, expanded);
  rebaseAssetPaths(expanded, file);
  return expanded;
}

// `file:line:col: warning: CODE: message`, one per line, for stderr.
export function formatWarnings(warnings: readonly WitWarning[] | undefined, file: string): string {
  return (warnings ?? [])
    .map((w) => `${errorFile(w.loc.file, file)}:${w.loc.line}:${w.loc.col}: warning: ${w.code}: ${w.message}\n`)
    .join('');
}

// `file:line:col: CODE: message`, naming the file the error is actually
// in — a referenced chapter, not always the root file the user ran.
export function formatStageError(err: unknown, file: string, cmd: string): string {
  if (err instanceof WitError || err instanceof RuntimeError) {
    const { line, col } = err.loc;
    return `${errorFile(err.loc.file, file)}:${line}:${col}: ${err.code}: ${err.message}\n`;
  }
  return `wit ${cmd}: ${(err as Error).message ?? String(err)}\n`;
}

function errorFile(locFile: string | undefined, rootFile: string): string {
  if (locFile === undefined || locFile === '' || locFile.startsWith('<')) return rootFile;
  if (path.resolve(locFile) === path.resolve(rootFile)) return rootFile;
  const rel = path.relative(process.cwd(), locFile);
  return rel.startsWith('..') ? locFile : rel;
}
