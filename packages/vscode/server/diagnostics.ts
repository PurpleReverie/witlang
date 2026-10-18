// Convert WitError / ResolverError → LSP Diagnostic.
// Two entry points: parseAndDiagnose (legacy, parse-only) and
// diagnosticsFromState (new — emits parse + resolve errors).

import {
  DiagnosticSeverity,
  type Diagnostic,
} from 'vscode-languageserver/node';
import { parse, WitError, type Document } from '@witlang/parser';
import { collectWarnings, ResolverError } from '@witlang/runtime';
import { realpathSync } from 'node:fs';
import { basename, dirname, resolve as resolvePath } from 'node:path';
import type { DocumentState } from './document-cache.js';
import { fsPathFromUri, uriFromFsPath } from './cross-file.js';

export interface ParseOutcome {
  ast: Document | null;
  diagnostics: Diagnostic[];
}

export function parseAndDiagnose(text: string, uri: string): ParseOutcome {
  try {
    const ast = parse(text, uri);
    return { ast, diagnostics: [] };
  } catch (err) {
    return { ast: null, diagnostics: [toDiagnostic(err)] };
  }
}

export function diagnosticsFromState(state: DocumentState): Diagnostic[] {
  const out: Diagnostic[] = [];
  for (const err of state.parseErrors) out.push(witErrorToDiagnostic(err));
  for (const err of state.resolveErrors) {
    if (!(err instanceof ResolverError) && !(err instanceof WitError)) continue;
    out.push(inThisFile(err.loc.file, state) ? locToDiag(err.code, err.message, err.loc) : foreign(err, state));
  }
  return [...out, ...warnings(state)];
}

// Warnings (W_UNUSED_DEFINITION, W_SUSPECT_PARAM) in this file, once it
// resolves cleanly — a stale last-good resolve would point at old text.
function warnings(state: DocumentState): Diagnostic[] {
  if (state.resolved === null || state.parseErrors.length > 0 || state.resolveErrors.length > 0) return [];
  return collectWarnings(state.resolved)
    .filter((w) => inThisFile(w.loc.file, state))
    .map((w) => ({ ...locToDiag(w.code, w.message, w.loc), severity: DiagnosticSeverity.Warning }));
}

function inThisFile(file: string, state: DocumentState): boolean {
  return file === state.uri || file === fsPathFromUri(state.uri) || file === '<inline>';
}

// T2: an error in a referenced file is shown on the `reference` line that
// brings that file in (the first reference, when it arrives transitively),
// naming the real file and position, with a link to it.
function foreign(err: WitError | ResolverError, state: DocumentState): Diagnostic {
  const ref = referenceLine(err.loc.file, state);
  const where = `${basename(err.loc.file)}:${err.loc.line}:${err.loc.col}`;
  const diag = locToDiag(err.code, `${where}: ${err.message}`, ref ?? { line: 1, col: 1, length: 1 });
  diag.relatedInformation = [{
    location: { uri: uriFromFsPath(err.loc.file), range: locToDiag('', '', err.loc).range },
    message: err.message,
  }];
  return diag;
}

function referenceLine(file: string, state: DocumentState): { line: number; col: number; length: number } | null {
  const refs = (state.parsed?.children ?? []).filter((b) => b.kind === 'reference');
  const root = fsPathFromUri(state.uri);
  const direct = refs.find((r) => root !== null && realOr(resolvePath(dirname(root), (r as { path: string }).path)) === file);
  return (direct ?? refs[0])?.loc ?? null;
}

function realOr(p: string): string {
  try { return realpathSync.native(p); } catch { return p; }
}

function toDiagnostic(err: unknown): Diagnostic {
  if (err instanceof WitError) return witErrorToDiagnostic(err);
  const message = err instanceof Error ? err.message : String(err);
  return {
    severity: DiagnosticSeverity.Error,
    range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } },
    message,
    source: 'wit',
  };
}

function witErrorToDiagnostic(err: WitError): Diagnostic {
  return locToDiag(err.code, err.message, err.loc);
}

function locToDiag(
  code: string,
  message: string,
  loc: { line: number; col: number; length: number },
): Diagnostic {
  const line = Math.max(0, loc.line - 1);
  const col = Math.max(0, loc.col - 1);
  const len = Math.max(1, loc.length);
  return {
    severity: DiagnosticSeverity.Error,
    range: {
      start: { line, character: col },
      end: { line, character: col + len },
    },
    message,
    code,
    source: 'wit',
  };
}
