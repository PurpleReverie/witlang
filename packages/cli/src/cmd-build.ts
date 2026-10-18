// `wit build <file> [-o output.{html,md}] [--format html|md] [--fragment]`
// — parse + resolve + expand the file then render it. Output format is
// inferred from the -o path extension when present, or taken from
// --format. The default (no -o, no --format) is HTML on stdout.
//
// HTML output defaults to a complete, self-contained styled document
// (doctype + <head> + inlined theme). Pass --fragment to emit just the
// bare `<article class="wit-doc">…</article>` for embedding.

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import type { ExpandedDocument } from '@witlang/runtime';
import { renderHtml, rawThemeCss, type RenderHtmlOptions } from '@witlang/render-html';
import { renderMarkdown } from '@witlang/render-markdown';
import { compile, formatStageError, formatWarnings } from './pipeline.js';
import { PAPER_NAMES, paperSize, withPaper } from './paper.js';
import { templateList, templateName, withTemplate } from './template.js';
import type { CliIo } from './bin.js';

export type OutputFormat = 'html' | 'md' | 'pdf';

export interface BuildArgs {
  file: string;
  outPath: string | undefined;
  format: OutputFormat;
  fragment: boolean;
  raw: boolean;
  sourcesPath: string | undefined;
  envPath: string | undefined;
  allowExec: boolean;
  paper?: string; // a CSS page size (`A4`), from --paper
  template?: string; // a bundled template, from --template
}

export function runBuild(args: readonly string[], io: CliIo): number {
  const raw = collectRawArgs(args, io);
  if (raw === null) return 2;
  if (raw.file === undefined) {
    io.stderr('wit build: missing <file>\n');
    return 2;
  }
  const format = resolveFormat(raw, io);
  if (format === null) return 1;
  const parsed: BuildArgs = {
    file: raw.file,
    outPath: raw.outPath,
    format,
    fragment: raw.fragment,
    raw: raw.raw,
    sourcesPath: raw.sourcesPath,
    envPath: raw.envPath,
    allowExec: raw.allowExec,
    paper: raw.paper,
    template: raw.template,
  };
  const source = readSource(parsed.file, io);
  if (source === null) return 1;
  return performBuild(parsed, source, io);
}

interface RawArgs {
  file: string | undefined;
  outPath: string | undefined;
  format: OutputFormat | undefined;
  fragment: boolean;
  raw: boolean;
  sourcesPath: string | undefined;
  envPath: string | undefined;
  allowExec: boolean;
  paper?: string;
  template?: string;
}

function collectRawArgs(args: readonly string[], io: CliIo): RawArgs | null {
  const raw: RawArgs = {
    file: undefined,
    outPath: undefined,
    format: undefined,
    fragment: false,
    raw: false,
    sourcesPath: undefined,
    envPath: undefined,
    allowExec: false,
  };
  for (let i = 0; i < args.length; i++) {
    const next = applyArg(args, i, raw, io);
    if (next === null) return null;
    i = next;
  }
  return raw;
}

function applyArg(args: readonly string[], i: number, raw: RawArgs, io: CliIo): number | null {
  const a = args[i]!;
  if (a === '-o' || a === '--out') {
    raw.outPath = args[i + 1];
    if (raw.outPath === undefined) { io.stderr('wit build: -o requires a path\n'); return null; }
    return i + 1;
  }
  if (a === '--format') {
    const parsed = parseFormatFlag(args[i + 1], io);
    if (parsed === null) return null;
    raw.format = parsed;
    return i + 1;
  }
  if (a === '--fragment') { raw.fragment = true; return i; }
  if (a === '--raw') { raw.raw = true; return i; }
  if (a === '--sources') {
    raw.sourcesPath = args[i + 1];
    if (raw.sourcesPath === undefined) { io.stderr('wit build: --sources requires a path\n'); return null; }
    return i + 1;
  }
  if (a === '--env') {
    raw.envPath = args[i + 1];
    if (raw.envPath === undefined) { io.stderr('wit build: --env requires a path\n'); return null; }
    return i + 1;
  }
  if (a === '--allow-exec') { raw.allowExec = true; return i; }
  if (a === '--paper') {
    const size = paperSize(args[i + 1]);
    if (size === null) { io.stderr(`wit build: --paper takes one of ${PAPER_NAMES}\n`); return null; }
    raw.paper = size;
    return i + 1;
  }
  if (a === '--template') {
    const name = templateName(args[i + 1]);
    if (name === null) { io.stderr(`wit build: --template takes one of ${templateList()}\n`); return null; }
    raw.template = name;
    return i + 1;
  }
  if (raw.file === undefined) { raw.file = a; return i; }
  io.stderr(`wit build: unexpected arg "${a}"\n`);
  return null;
}

