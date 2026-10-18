// Template substitution: walk a clone of a definition's body, replacing
// `::name::` with the captured value (re-parsed as Wit unless literal) and
// `::body::` / `...` with the use's body. Nested uses keep their place for
// the expander to expand; their params get captures filled in (B11).
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import type {
  Block, Condition, DataValue, EachStatement, IfStatement, Inline, Loc, NodeUse, Paragraph, Text,
} from '@witlang/parser';
import { parse, splitArgs } from '@witlang/parser';
import { isCoreBlockName } from './core-vocab.js';
import { ExpanderError, RuntimeErrorCode } from './errors.js';

// ---------------------------------------------------------------------------
// Substitute Interpolation + BodySlot across a body.
// ---------------------------------------------------------------------------

export function substituteAll(
  items: readonly (Block | Inline)[],
  env: Map<string, string>,
  bodyContent: readonly (Block | Inline)[],
): (Block | Inline)[] {
  const out: (Block | Inline)[] = [];
  for (const item of items) {
    for (const s of substituteOne(item, env, bodyContent)) out.push(s);
  }
  return out;
}

function substituteOne(
  item: Block | Inline,
  env: Map<string, string>,
  bodyContent: readonly (Block | Inline)[],
): (Block | Inline)[] {
  if (item.kind === 'interpolation') {
    // W-8: an unset capture used to silently substitute empty. Now: throw
    // E_UNRESOLVED_REFERENCE so the caller at the use site knows it
    // missed a required param. Pre-existing tests rely on substituting
    // empty when env carries an explicitly-empty string (flag params,
    // empty quoted strings), so the missing-key check is "name not in
    // env at all", not "value is empty".
    if (!env.has(item.name)) {
      throw new ExpanderError(
        RuntimeErrorCode.E_UNRESOLVED_REFERENCE,
        `Missing required capture "${item.name}" at @${item.name}`,
        item.loc,
      );
    }
    return expandInterpolationValue(env.get(item.name) ?? '', item.loc);
  }
  if (item.kind === 'bodySlot') {
    // W-3a: trim leading/trailing whitespace from the body content's
    // first/last Text nodes before splicing. The use-site syntax
    // `@x Yell x@` carries spaces around `Yell` from the prose lex,
    // which would survive into the def's `*...*` wrap as `* Yell *`.
    return trimBodyEdges(structuredClone(bodyContent) as (Block | Inline)[]);
  }
  if (item.kind === 'paragraph') {
    return substituteParagraph(item, env, bodyContent);
  }
  if (item.kind === 'ifStatement' || item.kind === 'eachStatement') {
    return substituteStatement(item, env, bodyContent);
  }
  return [substituteContainer(item, env, bodyContent)];
}

// B12: captures and `::body::` inside `(if)` / `(each)` in a definition
// body are substituted like anywhere else. A condition on a capture
// (`(if ::met::)`) is decided here, from the bound value, and the
// statement is replaced by its chosen branch.
function substituteStatement(
  stmt: IfStatement | EachStatement, env: Map<string, string>,
  bodyContent: readonly (Block | Inline)[],
): (Block | Inline)[] {
  const sub = (blocks: Block[]): Block[] => substituteAll(blocks, env, bodyContent) as Block[];
  if (stmt.kind === 'eachStatement') return [{ ...stmt, body: sub(stmt.body) }];
  const decided = captureCondition(stmt.cond, env);
  if (decided === true) return sub(stmt.then);
  if (decided === false) return stmt.else === undefined ? [] : sub(stmt.else);
  return [{ ...stmt, then: sub(stmt.then), else: stmt.else && sub(stmt.else) }];
}

// The env key holding the data a capture's lone `@ref` value names.
export function conditionKey(name: string): string {
  return `${name}\u0000value`;
}

// true / false for a condition on a capture; null when it tests data.
function captureCondition(cond: Condition, env: Map<string, string>): boolean | null {
  const path = cond.kind === 'existenceCondition' ? cond.path : cond.left;
  if (path.capture !== true) return null;
  const name = path.segments[0]!;
  const value = (env.get(conditionKey(name)) ?? env.get(name) ?? '').trim();
  if (cond.kind === 'existenceCondition') return !['', 'false', 'null', '0'].includes(value);
  return value === scalarText(cond.right);
}

function scalarText(v: DataValue): string {
  if (v.kind === 'nullValue') return 'null';
  if (v.kind === 'stringValue' || v.kind === 'numberValue' || v.kind === 'booleanValue') {
    return String(v.value);
  }
  return '';
}

