// AST node type definitions for Wit.
// Discriminated unions keyed by `kind`. Every node carries a `loc`.
// No runtime code — types only.

import type { HasLoc } from './loc.js';

// ---------------------------------------------------------------------------
// Parameter / access-path helpers (referenced by node-use and statements).
// ---------------------------------------------------------------------------

export interface Param extends HasLoc {
  // A node-use parameter. `name` is null for positional values.
  name: string | null;
  value: string;
  // M-W16: shape-probed typed value. Populated when the captured text
  // looks like a collection (`[ ... ]`), record (`{ ... }`), or scalar
  // literal (number / boolean / null). Pure prose stays as `value` only.
  // Optional/additive so existing `param.value` consumers keep working.
  typedValue?: DataValue;
}

export interface AccessPath extends HasLoc {
  // Dotted access like `foo.bar.baz`.
  segments: string[];
  // `::name::` — a definition parameter, decided when the definition is
  // expanded (`(if ::met::)`). `segments` is then `[name]`.
  capture?: boolean;
}

// ---------------------------------------------------------------------------
// Data values (used by data-defs, records, collections).
// ---------------------------------------------------------------------------

export interface StringValue extends HasLoc {
  kind: 'stringValue';
  value: string;
  // Quoted in the source (`"a _b_ c"`) or loaded from a data file: the
  // value is text exactly as written, never read as markup (B16).
  literal?: boolean;
}

export interface NumberValue extends HasLoc {
  kind: 'numberValue';
  value: number;
  // The number as written (`0.050`, `0262033844`, `3.10`), for rendering —
  // `value` alone would print 0.05, 262033844, 3.1.
  raw?: string;
}

export interface BooleanValue extends HasLoc {
  kind: 'booleanValue';
  value: boolean;
}

export interface NullValue extends HasLoc {
  kind: 'nullValue';
}

export type DataValue =
  | StringValue
  | NumberValue
  | BooleanValue
  | NullValue
  | Record
  | Collection;

// ---------------------------------------------------------------------------
// Conditions for `if` statements.
// ---------------------------------------------------------------------------

export interface ExistenceCondition extends HasLoc {
  kind: 'existenceCondition';
  path: AccessPath;
}

export interface ComparisonCondition extends HasLoc {
  kind: 'comparisonCondition';
  left: AccessPath;
  op: 'is' | 'equals';
  right: DataValue;
}

export type Condition = ExistenceCondition | ComparisonCondition;

// ---------------------------------------------------------------------------
// Inline-level nodes.
// ---------------------------------------------------------------------------

export interface Text extends HasLoc {
  kind: 'text';
  value: string;
}

export interface Italic extends HasLoc {
  kind: 'italic';
  children: Inline[];
}

export interface Bold extends HasLoc {
  kind: 'bold';
  children: Inline[];
}

export interface Interpolation extends HasLoc {
  kind: 'interpolation';
  name: string;
}

export interface BodySlot extends HasLoc {
  kind: 'bodySlot';
}

// ---------------------------------------------------------------------------
// Block-level nodes.
// ---------------------------------------------------------------------------

export interface Document extends HasLoc {
  kind: 'document';
  children: Block[];
}

export interface Paragraph extends HasLoc {
  kind: 'paragraph';
  children: Inline[];
}

export interface Comment extends HasLoc {
  kind: 'comment';
  text: string;
  inline: boolean;
}

export interface NodeUse extends HasLoc {
  kind: 'nodeUse';
  name: string;
  access?: string[];
  params: Param[];
  paramsSource: 'parens' | 'none';
  // The raw text inside `(…)` when params came from parens. The expander
  // re-splits it once it knows the node's declared parameters.
  argsRaw?: string;
  body: (Block | Inline)[] | null;
  inline: boolean;
  closeStyle: 'named' | 'parens' | 'bare';
  // `@@name ... name@@` literal-bodied use. When true, `body` is a single
  // verbatim Text node: resolve/expand must not interpolate or re-parse it,
  // and renderers emit it as-is (escaped, or raw for raw-text elements).
  raw?: boolean;
  // Triple-`@@@name ... name@@@`: fully frozen — `{{...}}` interpolation is
  // NOT applied to the body (everything passes through, e.g. downstream
  // template syntax). Double `@@` leaves this false/undefined.
  frozen?: boolean;
}

// One parameter of a definition header `#cite(author, literal url)`.
// A `literal` parameter's value is used exactly as written — never read
// as Wit markup.
export interface HeaderParam {
  name: string;
  literal: boolean;
}

export interface NodeDef extends HasLoc {
  kind: 'nodeDef';
  name: string;
  captures: string[];
  // The declared header, when the definition has one. Positional values
  // bind in this order; without a header a use passes params by name.
  header?: HeaderParam[];
  shape: 'block' | 'single-line' | 'value-block';
  // Body is normally a list of Block/Inline children, but a single-line
  // def whose entire value is a record or collection literal collapses
  // to `[Record]` or `[Collection]` (M3.records / M3.collections).
  body: (Block | Inline | Record | Collection)[];
  additive: boolean;
}

export interface DataDef extends HasLoc {
  kind: 'dataDef';
  name: string;
  value: DataValue;
  // Set by `@load`: the alias whose data this is. Several files may load
  // the same alias; that is one definition, not a duplicate.
  loadedFrom?: string;
}

export interface Record extends HasLoc {
  kind: 'record';
  fields: { key: string; value: DataValue }[];
}

export interface Collection extends HasLoc {
  kind: 'collection';
  items: DataValue[];
}

export interface ReferenceDirective extends HasLoc {
  kind: 'reference';
  path: string;
}

// A statement written inside a line of prose (`By (each @a as x)@x(end).`)
// is `inline`: its bodies are one paragraph each, spliced into the line.
export interface IfStatement extends HasLoc {
  kind: 'ifStatement';
  cond: Condition;
  then: Block[];
  else?: Block[];
  inline?: boolean;
}

export interface EachStatement extends HasLoc {
  kind: 'eachStatement';
  collection: AccessPath;
  itemName: string;
  body: Block[];
  inline?: boolean;
}

export interface ScriptBlock extends HasLoc {
  kind: 'scriptBlock';
  content: string;
  inline: boolean;
}

export interface ScriptCall extends HasLoc {
  kind: 'scriptCall';
  fnName: string;
  args: string[];
}

// ---------------------------------------------------------------------------
// Union types: Inline / Block / AstNode.
// ---------------------------------------------------------------------------

export type Inline =
  | Text
  | Italic
  | Bold
  | Interpolation
  | BodySlot
  | NodeUse
  | ScriptCall
  | ScriptBlock
  | Comment
  | IfStatement
  | EachStatement;

export type Block =
  | Paragraph
  | Comment
  | NodeUse
  | NodeDef
  | DataDef
  | ReferenceDirective
  | IfStatement
  | EachStatement
  | ScriptBlock;

export type AstNode =
  | Document
  | Block
  | Inline
  | DataValue
  | Condition
  | Param
  | AccessPath;
