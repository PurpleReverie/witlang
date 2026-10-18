// Expander pass — turns a ResolvedDocument into an ExpandedDocument.
//
// Walks the resolved AST and for every NodeUse with a binding, splices
// the def's inlined body (Interpolation/BodySlot substituted) in place
// of the use. NodeDefs and DataDefs are dropped from the output (they
// were consumed during binding). ReferenceDirectives are also dropped —
// they're metadata, not renderable content. IfStatement/EachStatement
// remain untouched until M4.eval-conditions / M4.eval-iteration land.
//
// Loop guard: we maintain a per-NodeDef visit counter on the stack and
// throw E_EXPANSION_DEPTH_LIMIT after 256 nested expansions to catch
// runaway recursive defs.
//
// Bindings are re-resolved by name at expansion time (rather than reading
// the resolver's NodeUse→Binding side-table) because substituted bodies
// produce fresh NodeUse clones the side-table doesn't know about.

import type {
  Block,
  Inline,
  NodeUse,
  NodeDef,
  DataDef,
  DataValue,
  Paragraph,
  IfStatement,
  EachStatement,
  Loc,
  Text,
} from '@witlang/parser';
import type { ResolvedDocument } from './resolved-ast.js';
import type { ExpandedDocument } from './expanded-ast.js';
import { ExpanderError, RuntimeErrorCode } from './errors.js';
import { isCoreBlockName, isReservedNodeName } from './core-vocab.js';
import {
  expandNodeDef,
  expandDataValue,
  scalarToString,
  walkAccess,
  type Splice,
} from './expander-inline.js';
import { expandEntries, loopEntries } from './expander-entries.js';
import { evaluateCondition, resolveAccessPath, type DataLookups } from './expander-conditions.js';
import {
  createIterEnv,
  evalEachStatement,
  lookupIterEnv,
  lookupPosition,
  type IterEnv,
  type IterFrame,
} from './expander-iteration.js';
import { createLhBridge } from './lh-bridge.js';
import { rebindArgs, referencedScalars } from './expander-args.js';
import { runScripts } from './script-runner.js';
import { parse } from '@witlang/parser';
import { resolve } from './resolver.js';

const DEPTH_LIMIT = 256;

interface ExpandCtx {
  defs: Map<string, NodeDef>;
  dataDefs: Map<string, DataDef>;
  iterEnv: IterEnv;
  depth: number;
}

export function expand(resolved: ResolvedDocument): ExpandedDocument {
  const ctx: ExpandCtx = {
    defs: resolved.definitions,
    dataDefs: resolved.dataDefs,
    iterEnv: createIterEnv(),
    depth: 0,
  };
  const expanded: ExpandedDocument = {
    kind: 'expanded-document',
    children: expandBlocks(resolved.children, ctx),
    loc: structuredClone(resolved.loc),
  };
  const bridge = createLhBridge({
    expanded,
    resolved,
    parseAndExpand: (src) => {
      const sub = parse(src, '<inject>');
      const subResolved = resolve(sub);
      const subExpanded = expand(subResolved);
      return subExpanded.children;
    },
  });
  return runScripts(expanded, bridge);
}

function lookupsFromCtx(ctx: ExpandCtx): DataLookups {
  return { dataDefs: ctx.dataDefs, defs: ctx.defs, iterEnv: ctx.iterEnv };
}

// ---------------------------------------------------------------------------
// Block-level walk.
// ---------------------------------------------------------------------------

function expandBlocks(blocks: readonly Block[], ctx: ExpandCtx): Block[] {
  const out: Block[] = [];
  for (const block of blocks) {
    for (const b of expandBlock(block, ctx)) out.push(b);
  }
  return out;
}

function expandBlock(block: Block, ctx: ExpandCtx): Block[] {
  if (block.kind === 'nodeDef') return [];
  if (block.kind === 'dataDef') return [];
  if (block.kind === 'reference') return [];
  if (block.kind === 'nodeUse') return spliceAsBlocks(expandUse(block, ctx));
  if (block.kind === 'paragraph') return expandParagraphToBlocks(block, ctx);
  if (block.kind === 'ifStatement') return expandIf(block, ctx);
  if (block.kind === 'eachStatement') return expandEach(block, ctx);
  return [structuredClone(block) as Block];
}