// M17.block-aware-capture-substitution: re-parse a captured raw-string
// value as a FULL document (not just inline). The form-fill / pipe /
// parens / record-arg parser captures values verbatim (per M15-followup),
// so emphasis markers, `@-refs`, headings, lists, and paragraph breaks
// all remain literal in the captured string. At expand time we re-run
// the full parser so block-level constructs (`@h1 ... h1@`, lists,
// tables, multi-paragraph prose) become real AST nodes instead of
// flattening to literal text.
//
// Splicing rules (the caller decides positional fit):
//   - Empty value → empty splice (no-op).
//   - Single-paragraph value → that paragraph's inlines (back-compat with
//     the prior `parseInlineFromText` behaviour at inline sites).
//   - Single non-paragraph block → that block alone.
//   - Multi-block value → all blocks as a sequence.
// At an inline site (inside a Paragraph), the enclosing Paragraph is
// split around any Block-kinded items by `substituteParagraph`. At a
// strict inline-only site (inside `_emphasis_` / `*bold*`), only inline
// content from the first parsed paragraph is taken — block-shaped
// content there is a context mismatch and is dropped.
//
// Edge cases:
//   - Pure plain text → single Text node, unchanged from prior behaviour.
//   - `_x_` / `*x*` → Italic / Bold nodes, unchanged from prior behaviour.
//   - `@ref` → NodeUse, which the caller's walker will recursively expand.
//   - `<% expr %>` → ScriptBlock — handled by the script-runner phase.
export function expandInterpolationValue(value: string, loc: Loc): (Block | Inline)[] {
  if (value.length === 0) return [];
  const doc = parse(value, loc.file);
  if (doc.children.length === 0) return [textNode(value, loc)];
  const only = doc.children.length === 1 ? doc.children[0]! : null;
  if (only?.kind === 'paragraph') {
    return (only as Paragraph).children as (Block | Inline)[];
  }
  // A value that is one use on its own (`@weil.author`, `@weil`) parses as
  // a lone block use; as a substituted value it is inline content, unless
  // it names a block-level core element (`@h1 … h1@`).
  if (only?.kind === 'nodeUse' && !isCoreBlockName((only as NodeUse).name)) {
    return [{ ...(only as NodeUse), inline: true }];
  }
  return doc.children as (Block | Inline)[];
}

function substituteContainer(
  item: Block | Inline,
  env: Map<string, string>,
  bodyContent: readonly (Block | Inline)[],
): Block | Inline {
  if (item.kind === 'italic' || item.kind === 'bold') {
    return { ...item, children: substituteInlines(item.children, env, bodyContent) };
  }
  if (item.kind !== 'nodeUse') return item;
  const use = substituteParams(item, env);
  if (use.body === null) return use;
  return { ...use, body: substituteAll(use.body, env, bodyContent) };
}

// B11: `::name::` inside a nested use's params — `@img(src: ::src::)` in a
// definition body — takes the captured value. The raw `(…)` text is
// re-split afterwards so typed values (`[a, b]`, numbers) are re-read.
function substituteParams(use: NodeUse, env: Map<string, string>): NodeUse {
  if (use.argsRaw !== undefined) {
    const argsRaw = fillCaptures(use.argsRaw, env);
    if (argsRaw === use.argsRaw) return use;
    return { ...use, argsRaw, params: splitArgs(argsRaw, null, use.loc) };
  }
  if (!use.params.some((p) => p.value.includes('::'))) return use;
  return { ...use, params: use.params.map((p) => ({ ...p, value: fillCaptures(p.value, env) })) };
}

function fillCaptures(text: string, env: Map<string, string>): string {
  return text.replace(/::([A-Za-z_][\w-]*)::/g, (m, name: string) => env.get(name) ?? m);
}

// Substitute interpolations inside a Paragraph's children. If any
// interpolation expands to a Block-kinded item (e.g. a captured value
// that parsed as `@h1 ... h1@` or as multiple paragraphs), the enclosing
// Paragraph is split into a sequence of blocks around those items —
// inline runs are re-wrapped in fresh Paragraphs that carry the original
// loc. If no Block items appear the original Paragraph shape is preserved.
function substituteParagraph(
  p: Paragraph,
  env: Map<string, string>,
  bodyContent: readonly (Block | Inline)[],
): (Block | Inline)[] {
  const mixed: (Block | Inline)[] = [];
  const inlineSlot = p.children.some((c) => c.kind !== 'bodySlot' && !isBlankText(c));
  for (const child of p.children) {
    const inlineChild = (child.kind === 'bodySlot' && inlineSlot) || isInlineStatement(child);
    const out = substituteOne(child, env, bodyContent);
    for (const s of inlineChild ? flattenParagraphs(out) : out) mixed.push(s);
  }
  if (!mixed.some((n) => isBlockShape(n))) {
    return [{ ...p, children: mixed as Inline[] }];
  }
  return liftMixedToBlocks(mixed, p.loc);
}

