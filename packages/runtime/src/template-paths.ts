// Where a reference path points beyond plain files: `wit/<name>` names a
// template bundled with Wit, and a folder stands for its `main.wit` — so a
// template with fonts or images beside it is referenced by its folder.

import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The `templates/` folder shipped beside this package, or WIT_TEMPLATES_DIR —
// set by a bundled host (the language server) where this module has no
// URL of its own.
export function templatesDir(): string {
  const env = process.env['WIT_TEMPLATES_DIR'];
  if (env !== undefined && env !== '') return env;
  const here = import.meta.url as string | undefined; // undefined in a CJS bundle
  return here === undefined ? '' : fileURLToPath(new URL('../templates/', here));
}

export function bundledTemplate(refPath: string): string | null {
  const m = /^wit\/([A-Za-z][\w-]*)$/.exec(refPath);
  return m === null ? null : join(templatesDir(), `${m[1]}.wit`);
}

export function templateNames(): string[] {
  try {
    return readdirSync(templatesDir())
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
