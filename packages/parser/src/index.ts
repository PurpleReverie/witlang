// Curated public surface for @witlang/parser (v0.1.0).
//
// Anything not re-exported here is package-private. Downstream consumers
// (runtime, renderers, CLI, language server) import from this module
// only; internal modules use relative paths between each other.

// Top-level entry point.
export { parse, type ParseOptions } from './parser.js';

// AST types — only the kinds and helpers consumers actually need.
export type {
  // Top-level shape
  Document,
  Block,
  Inline,
  AstNode,
  // Block-level
  Paragraph,
  Comment,
  NodeUse,
  NodeDef,
  HeaderParam,
  DataDef,
  Record,
  Collection,
  IfStatement,
  EachStatement,
  ScriptBlock,
  ScriptCall,
  ReferenceDirective,
  // Inline-level
  Text,
  Italic,
  Bold,
  Interpolation,
  BodySlot,
  // Data values
  DataValue,
  StringValue,
  NumberValue,
  BooleanValue,
  NullValue,
  // Conditions
  Condition,
  ExistenceCondition,
  ComparisonCondition,
  // Helpers
  Param,
  AccessPath,
} from './ast.js';

// Location + error types — needed for any consumer that wants to report
// positions or handle parse failures.
export type { Loc, HasLoc } from './loc.js';
export { WitError } from './errors.js';

// Inline parser entry — exposed because the runtime expander uses it
// to re-parse captured raw values at substitution time.
export { parseInlineFromText } from './parser-inline.js';

// Data scanners — used by the runtime to parse late-bound record/collection
// text values (e.g., from form-fill captures).
export {
  tryParseRecordFromText,
  tryParseCollectionFromText,
} from './parser-data.js';

// Structural re-indenter — `wit fmt` and the VS Code formatter share this.
export { format, type FormatOptions } from './format.js';

// Token streams — for debugging tools (`wit tokens`). `lex` is the raw
// lexer output; `parserTokens` is what the parser actually walks, after
// stray structural markers are demoted back to prose.
export { lex } from './lexer.js';
export { parserTokens } from './parser.js';
export { closelessNames } from './parser-closeless.js';
export { CORE_PARAMS, CORE_VOCAB_NAMES } from './core-names.js';
export { splitArgs } from './parser-args.js';
export type { NodeOpen, ParenArgs, Token, TokenKind } from './tokens.js';
