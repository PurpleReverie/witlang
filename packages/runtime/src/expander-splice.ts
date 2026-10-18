// Splice helpers for the expander: how a mix of blocks and inlines from
// a use's expansion lands at block position, at inline position, or
// between lifted blocks. Pure functions over AST nodes.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import type { Block, Inline, Loc, NodeUse, Paragraph, Text } from '@witlang/parser';

import { isCoreBlockName } from './core-vocab.js';
import type { Splice } from './expander-inline.js';

// Convert a Splice (mixed Block/Inline) returned by NodeUse expansion
// into Block[]. Block items pass through; runs of inline items
// accumulate into a single Paragraph so the rendered output stays a
// coherent line rather than fragmenting on every text/interpolation
// boundary (e.g. `::author:: (::year::).` after substitution should be
// one paragraph, not seven).
export function spliceAsBlocks(splice: Splice): Block[] {
  const out: Block[] = [];
  let run: Inline[] = [];
  let runLoc: Loc | null = null;
  const flush = (): void => {
    if (run.length === 0) return;
    out.push(paragraphOrLoneUse(run, runLoc ?? run[0]!.loc));
    run = [];
    runLoc = null;
  };
  for (const node of splice) {
    if (isBlockKind(node.kind) && node.kind !== 'nodeUse') {
      flush();
      out.push(node as Block);
      continue;
    }
    if (isLiftedUse(node)) {
      flush();
      out.push(node as Block);
      continue;
    }
    if (runLoc === null) runLoc = node.loc;
    run.push(node as Inline);
  }
  flush();
  return out;
}

export function toInlines(node: Block | Inline): Inline[] {
  if (!isBlockKind(node.kind)) return [node as Inline];
  if (node.kind === 'nodeUse') return [node as NodeUse];
  // Paragraph or other block spliced at inline position — flatten its
  // inline children. Non-paragraph blocks (e.g. nested defs) wouldn't
  // appear in inline splices in practice; emit empty text as a guard.
  if (node.kind === 'paragraph') return [...(node as Paragraph).children];
  return [{ kind: 'text', value: '', loc: structuredClone(node.loc) }];
}

export function emptyTextAt(loc: Loc): Text {
  return { kind: 'text', value: '', loc: structuredClone(loc) };
}

// W-13: inline-position use of a block-form def must not split the
// surrounding paragraph. Walk the splice; any Paragraph items are
// inlined as their children (with a `' '` text separator between
// adjacent paragraphs so prose doesn't glue). Non-paragraph blocks
// inside an inline use are a context mismatch — drop them with an
// empty-text sentinel so the AST stays well-formed.
export function flattenSpliceForInline(splice: Splice, loc: Loc): Splice {
  const out: Splice = [];
  let pendingSep = false;
  for (const node of splice) {
    if (node.kind === 'paragraph') {
      if (pendingSep) out.push({ kind: 'text', value: ' ', loc: structuredClone(loc) });
      for (const c of (node as Paragraph).children) out.push(c);
      pendingSep = true;
      continue;
    }
    if (isBlockKind(node.kind) && node.kind !== 'nodeUse') {
      // Drop non-paragraph blocks at inline position (lists, headings, …).
      // The author shouldn't have a block-form def at inline position
      // emitting block content; emit nothing rather than corrupting
      // the surrounding paragraph.
      continue;
    }
    out.push(inlineUse(node));
    pendingSep = false;
  }
  return out;
}

const BLOCK_KINDS = new Set<string>([
  'paragraph',
  'comment',
  'nodeUse',
  'nodeDef',
  'dataDef',
  'reference',
  'ifStatement',
  'eachStatement',
  'scriptBlock',
]);

// A run of inlines left between lifted blocks becomes a paragraph — or,
// when it is one use on its own (an `@img` beside a lifted `@figcaption`),
// that use as a block, as the parser does for a lone use.
export function paragraphOrLoneUse(run: Inline[], loc: Loc): Block {
  const content = run.filter((n) => !(n.kind === 'text' && n.value.trim() === ''));
  const only = content.length === 1 ? content[0] : undefined;
  if (only?.kind === 'nodeUse') return { ...(only as NodeUse), inline: false };
  return { kind: 'paragraph', children: run, loc: structuredClone(loc) };
}

// A line break beside a lifted block leaves a space at that edge of the
// run (`untended. ` before `@two`); a paragraph's edges carry no space.
export function trimRunEdges(run: Inline[], afterLift: boolean, beforeLift: boolean): Inline[] {
  const out = [...run];
  const edge = (k: number, trim: (v: string) => string): void => {
    const n = out[k];
    if (n?.kind === 'text') out[k] = { ...n, value: trim(n.value) };
  };
  if (afterLift) edge(0, (v) => v.trimStart());
  if (beforeLift) edge(out.length - 1, (v) => v.trimEnd());
  return out.filter((n) => !(n.kind === 'text' && n.value === '' && (afterLift || beforeLift)));
}

// B7: an inline statement's branch or loop iterations come back as
// blocks; their paragraphs are this line's content, so splice them in.
export function inlineStatementSplice(blocks: Block[]): Splice {
  // A use standing alone in a branch (`(if @x) (em hi em) (end)`) is still
  // this line's content, unless it is a block-level element.
  return blocks.flatMap((b): Splice => (b.kind === 'paragraph' ? (b as Paragraph).children : [inlineUse(b)]));
}

// R10: a use spliced in from an inline use's definition (`@a(…) ::label:: a@`
// as the whole body of `#link`) is inline content there — unless it is a
// block-level core element.
export function inlineUse(node: Block | Inline): Block | Inline {
  if (node.kind !== 'nodeUse') return node;
  const use = node as NodeUse;
  return use.inline || isCoreBlockName(use.name) ? use : { ...use, inline: true };
}

// Raw bodies that are blocks wherever they're written: display math, a
// diagram, and page `<style>` / `<script>` (a <p> can't hold them).
const RAW_BLOCKS = new Set(['mathblock', 'diagram', 'style', 'script']);

// A use that leaves its paragraph: marked block by the parser, or a
// block-level core name (B9 — `Above.\n@hr\nBelow.` is three blocks).
export function isLiftedUse(node: Block | Inline): boolean {
  if (node.kind !== 'nodeUse') return false;
  const use = node as NodeUse;
  if (use.access !== undefined && use.access.length > 0) return !use.inline; // data, never a core element
  return !use.inline || (use.raw !== true && isCoreBlockName(use.name)) ||
    (use.raw === true && RAW_BLOCKS.has(use.name));
}

export function isBlockKind(kind: string): boolean {
  return BLOCK_KINDS.has(kind);
}

// A core inline element or an unresolved data reference standing alone at
// the top of the document (`@em in em@`, `@a(href: …) link a@`,
// `@title.subtitle` as its own paragraph) is prose: it renders inside a
// paragraph, not as a bare inline element.
const INLINE_CORE = new Set([
  'em', 'strong', 'code', 'u', 's', 'sub', 'sup', 'mark', 'small', 'a', 'span', 'cite',
]);

export function paragraphForInlineCore(block: Block): Block {
  if (block.kind !== 'nodeUse') return block;
  // Inline math (`@@math … math@@`) alone in its paragraph is prose too.
  const inlineMath = block.raw === true && block.name === 'math';
  if (block.raw === true && !inlineMath) return block;
  const dataRef = block.access !== undefined && block.access.length > 0;
  if (!dataRef && !inlineMath && !INLINE_CORE.has(block.name)) return block;
  const use: NodeUse = { ...block, inline: true };
  return { kind: 'paragraph', children: [use], loc: structuredClone(block.loc) };
}