function parseFormatFlag(value: string | undefined, io: CliIo): OutputFormat | null {
  if (value === undefined) {
    io.stderr('wit build: --format requires html|md|pdf\n');
    return null;
  }
  if (value === 'html' || value === 'md' || value === 'pdf') return value;
  io.stderr(`wit build: --format must be html, md or pdf (got "${value}")\n`);
  return null;
}

function resolveFormat(raw: RawArgs, io: CliIo): OutputFormat | null {
  if (raw.format !== undefined) return raw.format;
  if (raw.outPath === undefined) return 'html';
  const inferred = formatForExtension(raw.outPath);
  if (inferred !== null) return inferred;
  io.stderr(
    `wit build: E_UNKNOWN_OUTPUT_FORMAT: cannot infer format from "${raw.outPath}". ` +
      `Use .html/.htm/.md/.markdown/.pdf, or pass --format html|md|pdf.\n`,
  );
  return null;
}

function formatForExtension(outPath: string): OutputFormat | null {
  const ext = path.extname(outPath).toLowerCase();
  if (ext === '.html' || ext === '.htm') return 'html';
  if (ext === '.md' || ext === '.markdown') return 'md';
  if (ext === '.pdf') return 'pdf';
  return null;
}

function readSource(file: string, io: CliIo): string | null {
  try { return fs.readFileSync(file, 'utf8'); }
  catch (err) {
    io.stderr(`wit build: cannot read ${file}: ${(err as Error).message}\n`);
    return null;
  }
}

function performBuild(args: BuildArgs, source: string, io: CliIo): number {
  let expanded: ExpandedDocument;
  try {
    expanded = compile(args.file, withTemplate(source, args.template), args);
  } catch (err) {
    io.stderr(formatStageError(err, args.file, 'build'));
    return 1;
  }
  io.stderr(formatWarnings(expanded.warnings, args.file));
  if (args.format === 'pdf') return emitPdf(expanded, args, io);
  const rendered = args.format === 'md'
    ? renderMarkdown(expanded)
    : withPaper(renderHtml(expanded, htmlOptions(args)), args.fragment ? undefined : args.paper);
  return emit(rendered, args.outPath, io);
}

// HTML render options — three pathways:
//   default    → self-contained styled document (batteries-included theme).
//   --raw      → a full document with only a mechanical reset, so the file
//                styles everything itself via @@style + wrapping nodes.
//   --fragment → the bare <article> only, for embedding elsewhere.
// The <title> comes from the source filename.
function htmlOptions(args: BuildArgs): RenderHtmlOptions | undefined {
  if (args.fragment) return undefined;
  const opts: RenderHtmlOptions = { mode: 'document', title: titleFromPath(args.file) };
  if (args.raw) opts.css = rawThemeCss;
  return opts;
}

