// The academic pass — after expansion and scripts, before rendering:
// numbering, cross-references, the table of contents, footnotes and
// citations. It lowers `@ref`, `(fn …)`, `@contents`, `@footnotes`,
// `@cite(id)` and `@bibliography` to the core nodes renderers already draw.
// A name the document defines itself is left to that definition.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import type { ExpandedDocument } from './expanded-ast.js';
import type { ResolvedDocument } from './resolved-ast.js';
import { readSettings } from './academic-settings.js';
import { numberDocument } from './academic-number.js';
import { resolveRefs } from './academic-refs.js';
import { buildContents } from './academic-contents.js';
import { collectFootnotes } from './academic-notes.js';
import { formatCitations } from './academic-cite.js';
import type { ExpandBlocks } from './academic-cite-custom.js';
import type { Item } from './academic-tree.js';

// `expand` expands a few blocks against the document — for a house style
// defined as `#wit_reference` / `#wit_citation` (academic-cite-custom.ts).
export function academicPass(
  expanded: ExpandedDocument, resolved: ResolvedDocument, expand: ExpandBlocks,
): ExpandedDocument {
  const children = expanded.children as Item[];
  const settings = readSettings(resolved);
  const outline = numberDocument(children, settings);
  resolveRefs(children, outline, settings.labels);
  buildContents(children, outline, settings.labels);
  collectFootnotes(children);
  formatCitations(children, resolved, settings.citationStyle, expand);
  return expanded;
}
