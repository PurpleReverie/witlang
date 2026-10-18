// Where a reference path points beyond plain files: `wit/<name>` names a
// template, and a folder stands for its `main.wit` — so a template with
// fonts or images beside it is referenced by its folder.
//
// `wit/<name>` is looked up, first match wins, in:
//   1. each `.wit/templates` folder from the referencing file's folder up —
//      a project's own templates (which may replace a bundled one), then
//      the user's, `~/.wit/templates`;
//   2. each folder in WIT_TEMPLATES_PATH (`:`-separated);
//   3. the templates bundled with Wit.
// A template is `<name>.wit` or a folder `<name>/` with a `main.wit`.

import { existsSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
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

export function templateName(refPath: string): string | null {
  return /^wit\/([A-Za-z][\w-]*)$/.exec(refPath)?.[1] ?? null;
}

// The template file `wit/<name>` names, seen from `fromFile`; null when the
// path isn't `wit/<name>`. With no match anywhere, the bundled path (which
// then reports as missing).
export function findTemplate(refPath: string, fromFile: string): string | null {
  const name = templateName(refPath);
  if (name === null) return null;
  for (const dir of templateSearchPath(fromFile)) {
    const hit = templateIn(dir, name);
    if (hit !== null) return hit;
  }
  return join(templatesDir(), `${name}.wit`);
}

export function templateSearchPath(fromFile: string): string[] {
  const env = process.env['WIT_TEMPLATES_PATH'] ?? '';
  const dirs = [
    ...ancestorTemplateDirs(dirname(fromFile)),
    join(homedir(), '.wit', 'templates'),
    ...env.split(delimiter).filter((d) => d !== ''),
    templatesDir(),
  ];
  return [...new Set(dirs)];
}

function ancestorTemplateDirs(from: string): string[] {
  const out: string[] = [];
  for (let dir = from; ; dir = dirname(dir)) {
    const candidate = join(dir, '.wit', 'templates');
    if (isDir(candidate)) out.push(candidate);
    if (dirname(dir) === dir) return out;
  }
}

function templateIn(dir: string, name: string): string | null {
  const file = join(dir, `${name}.wit`);
  if (existsSync(file)) return file;
  const main = join(dir, name, 'main.wit');
  return existsSync(main) ? main : null;
}

// Every template name `wit/<name>` can reach from `fromFile`, sorted.
export function templateNames(fromFile: string = join(process.cwd(), 'x.wit')): string[] {
  const names = new Set<string>();
  for (const dir of templateSearchPath(fromFile)) {
    for (const name of namesIn(dir)) names.add(name);
  }
  return [...names].sort();
}

function namesIn(dir: string): string[] {
  try {
    return readdirSync(dir).flatMap((f) => {
      if (f.endsWith('.wit')) return [f.slice(0, -'.wit'.length)];
      return existsSync(join(dir, f, 'main.wit')) && /^[A-Za-z][\w-]*$/.test(f) ? [f] : [];
    });
  } catch {
    return [];
  }
}

export function folderMain(path: string): string {
  return isDir(path) ? join(path, 'main.wit') : path; // not on disk (an in-memory reader) — as written
}

function isDir(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}
