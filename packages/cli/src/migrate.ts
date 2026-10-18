// `wit migrate` — rewrite Wit 0.2 syntax as 0.3, keeping the meaning.
//
// The rewrite works on the token stream (stray markers already demoted to
// prose), so it needs none of the 0.2 parser and keeps working once that
// syntax is gone:
//
//   @x |k v| |f!|          → @x(k: v, f: true)
//   @x { k: v, n - 2 }     → @x(k: v, n: 2)
//   @a(href url)           → @a(href: url)        (declared names only)
//   @x k:v body x@         → @x(k: v) body x@
//   @x⏎ k: v⏎ x@           → @x(⏎ k: v⏎ )
//   #x ||a, b||            → #x(a, b)
//   ...  (in a definition) → ::body::
//   { k - v }              → { k: v }
//   (if @x equals v)       → (if @x is v)
//
// A positional value for a definition without a header is named from the
// definition's captures, as 0.2 bound it. Mid-body pipe switching has no
// 0.3 form; it is left in place and reported.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import { parserTokens, type Token } from '@witlang/parser';

import { migrateDef, scanDefsInTokens, type DefTable } from './migrate-defs.js';
import { applyEdits, lineCol, type Edit } from './migrate-text.js';
import { migrateUse } from './migrate-uses.js';

export type { DefInfo, DefTable } from './migrate-defs.js';

export interface MigrateOptions {
  defs: DefTable;
  closeless?: Iterable<string>;
}

export interface MigrateWarning { line: number; col: number; message: string; }

export interface MigrateResult { output: string; warnings: MigrateWarning[]; }

export interface MigrateCtx {
  src: string;
  tokens: Token[];
  edits: Edit[];
  warnings: MigrateWarning[];
  defs: DefTable;
  consumed: Set<number>; // pipe tokens already rewritten as params
}

export function migrate(source: string, file: string, opts: MigrateOptions): MigrateResult {
  const src = source.replace(/\r\n?/g, '\n');
  const ctx: MigrateCtx = {
    src, tokens: parserTokens(src, file, opts.closeless ?? []),
    edits: [], warnings: [], defs: opts.defs, consumed: new Set(),
  };
  let i = 0;
  while (i < ctx.tokens.length) i = step(ctx, i);
  return { output: applyEdits(src, ctx.edits), warnings: ctx.warnings };
}

function step(ctx: MigrateCtx, i: number): number {
  const tok = ctx.tokens[i]!;
  if (ctx.consumed.has(i)) return i + 1; // moved into a use's params as written
  if (tok.kind === 'nodeOpen') return migrateUse(ctx, i);
  if (tok.kind === 'hashOpen') migrateDef(ctx, i);
  else if (tok.kind === 'bodySlotMarker') replace(ctx, tok, '::body::');
  else if (tok.kind === 'keyword' && tok.name === 'equals') replace(ctx, tok, 'is');
  else if (tok.kind === 'pipeOpen' && !ctx.consumed.has(i)) {
    warn(ctx, tok.loc.offset, 'mid-body pipe switching has no 0.3 form — rewrite it by hand');
  }
  return i + 1;
}

function replace(ctx: MigrateCtx, tok: Token, text: string): void {
  ctx.edits.push({ start: tok.loc.offset, end: tok.loc.offset + tok.loc.length, text });
}

export function warn(ctx: MigrateCtx, offset: number, message: string): void {
  ctx.warnings.push({ ...lineCol(ctx.src, offset), message });
}

// The definitions across every file being migrated: their captures, and
// whether a header (or 0.2 capture list) fixes their order.
export function scanDefs(sources: readonly string[], closeless: Iterable<string> = []): DefTable {
  const table = new Map<string, { captures: string[]; header: boolean }>();
  const names = [...closeless];
  for (const src of sources) {
    try {
      scanDefsInTokens(parserTokens(src, '<scan>', names), src, table);
    } catch {
      // A file that does not lex contributes no definitions.
    }
  }
  return table;
}
