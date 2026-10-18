// Where a reference path points beyond plain files: `wit/<name>` names a
// format bundled with Wit, and a folder stands for its `main.wit` — so a
// format with fonts or images beside it is referenced by its folder.

import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The `formats/` folder shipped beside this package, or WIT_FORMATS_DIR —
// set by a bundled host (the language server) where this module has no
// URL of its own.
export function formatsDir(): string {
  const env = process.env['WIT_FORMATS_DIR'];
  if (env !== undefined && env !== '') return env;
  const here = import.meta.url as string | undefined; // undefined in a CJS bundle
  return here === undefined ? '' : fileURLToPath(new URL('../formats/', here));
}

export function bundledFormat(refPath: string): string | null {
  const m = /^wit\/([A-Za-z][\w-]*)$/.exec(refPath);
  return m === null ? null : join(formatsDir(), `${m[1]}.wit`);
}

export function formatNames(): string[] {
  try {
    return readdirSync(formatsDir())
      .filter((f) => f.endsWith('.wit'))
      .map((f) => f.slice(0, -'.wit'.length))
      .sort();
  } catch {
    return [];
  }
}

export function folderMain(path: string): string {
  try {
    return statSync(path).isDirectory() ? join(path, 'main.wit') : path;
  } catch {
    return path; // not on disk (an in-memory reader) — keep it as written
  }
}