// PDF output — render the same self-contained document (default theme, or
// the reset-only `--raw` base), then paginate it with a headless system
// Chrome/Chromium. No npm dependency: we drive an already-installed browser.
// Both paths are for PDF — default gives a Word-like document, `--raw`
// gives a fully author-designed page (its own `@page` rules in `@@style`).
function emitPdf(
  expanded: ExpandedDocument, args: BuildArgs, io: CliIo,
): number {
  if (args.outPath === undefined) {
    io.stderr('wit build: PDF output needs an -o <file.pdf> path\n');
    return 1;
  }
  const chrome = findChrome();
  if (chrome === null) {
    io.stderr(
      'wit build: no headless Chrome/Chromium found for PDF output. Install ' +
      'Google Chrome, or point WIT_CHROME at a browser executable. ' +
      '(Or render to .html and convert with your own tool.)\n',
    );
    return 1;
  }
  const html = renderHtml(expanded, {
    mode: 'document',
    title: titleFromPath(args.file),
    ...(args.raw ? { css: rawThemeCss } : {}),
  });
  // Chrome renders a temp file in the system temp dir, so relative asset
  // paths (images, etc.) in the document would resolve there and 404.
  // Anchor them to the document's own directory with a <base href>.
  const baseHref = pathToFileURL(path.dirname(path.resolve(args.file))).href + '/';
  const withBase = withPaper(html, args.paper).replace('<head>', `<head>\n<base href="${baseHref}">`);
  return runChromePdf(chrome, withBase, path.resolve(args.outPath), args.outPath, io);
}

function runChromePdf(
  chrome: string, html: string, outAbs: string, outLabel: string, io: CliIo,
): number {
  if (!prepareOutput(outAbs, io)) return 1;
  const tmpHtml = path.join(os.tmpdir(), `wit-${process.pid}-${Date.now()}.html`);
  try {
    fs.writeFileSync(tmpHtml, html, 'utf8');
    const res = spawnSync(chrome, [
      '--headless=new', '--disable-gpu', '--no-sandbox',
      '--no-pdf-header-footer', '--generate-pdf-document-outline', `--print-to-pdf=${outAbs}`,
      pathToFileURL(tmpHtml).href,
    ], { stdio: 'ignore', timeout: 60_000 });
    if (res.status !== 0 || !fs.existsSync(outAbs)) {
      const why = res.error?.message ?? `chrome exit ${res.status ?? res.signal}`;
      io.stderr(`wit build: PDF generation failed (${why}).\n`);
      return 1;
    }
  } catch (err) {
    io.stderr(`wit build: PDF generation error: ${(err as Error).message}\n`);
    return 1;
  } finally {
    try { fs.unlinkSync(tmpHtml); } catch { /* best-effort cleanup */ }
  }
  io.stdout(`wrote ${outLabel}\n`);
  return 0;
}

// C20: a missing output folder is reported, and an old PDF is removed
// first — otherwise a Chrome that couldn't write left the stale file in
// place and the build reported success.
function prepareOutput(outAbs: string, io: CliIo): boolean {
  if (!fs.existsSync(path.dirname(outAbs))) {
    io.stderr(`wit build: the output folder ${path.dirname(outAbs)} does not exist\n`);
    return false;
  }
  try {
    fs.rmSync(outAbs, { force: true });
    return true;
  } catch (err) {
    io.stderr(`wit build: cannot replace ${outAbs}: ${(err as Error).message}\n`);
    return false;
  }
}

// Headless-capable browsers to try, in order. `WIT_CHROME`, when set,
// overrides the search entirely (no fallback) so it stays testable.
const CHROME_CANDIDATES: readonly string[] = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
];

function findChrome(): string | null {
  const override = process.env['WIT_CHROME'];
  if (override !== undefined && override !== '') {
    return fs.existsSync(override) ? override : null;
  }
  for (const candidate of CHROME_CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function titleFromPath(file: string): string {
  const base = path.basename(file);
  const ext = path.extname(base);
  return ext.length > 0 ? base.slice(0, -ext.length) : base;
}

function emit(rendered: string, outPath: string | undefined, io: CliIo): number {
  if (outPath === undefined) { io.stdout(rendered); return 0; }
  try {
    fs.writeFileSync(outPath, rendered, 'utf8');
    io.stdout(`wrote ${outPath}\n`);
    return 0;
  } catch (err) {
    io.stderr(`wit build: cannot write ${outPath}: ${(err as Error).message}\n`);
    return 1;
  }
}