// A Paragraph at block position whose children include block-level
// NodeUses (`inline=false`) — e.g. `@part_seven()` on its own line, or a
// `@dl` opening a block-bodied def body — must be split into separate
// blocks around those uses. Otherwise the use's block-shaped expansion
// (paragraphs, definition lists, ...) gets flattened into the surrounding
// paragraph's inline run and paragraph boundaries are lost. Splice items
// that arrive as Block kinds are emitted as their own Block; remaining
// inlines flush into a Paragraph chunk between them.
function expandParagraphToBlocks(p: Paragraph, ctx: ExpandCtx): Block[] {
  const out: Block[] = [];
  let run: Inline[] = [];
  const loc = p.loc;
  const flush = (beforeLift = false): void => {
    const trimmed = trimRunEdges(run, out.length > 0, beforeLift);
    run = [];
    if (trimmed.length > 0) out.push(paragraphOrLoneUse(trimmed, loc));
  };
  const emitSplice = (splice: Splice): void => {
    for (const node of splice) {
      if (isBlockKind(node.kind) && node.kind !== 'nodeUse') {
        flush(true);
        out.push(node as Block);
      } else if (isLiftedUse(node)) {
        flush(true);
        out.push(node as Block);
      } else {
        run.push(...toInlines(node));
      }
    }
  };
  for (const child of p.children) {
    // M17: every NodeUse in a Paragraph's children goes through
    // emitSplice so Block-kinded splice items (e.g. headings or extra
    // paragraphs from a re-parsed captured string at a DataDef field)
    // lift out of the surrounding Paragraph. Pre-M17 only block-flagged
    // uses took this path; inline uses fell through expandInline which
    // would flatten any block content to its inline children.
    if (child.kind === 'nodeUse') {
      emitSplice(expandUse(child as NodeUse, ctx));
      continue;
    }
    if (child.kind === 'ifStatement' || child.kind === 'eachStatement') {
      emitSplice(inlineStatementSplice(expandBlock(child as Block, ctx)));
      continue;
    }
    for (const i of expandInline(child, ctx)) run.push(i);
  }
  flush();
  if (out.length === 0) {
    return [{ kind: 'paragraph', children: [], loc: structuredClone(loc) }];
  }
  return out;
}

