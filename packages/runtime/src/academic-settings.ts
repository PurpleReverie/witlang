// Document settings for the academic pass, read from definitions so a
// template can set them and a document can override any one of them:
//
//   #wit_number_headings: h2 !!       number h2 and below (h1 for chapters)
//   #wit_number_figures: true !!      number every captioned figure, table
//                                     and display equation, not only those
//                                     with an id
//   #wit_citation_style: mla !!       apa (default), mla or chicago
//   #wit_labels: { figure: Fig. } !!  the words for references and lists
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import type { DataValue } from '@witlang/parser';

import type { ResolvedDocument } from './resolved-ast.js';
import { plainText } from './academic-tree.js';

export interface Labels {
  section: string;
  figure: string;
  table: string;
  equation: string;
  contents: string;
}

export interface Settings {
  headingsFrom: number | null; // first numbered heading level
  numberAll: boolean;
  citationStyle: 'apa' | 'mla' | 'chicago';
  labels: Labels;
}

const DEFAULT_LABELS: Labels = {
  section: 'Section', figure: 'Figure', table: 'Table', equation: 'Equation', contents: 'Contents',
};

export function readSettings(resolved: ResolvedDocument): Settings {
  const from = /^h([1-6])$/.exec(settingText(resolved, 'wit_number_headings') ?? '');
  const style = settingText(resolved, 'wit_citation_style');
  return {
    headingsFrom: from === null ? null : Number(from[1]),
    numberAll: /^(true|yes|on)$/i.test(settingText(resolved, 'wit_number_figures') ?? ''),
    citationStyle: style === 'mla' || style === 'chicago' ? style : 'apa',
    labels: { ...DEFAULT_LABELS, ...labelOverrides(resolved) },
  };
}

// A setting's text: a one-line definition (`#x: h2 !!`) or a data value.
function settingText(resolved: ResolvedDocument, name: string): string | undefined {
  const data = resolved.dataDefs.get(name);
  if (data !== undefined) return scalar(data.value);
  const def = resolved.definitions.get(name);
  return def === undefined ? undefined : plainText(def.body as never).toLowerCase();
}

function scalar(value: DataValue): string | undefined {
  if (value.kind === 'stringValue') return value.value.trim().toLowerCase();
  if (value.kind === 'booleanValue' || value.kind === 'numberValue') return String(value.value);
  return undefined;
}

function labelOverrides(resolved: ResolvedDocument): Partial<Labels> {
  const value = resolved.dataDefs.get('wit_labels')?.value;
  if (value?.kind !== 'record') return {};
  const out: Record<string, string> = {};
  for (const f of value.fields) {
    if (f.value.kind === 'stringValue') out[f.key.trim().toLowerCase()] = f.value.value.trim();
  }
  return out as Partial<Labels>;
}
