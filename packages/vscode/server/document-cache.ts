// Per-URI document state cache. Holds the parse/resolve/position-index
// triple plus error lists. Cross-file dependents tracked separately in
// cross-file.ts so cache stays focused on individual document state.

import { parse, WitError, type Document } from '@witlang/parser';
import { resolve, ResolverError, scanCloseless, type ResolvedDocument } from '@witlang/runtime';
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
    const closeless = graphCloseless(uri, source, this.overlay);
    parseInto(state, uri, source, closeless);
    if (state.parsed) resolveInto(state, uri, this.overlay, closeless);
    return state;
  }
}

// Names defined without a body slot anywhere in the file's reference
// graph — their uses need no close (matches the CLI's pipeline).
function graphCloseless(
  uri: string, source: string, overlay: ReadonlyMap<string, string>,
): Set<string> {
  const fsPath = fsPathFromUri(uri);
  if (!fsPath) return new Set();
  return scanCloseless(fsPath, source, makeFileReader(overlay));
}

function parseInto(
  state: DocumentState, uri: string, source: string, closeless: Set<string>,
): void {
  try {
    state.parsed = parse(source, uri, { closeless });
  } catch (err) {
    if (err instanceof WitError) state.parseErrors.push(err);
    else throw err;
  }
}

function resolveInto(
  state: DocumentState,
  uri: string,
  overlay: ReadonlyMap<string, string>,
  closeless: Set<string>,
): void {
  if (!state.parsed) return;
  const fsPath = fsPathFromUri(uri);
  try {
    const resolved = resolve(state.parsed, {
      rootPath: fsPath ?? undefined,
      fileReader: fsPath ? makeFileReader(overlay) : undefined,
      closeless,
    });
    state.resolved = resolved;
    state.referencedPaths = [...resolved.resolvedFiles.keys()];
  } catch (err) {
    if (err instanceof ResolverError || err instanceof WitError) state.resolveErrors.push(err);
    else throw err;
  }
  state.positionIndex = buildPositionIndex(state.parsed);
}