// Convert a Splice (mixed Block/Inline) returned by NodeUse expansion
// into Block[]. Block items pass through; runs of inline items
// accumulate into a single Paragraph so the rendered output stays a
// coherent line rather than fragmenting on every text/interpolation
// boundary (e.g. `::author:: (::year::).` after substitution should be
// one paragraph, not seven).
function spliceAsBlocks(splice: Splice): Block[] {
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

function expandIf(block: IfStatement, ctx: ExpandCtx): Block[] {
  const lookups = lookupsFromCtx(ctx);
  const branch = evaluateCondition(block.cond, lookups)
    ? block.then
    : (block.else ?? []);
  return expandBlocks(branch, ctx);
}

function expandEach(block: EachStatement, ctx: ExpandCtx): Block[] {
  const loop = {
    defs: ctx.defs,
    lookups: lookupsFromCtx(ctx),
    expandBody: (body: readonly Block[]) => expandBlocks(body, ctx),
    pushFrame: (frame: IterFrame) => ctx.iterEnv.push(frame),
    popFrame: () => {
      ctx.iterEnv.pop();
    },
  };
  const entries = loopEntries(block, ctx.defs);
  return entries === null ? evalEachStatement(block, loop) : expandEntries(block, entries, loop);
}

// ---------------------------------------------------------------------------
// Inline-level walk.
// ---------------------------------------------------------------------------

function expandInlines(items: readonly Inline[], ctx: ExpandCtx): Inline[] {
  const out: Inline[] = [];
  for (const item of items) {
    for (const i of expandInline(item, ctx)) out.push(i);
  }
  return out;
}

function expandInline(item: Inline, ctx: ExpandCtx): Inline[] {
  if (item.kind === 'nodeUse') return spliceAsInlines(expandUse(item, ctx));
  if (item.kind === 'italic' || item.kind === 'bold') {
    return [{ ...item, children: expandInlines(item.children, ctx) }];
  }
  return [structuredClone(item) as Inline];
}

function spliceAsInlines(splice: Splice): Inline[] {
  const out: Inline[] = [];
  for (const node of splice) {
    for (const i of toInlines(node)) out.push(i);
  }
  return out;
}

function toInlines(node: Block | Inline): Inline[] {
  if (!isBlockKind(node.kind)) return [node as Inline];
  if (node.kind === 'nodeUse') return [node as NodeUse];
  // Paragraph or other block spliced at inline position — flatten its
  // inline children. Non-paragraph blocks (e.g. nested defs) wouldn't
  // appear in inline splices in practice; emit empty text as a guard.
  if (node.kind === 'paragraph') return [...(node as Paragraph).children];
  return [{ kind: 'text', value: '', loc: structuredClone(node.loc) }];
}

// ---------------------------------------------------------------------------
// NodeUse expansion — the core of this task.
// ---------------------------------------------------------------------------

function expandUse(use: NodeUse, ctx: ExpandCtx): Splice {
  // `@@name ... name@@` literal node: opaque pass-through (never bound to a
  // def). A double-`@@` body still gets `{{path}}` interpolation; a frozen
  // triple-`@@@` body passes through fully verbatim.
  if (use.raw) return [expandRawUse(use, ctx)];
  const position = lookupPosition(ctx.iterEnv, use.name, use.access ?? []);
  if (position !== undefined) return expandIterRef({ ...use, access: undefined }, position);
  const iterValue = lookupIterEnv(ctx.iterEnv, use.name);
  if (iterValue !== undefined) return expandIterRef(use, iterValue);
  const def = ctx.defs.get(use.name);
  if (def !== undefined) {
    const splice = expandWithDef(use, def, ctx);
    // W-13: an inline-position use of a block-form def should splice
    // its content as inlines into the surrounding paragraph rather
    // than splitting it. Flatten any Paragraph children to their
    // inline runs; emit text(' ') between paragraphs so adjacent
    // ones stay separated visually.
    if (use.inline) return flattenSpliceForInline(splice, use.loc);
    return splice;
  }
  const data = ctx.dataDefs.get(use.name);
  if (data !== undefined) {
    const splice = expandDataValue(use, data.value);
    if (splice !== null) return splice;
    // Container without access path — defer per M1.11; pass through.
    return [structuredClone(use) as NodeUse];
  }
  if (isReservedNodeName(use.name)) {
    // Core vocab / @node — body still needs to be expanded so any
    // nested @-refs, ::interpolations::, or scripts get processed.
    return [expandReservedUse(use, ctx)];
  }
  throw new ExpanderError(
    RuntimeErrorCode.E_UNRESOLVED_REFERENCE,
    `Unresolved reference @${use.name}`,
    use.loc,
  );
}

// `{{ path }}` interpolation hole — the one active construct inside an
// `@@` raw body. Single braces (CSS, etc.) are left alone; only a doubled
// pair with a dotted handle path between substitutes.
const INTERP_HOLE = /\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}/g;

function expandRawUse(use: NodeUse, ctx: ExpandCtx): NodeUse {
  const clone = structuredClone(use) as NodeUse;
  if (clone.frozen === true || clone.body === null) return clone;
  clone.body = clone.body.map((child) =>
    child.kind === 'text'
      ? { ...child, value: interpolateRaw(child.value, ctx, child.loc) }
      : child,
  );
  return clone;
}

function interpolateRaw(text: string, ctx: ExpandCtx, loc: Loc): string {
  return text.replace(INTERP_HOLE, (_m, path: string) =>
    resolveInterpScalar(path, ctx, loc),
  );
}

