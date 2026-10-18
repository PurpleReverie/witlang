// Numbering: headings (from the level `#wit_number_headings` names),
// figures, tables and display equations. A figure, table or equation is
// numbered when it has an `id` — it can then be referenced — or when
// `#wit_number_figures` is on. Every labelled target is recorded for
// `@ref` (academic-refs.ts).
//
// A heading belongs to the outline unless it carries a class (other than
// `wit-chapter`) or sits inside a `wit-` piece — the abstract's
// "Abstract", the contents' "Contents".
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import type { Loc, NodeUse } from '@witlang/parser';

import type { Settings } from './academic-settings.js';
import {
  hasClass, inlineBody, isUse, param, plainText, rewrite, setParam, text, use, type Item,
} from './academic-tree.js';

export interface Target {
  kind: 'section' | 'figure' | 'table' | 'equation';
  number: string | null;
  text: string;
}

export interface Outline {
  targets: Map<string, Target>;
  headings: { use: NodeUse; level: number }[]; // the outline, in order
}

export function numberDocument(children: Item[], settings: Settings): Outline {
  const outline: Outline = { targets: new Map(), headings: [] };
  const counters = { heading: [0, 0, 0, 0, 0, 0, 0], figure: 0, table: 0, equation: 0 };
  rewrite(children, (node, ancestors) => {
    if (!isUse(node) || node.raw === true && node.name !== 'mathblock') return undefined;
    const level = headingLevel(node, ancestors);
    if (level !== null) return numberHeading(node, level, settings, counters.heading, outline);
    if (node.name === 'figure' || node.name === 'table') return numberFloat(node, settings, counters, outline);
    if (node.name === 'mathblock' && node.raw === true) return numberEquation(node, settings, counters, outline);
    return undefined;
  });
  return outline;
}

export function headingLevel(node: NodeUse, ancestors: readonly Item[]): number | null {
  const m = /^h([1-6])$/.exec(node.name);
  if (m === null || node.raw === true) return null;
  if (hasClass(node, (c) => c !== 'wit-chapter')) return null;
  if (ancestors.some((a) => hasClass(a, (c) => c.startsWith('wit-')))) return null;
  return Number(m[1]);
}

// ---------------------------------------------------------------------------
// Headings.
// ---------------------------------------------------------------------------

function numberHeading(
  node: NodeUse, level: number, settings: Settings, counters: number[], outline: Outline,
): undefined {
  const words = plainText(node.body ?? []);
  const number = settings.headingsFrom !== null && level >= settings.headingsFrom
    ? nextHeadingNumber(counters, level, settings.headingsFrom) : null;
  if (number !== null) node.body = [numberSpan(number, node.loc), text(' ', node.loc), ...trimStart(inlineBody(node.body))];
  outline.headings.push({ use: node, level });
  const id = param(node, 'id');
  if (id !== undefined) outline.targets.set(id, { kind: 'section', number, text: words });
  return undefined;
}

function nextHeadingNumber(counters: number[], level: number, from: number): string {
  counters[level] = (counters[level] ?? 0) + 1;
  for (let k = level + 1; k < counters.length; k += 1) counters[k] = 0;
  return counters.slice(from, level + 1).join('.');
}

export function numberSpan(number: string, loc: Loc): NodeUse {
  return use('span', { class: 'wit-number' }, [text(number, loc)], loc);
}

function trimStart(items: Item[]): Item[] {
  const first = items[0];
  if (first?.kind !== 'text') return items;
  return [{ ...first, value: first.value.replace(/^\s+/, '') }, ...items.slice(1)];
}

// ---------------------------------------------------------------------------
// Figures, tables, equations.
// ---------------------------------------------------------------------------

type Counters = { figure: number; table: number; equation: number };

function numberFloat(node: NodeUse, settings: Settings, counters: Counters, outline: Outline): undefined {
  const kind = node.name as 'figure' | 'table';
  const id = param(node, 'id');
  const caption = param(node, 'caption');
  if (caption === undefined || (id === undefined && !settings.numberAll)) return undefined;
  counters[kind] += 1;
  const number = String(counters[kind]);
  if (kind === 'figure' && param(node, 'alt') === undefined) setParam(node, 'alt', caption);
  setParam(node, 'caption', `${settings.labels[kind]} ${number}. ${caption}`);
  if (id !== undefined) outline.targets.set(id, { kind, number, text: caption });
  return undefined;
}

function numberEquation(node: NodeUse, settings: Settings, counters: Counters, outline: Outline): Item[] | undefined {
  const id = param(node, 'id');
  if (id === undefined && !settings.numberAll) return undefined;
  counters.equation += 1;
  const number = String(counters.equation);
  if (id !== undefined) outline.targets.set(id, { kind: 'equation', number, text: number });
  const math: NodeUse = { ...node, params: node.params.filter((p) => p.name !== 'id') };
  const tag = use('span', { class: 'wit-equation-number' }, [text(`(${number})`, node.loc)], node.loc);
  const attrs: Record<string, string> = id === undefined ? {} : { id };
  return [use('div', { ...attrs, class: 'wit-equation' }, [math, tag], node.loc, false)];
}
