// Per-URI document state cache. Holds the parse/resolve/position-index
// triple plus error lists. Cross-file dependents tracked separately in
// cross-file.ts so cache stays focused on individual document state.

import { parse, WitError, type Document } from '@witlang/parser';
import { resolve, ResolverError, scanNames, type GraphNames, type ResolvedDocument } from '@witlang/runtime';
import {
  buildPositionIndex,
  type PositionEntry,
} from './position-index.js';
import { makeFileReader, fsPathFromUri, uriFromFsPath } from './cross-file.js';

export interface DocumentState {
  uri: string;
  source: string;
  parsed: Document | null;
  resolved: ResolvedDocument | null;
  parseErrors: WitError[];
  resolveErrors: (WitError | ResolverError)[];
  positionIndex: PositionEntry[];
  // Absolute fs path of files referenced (directly or transitively).
  referencedPaths: string[];
}

export class DocumentCache {
  private states = new Map<string, DocumentState>();
  private overlay = new Map<string, string>(); // uri → live in-memory text

  setOverlay(uri: string, text: string): void {
    const fsPath = fsPathFromUri(uri);
    if (fsPath) this.overlay.set(fsPath, text);
  }

  removeOverlay(uri: string): void {
    const fsPath = fsPathFromUri(uri);
    if (fsPath) this.overlay.delete(fsPath);
  }

  // T4: when the new text fails to resolve (an unresolved reference, a
  // missing file), keep the last good resolve so hover, definition and
  // completion keep working while the author fixes it.
  update(uri: string, source: string): DocumentState {
    const state = this.computeState(uri, source);
    const prev = this.states.get(uri);
    if (state.resolved === null && prev?.resolved != null) {
      state.resolved = prev.resolved;
      state.referencedPaths = prev.referencedPaths;
    }
    this.states.set(uri, state);
    return state;
  }

  get(uri: string): DocumentState | undefined {
    return this.states.get(uri);
  }

  // Lookup any cached document whose absolute fs path matches.
  findByPath(absPath: string): DocumentState | undefined {
    const targetUri = uriFromFsPath(absPath);
    return this.states.get(targetUri);
  }

  clear(uri: string): void {
    this.states.delete(uri);
  }

  private computeState(uri: string, source: string): DocumentState {
    const state: DocumentState = {
      uri,
      source,
      parsed: null,
      resolved: null,
      parseErrors: [],
      resolveErrors: [],
      positionIndex: [],
      referencedPaths: [],
    };
    const names = graphNames(uri, source, this.overlay);
    parseInto(state, uri, source, names);
    if (state.parsed) resolveInto(state, uri, this.overlay, names);
    return state;
  }
}

// Names defined anywhere in the file's reference graph — which uses need
// no close, and which `(name … name)` forms open (matches the CLI).
function graphNames(
  uri: string, source: string, overlay: ReadonlyMap<string, string>,
): GraphNames {
  const fsPath = fsPathFromUri(uri);
  if (!fsPath) return { closeless: new Set(), defined: new Set() };
  return scanNames(fsPath, source, makeFileReader(overlay));
}

function parseInto(
  state: DocumentState, uri: string, source: string, names: GraphNames,
): void {
  try {
    state.parsed = parse(source, uri, { closeless: names.closeless, names: names.defined });
  } catch (err) {
    if (err instanceof WitError) state.parseErrors.push(err);
    else throw err;
  }
}

function resolveInto(
  state: DocumentState,
  uri: string,
  overlay: ReadonlyMap<string, string>,
  names: GraphNames,
): void {
  if (!state.parsed) return;
  const fsPath = fsPathFromUri(uri);
  try {
    const resolved = resolve(state.parsed, {
      rootPath: fsPath ?? undefined,
      fileReader: fsPath ? makeFileReader(overlay) : undefined,
      closeless: names.closeless,
      names: names.defined,
    });
    state.resolved = resolved;
    state.referencedPaths = [...resolved.resolvedFiles.keys()];
  } catch (err) {
    if (err instanceof ResolverError || err instanceof WitError) state.resolveErrors.push(err);
    else throw err;
  }
  state.positionIndex = buildPositionIndex(state.parsed);
}
