// Curated public surface for @witlang/runtime (v0.1.0).
//
// The runtime resolves cross-file references, merges additive partials,
// and expands templates into a fully-substituted document tree that
// renderers consume.

// Pipeline entry points.
export { resolve } from './resolver.js';
export { expand } from './expander.js';

// External-data load pass — runs between parse and resolve. `loadExternalData`
// rewrites `@load <alias> load@` uses into DataDefs via a host-supplied
// DataLoader (the seam: CLI spawns programs; embedded hosts return from a
// map). `toDataValue` is exposed so hosts can pre-normalise values too.
export { loadExternalData, toDataValue } from './data-loader.js';
export type { DataLoader, DataLoadRequest, DataSource } from './data-loader.js';

// AST shapes consumers receive back.
export type { ResolvedDocument } from './resolved-ast.js';
export type { ExpandedDocument } from './expanded-ast.js';

// Resolver options + file-resolution hook for custom hosts.
export type { ResolveOptions } from './resolver.js';
export type { FileReader } from './resolver-files.js';

// Error classes — RuntimeError is the base; ResolverError and ExpanderError
// are the subclasses thrown by resolve() and expand() respectively. The
// code constants are exposed so consumers can branch on specific failures.
export {
  RuntimeError,
  ResolverError,
  ExpanderError,
  RuntimeErrorCode,
} from './errors.js';
export type { RuntimeErrorCodeName } from './errors.js';

// Core vocabulary — the 52 reserved node names + the @node opaque
// container. Renderers and tooling use these to recognise built-ins.
export {
  CORE_VOCAB_NAMES,
  RESERVED_OPAQUE,
  isCoreVocabName,
  isReservedNodeName,
} from './core-vocab.js';

export { scanCloseless, scanNames, type GraphNames } from './closeless-scan.js';
export { templateNames, templatesDir } from './template-paths.js';
export { collectWarnings, type WitWarning } from './warnings.js';