// `::body::` written inside a line of prose ("stopped: ::body::") takes a
// one-paragraph body as inline content, so the line isn't split.
function inlineBody(body: (Block | Inline)[]): (Block | Inline)[] {
  const content = body.filter((n) => !isBlankText(n));
  if (content.length === 1 && content[0]!.kind === 'paragraph') {
    return (content[0] as Paragraph).children;
  }
  return body;
}

function isInlineStatement(n: Block | Inline): boolean {
  return (n.kind === 'ifStatement' || n.kind === 'eachStatement') && n.inline === true;
}

// An inline statement's chosen branch (or an inline `::body::`) is this
// line's content: its paragraphs splice in as inlines.
function flattenParagraphs(items: (Block | Inline)[]): (Block | Inline)[] {
  return items.flatMap((n): (Block | Inline)[] => (n.kind === 'paragraph' ? n.children : [n]));
}

function isBlankText(n: Block | Inline): boolean {
  return n.kind === 'text' && (n as Text).value.trim() === '';
}

// An inline script, comment or statement (`C: <% n %> x.`) is prose
// content, not a block.
function isBlockShape(node: Block | Inline): boolean {
  return BLOCK_KINDS.has(node.kind) && (node as { inline?: boolean }).inline !== true;
}

const BLOCK_KINDS = new Set<string>([
  'paragraph',
  'comment',
  'nodeDef',
  'dataDef',
  'reference',
  'ifStatement',
  'eachStatement',
  'scriptBlock',
]);

// Lift a mixed sequence of Block/Inline items into a flat Block[]: runs
// of inlines re-wrap into a Paragraph (carrying the original paragraph
// loc), block items emit on their own. Mirrors the `spliceAsBlocks`
// helper in expander.ts but operates locally during template
// substitution before the expander walks the splice.
function liftMixedToBlocks(
  mixed: readonly (Block | Inline)[],
  loc: Loc,
): (Block | Inline)[] {
  const out: (Block | Inline)[] = [];
  let run: Inline[] = [];
  const flush = (): void => {
    if (run.length === 0) return;
    out.push({ kind: 'paragraph', children: run, loc: structuredClone(loc) });
    run = [];
  };
  for (const node of mixed) {
    if (isBlockShape(node)) {
      flush();
      out.push(node);
    } else {
      run.push(node as Inline);
    }
  }
  flush();
  return out;
}

// Substitute inlines at a strict inline-only site (inside emphasis).
// Any block-shaped items from a capture expansion are dropped here —
// emphasis can't contain block content — to keep the AST well-formed.
function substituteInlines(
  items: readonly Inline[],
  env: Map<string, string>,
  bodyContent: readonly (Block | Inline)[],
): Inline[] {
  const out: Inline[] = [];
  for (const item of items) {
    for (const s of substituteOne(item, env, bodyContent)) {
      if (isBlockShape(s)) continue;
      out.push(s as Inline);
    }
  }
  return out;
}


export function textNode(value: string, loc: Loc): Text {
  return { kind: 'text', value, loc: structuredClone(loc) };
}


// W-3a: trim leading/trailing whitespace on the first/last Text nodes
// of a body-slot splice. Recurses into a leading/trailing Paragraph so
// `@x Yell x@` → `[Paragraph([Text("Yell")])]` not `[Paragraph([Text(" Yell ")])]`.
// Drops empty Text nodes at the edges.
function trimBodyEdges(items: (Block | Inline)[]): (Block | Inline)[] {
  if (items.length === 0) return items;
  trimLeading(items);
  trimTrailing(items);
  return items;
}

function trimLeading(items: (Block | Inline)[]): void {
  while (items.length > 0) {
    const first = items[0]!;
    if (first.kind === 'text') {
      const trimmed = (first as Text).value.replace(/^[ \t\n]+/, '');
      if (trimmed.length === 0) { items.shift(); continue; }
      (first as Text).value = trimmed;
      return;
    }
    if (first.kind === 'paragraph') {
      trimLeading((first as Paragraph).children as (Block | Inline)[]);
      return;
    }
    return;
  }
}

function trimTrailing(items: (Block | Inline)[]): void {
  while (items.length > 0) {
    const last = items[items.length - 1]!;
    if (last.kind === 'text') {
      const trimmed = (last as Text).value.replace(/[ \t\n]+$/, '');
      if (trimmed.length === 0) { items.pop(); continue; }
      (last as Text).value = trimmed;
      return;
    }
    if (last.kind === 'paragraph') {
      trimTrailing((last as Paragraph).children as (Block | Inline)[]);
      return;
    }
    return;
  }
}