function resolveInterpScalar(path: string, ctx: ExpandCtx, loc: Loc): string {
  const segments = path.split('.');
  const head = segments[0]!;
  // 1. iteration variable / data def (records, collections, typed scalars) —
  //    supports dotted access (`{{theme.accent}}`).
  const root = lookupIterEnv(ctx.iterEnv, head) ?? ctx.dataDefs.get(head)?.value;
  if (root !== undefined) {
    const value = walkAccess(root, segments.slice(1));
    const str = value === null ? null : scalarToString(value);
    if (str !== null) return str;
  }
  // 2. scalar node-def (`#name: value`) — bare name only.
  if (segments.length === 1) {
    const defStr = nodeDefScalar(ctx.defs.get(head));
    if (defStr !== null) return defStr;
  }
  throw new ExpanderError(
    RuntimeErrorCode.E_UNRESOLVED_REFERENCE,
    `Unresolved interpolation {{${path}}}`,
    loc,
  );
}

// A node-def whose body is plain text (`#accent: green`) is usable as a
// scalar; one with rich/templated body is not (returns null → unresolved).
function nodeDefScalar(def: NodeDef | undefined): string | null {
  if (def === undefined) return null;
  let out = '';
  for (const child of def.body) {
    if (child.kind !== 'text') return null;
    out += child.value;
  }
  return out;
}

function expandReservedUse(use: NodeUse, ctx: ExpandCtx): NodeUse {
  const clone = structuredClone(use) as NodeUse;
  resolveRefParams(clone, ctx);
  if (use.body === null) return clone;
  clone.body = expandSplice(use.body, ctx) as (typeof clone.body);
  return clone;
}

// A core-vocab param whose value is a bare data reference (`@sales`,
// `@report.rows`) is resolved against data defs / iteration and its
// DataValue stashed on `param.typedValue`. This is what lets
// `@table |rows @sales|` consume a loaded (or hand-written) collection —
// the renderer reads the typed value instead of re-parsing literal text.
const PARAM_REF = /^@([A-Za-z0-9_-]+)((?:\.[A-Za-z0-9_-]+)*)$/;

function resolveRefParams(use: NodeUse, ctx: ExpandCtx): void {
  for (const param of use.params) {
    if (param.typedValue !== undefined) continue;
    const m = PARAM_REF.exec(param.value.trim());
    if (m === null) continue;
    const head = m[1]!;
    const root = lookupIterEnv(ctx.iterEnv, head) ?? ctx.dataDefs.get(head)?.value;
    if (root === undefined) continue;
    const segments = m[2] ? m[2].split('.').filter((s) => s.length > 0) : [];
    const value = segments.length === 0 ? root : walkAccess(root, segments);
    if (value !== null) param.typedValue = value;
  }
}

function expandIterRef(use: NodeUse, value: DataValue): Splice {
  const splice = expandDataValue(use, value);
  if (splice !== null) return splice;
  // Container without access path inside iteration — defer per M1.11
  // (matches DataDef behavior). Emit empty text so the prose stays sane.
  return [emptyTextAt(use.loc)];
}

function emptyTextAt(loc: Loc): Text {
  return { kind: 'text', value: '', loc: structuredClone(loc) };
}

// W-13: inline-position use of a block-form def must not split the
// surrounding paragraph. Walk the splice; any Paragraph items are
// inlined as their children (with a `' '` text separator between
// adjacent paragraphs so prose doesn't glue). Non-paragraph blocks
// inside an inline use are a context mismatch — drop them with an
// empty-text sentinel so the AST stays well-formed.
function flattenSpliceForInline(splice: Splice, loc: Loc): Splice {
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

function expandWithDef(rawUse: NodeUse, def: NodeDef, ctx: ExpandCtx): Splice {
  const use = rebindArgs(rawUse, def);
  guardDepth(ctx, use);
  ctx.depth++;
  // M-W16: when captured params carry typed values (collection / record /
  // scalar), push them as an iteration-env frame so `(each @name)` and
  // `@name.field` inside the def body can resolve against the param.
  const lookups = lookupsFromCtx(ctx);
  const scalars = referencedScalars(use, (segments) =>
    resolveAccessPath({ segments, loc: use.loc }, lookups));
  const frame = buildTypedParamFrame(use, def);
  if (frame !== null) ctx.iterEnv.push(frame);
  try {
    const spliced = expandNodeDef({ use, def, scalars });
    return expandSplice(spliced, ctx);
  } finally {
    ctx.depth--;
    if (frame !== null) ctx.iterEnv.pop();
  }
}

function buildTypedParamFrame(
  use: NodeUse,
  def: NodeDef,
): IterFrame | null {
  if (use.params.length === 0) return null;
  const frame: IterFrame = new Map();
  // Field-keyed: match each param name against the def's captures.
  // Positional: zip in capture order.
  const fieldByName = new Map<string, DataValue>();
  let posIdx = 0;
  for (const p of use.params) {
    if (p.typedValue === undefined) {
      if (p.name === null) posIdx++;
      continue;
    }
    if (p.name !== null) {
      fieldByName.set(p.name, p.typedValue);
      continue;
    }
    const target = def.captures[posIdx++];
    if (target !== undefined) frame.set(target, p.typedValue);
  }
  for (const cap of def.captures) {
    const v = fieldByName.get(cap);
    if (v !== undefined) frame.set(cap, v);
  }
  return frame.size > 0 ? frame : null;
}

function guardDepth(ctx: ExpandCtx, use: NodeUse): void {
  if (ctx.depth < DEPTH_LIMIT) return;
  throw new ExpanderError(
    RuntimeErrorCode.E_EXPANSION_DEPTH_LIMIT,
    `Expansion depth exceeded ${DEPTH_LIMIT} at @${use.name}`,
    use.loc,
  );
}

function expandSplice(splice: Splice, ctx: ExpandCtx): Splice {
  const out: Splice = [];
  for (const node of splice) {
    if (isInlinePositioned(node)) {
      for (const i of expandInline(node as Inline, ctx)) out.push(i);
    } else {
      for (const b of expandBlock(node as Block, ctx)) out.push(b);
    }
  }
  return out;
}

function isInlinePositioned(node: Block | Inline): boolean {
  if (node.kind === 'nodeUse') return (node as NodeUse).inline;
  return !isBlockKind(node.kind);
}

// ---------------------------------------------------------------------------
// Kind helpers.
// ---------------------------------------------------------------------------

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
function paragraphOrLoneUse(run: Inline[], loc: Loc): Block {
  const content = run.filter((n) => !(n.kind === 'text' && n.value.trim() === ''));
  const only = content.length === 1 ? content[0] : undefined;
  if (only?.kind === 'nodeUse') return { ...(only as NodeUse), inline: false };
  return { kind: 'paragraph', children: run, loc: structuredClone(loc) };
}

// A line break beside a lifted block leaves a space at that edge of the
// run (`untended. ` before `@two`); a paragraph's edges carry no space.
function trimRunEdges(run: Inline[], afterLift: boolean, beforeLift: boolean): Inline[] {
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
function inlineStatementSplice(blocks: Block[]): Splice {
  return blocks.flatMap((b): Splice => (b.kind === 'paragraph' ? (b as Paragraph).children : [b]));
}

// R10: a use spliced in from an inline use's definition (`@a(…) ::label:: a@`
// as the whole body of `#link`) is inline content there — unless it is a
// block-level core element.
function inlineUse(node: Block | Inline): Block | Inline {
  if (node.kind !== 'nodeUse') return node;
  const use = node as NodeUse;
  return use.inline || isCoreBlockName(use.name) ? use : { ...use, inline: true };
}

// A use that leaves its paragraph: marked block by the parser, or a
// block-level core name (B9 — `Above.\n@hr\nBelow.` is three blocks).
function isLiftedUse(node: Block | Inline): boolean {
  if (node.kind !== 'nodeUse') return false;
  const use = node as NodeUse;
  return !use.inline || (use.raw !== true && isCoreBlockName(use.name)) ||
    (use.raw === true && (use.name === 'mathblock' || use.name === 'diagram'));
}

function isBlockKind(kind: string): boolean {
  return BLOCK_KINDS.has(kind);
}
