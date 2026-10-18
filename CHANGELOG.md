# Changelog

All notable changes to Wit will be documented in this file.

## 0.3.0

A syntax redesign: one way to pass parameters, a real body slot, and prose
that never turns into structure by accident. Breaking — run
`wit migrate <dir> -w` on 0.2 sources.

### Language

- Parameters live only in glued parens, `@img(src: a.png, alt: A lamp)`. A
  value runs to the next `key:` the node declares, so commas and colons need
  no quoting; parentheses inside a value balance; parameters may span lines,
  and a blank line before `)` is `E_UNCLOSED_PAREN`.
- Definition headers `#cite(author, year)`: positional values
  `@cite(Weil, 1952)`, `literal` parameters, and `E_UNKNOWN_PARAM`,
  `E_MISSING_PARAM`, `E_TOO_MANY_ARGUMENTS`, `E_POSITIONAL_WITHOUT_HEADER`.
- `::body::` is the body slot; `...` is always prose. A use's body is always
  content.
- Closeless uses: a definition without `::body::` takes no body and its uses
  need no close, across referenced files; closing one is
  `E_BODY_WITHOUT_SLOT`. A close pairs with the nearest open of its name.
- The parenthesis form `(name … name)` for any known node, including names
  defined in referenced files; with both ends on lines of their own it spans
  paragraphs.
- Value-block uses `@name(…):` … `!!`; a value block keeps its paragraphs, and
  one without its `!!` is `E_UNCLOSED_DEFINITION`.
- Loop positions `@x.index`, `@x.count`, `@x.last` (reserved field names,
  `E_RESERVED_FIELD`).
- `+#name` entries form a list, collected once from every file; a bare use
  renders one entry per paragraph, and a loop reads a record entry's fields.
- Conditions test simple definitions and parameters (`(if ::met::)`); quoted
  values compare their text; statements inside a line stay inline, and their
  `(else)` / `(end)` may touch a word. A definition or `reference` inside
  `(if)` or `(each)` is `E_CONDITIONAL_DEFINITION`.
- A known node may follow a word: `H@sub 2 sub@O`.
- Numbers render as written (`0.050`); quoted and loaded values are literal
  text.
- Composition: definitions are visible across the whole reference graph; a
  file's own definition overrides a referenced one; a referenced file's
  top-level `@@style` applies; a folder reference reads its `main.wit`.

### Templates

`reference wit/paper` — bundled templates with shared pieces (title, author,
abstract, chapter, references, letter parts, …): document, paper, thesis,
report, letter, article, book, manuscript. `wit build --template thesis`
swaps one without editing the file.

### Academic writing

Numbered headings, figures, tables and equations (`#wit_number_headings`,
`#wit_number_figures`); `@ref(id)` cross-references (`E_UNKNOWN_LABEL`);
`@contents(depth: n)`; footnotes `(fn … fn)` as endnotes (`@footnotes`);
citations `@cite(id)`, `@cite(id, p. 117)`, `@cite(a; b)`,
`@cite(id, narrative: true)` from `#sources` records, `+#sources` entries or a
BibTeX file (`reference ./refs.bib`) — books, articles, chapters, theses,
reports, web pages — in APA 7, MLA 9 or Chicago author-date
(`#wit_citation_style`), or a house style defined as `#wit_reference` /
`#wit_citation`, with `@bibliography` (`E_UNKNOWN_SOURCE`); native Markdown
footnotes; templates
`wit/apa` and `wit/mla`; numbering in `wit/paper`, `wit/thesis`,
`wit/report`; PDF bookmarks.

### Removed

Pipe parameters `|k v|` and capture lists `||a, b||`
(`E_PIPE_SYNTAX_REMOVED`); `{ … }` calls and space-separated parens
(`E_REMOVED_SYNTAX`); colon-scatter and form-fill use bodies (now prose); the
`...` body slot; `key - value` (`E_MALFORMED_RECORD`); `equals`
(`E_MALFORMED_STATEMENT`); mid-body parameter switching.

### Tooling

- `wit migrate <file|dir>… [-w]` rewrites 0.2 sources, reading the
  definitions of every referenced file.
- Warnings — `W_UNRESOLVED_FIELD`, `W_UNUSED_DEFINITION`, `W_SUSPECT_PARAM` —
  from `wit check` and `wit build`.
- `wit fmt --check`; `wit fmt` never changes what a document renders.
- `wit check` runs the full build pipeline over several files; errors name
  the file they are in.
- `wit tokens [--parser]` shows how a snippet lexes.
- `wit build --paper a4|a5|letter|legal` and `--template <name>`.
- PDF: page numbers, callouts, wrapping code, tables that break across pages,
  print colours in dark mode.
- VS Code: 0.3 highlighting, errors from referenced files, `::` completion of
  the enclosing definition's parameters.
- The Claude Code skill is rewritten for 0.3.

### Fixed

- Ordinary prose keeps every character: `(if any)`, `[...]`, `!!`, `P(A|B)`,
  a lone `|`, a line starting with "reference", `Word: text` lines, emails
  and `C#`.
- A comment or prose line directly above a block no longer changes it.
- Emphasis works next to non-ASCII letters; `\` escapes any punctuation; a
  leading byte-order mark is dropped.
- Scripts run inside node bodies; the `lh` bridge's word count, `lh.set`
  (also on a field) and `lh.inject` work; a declaration in an inline script
  defines its function.
- Tables: sections, `schema` labels, rows from a parameter; figure
  parameters, `id` and `class` (also on `hr` / `br`) render; `@node`
  attributes resolve data and render inline.
- Markdown: nested lists indent, prose is escaped, math is delimited.

## 0.2.0

### Language features

- Math via AsciiMath: `@@math … math@@` (inline) and `@@mathblock …
  mathblock@@` (display) render verbatim AsciiMath to MathML — no runtime
  JS, and consistent in the PDF path (headless Chromium). Uses a built-in,
  zero-dependency converter (common subset), dispatched through an engine
  registry so other input syntaxes can be added later.
- Diagrams via `@@diagram … diagram@@` (Mermaid by default; `(engine …)`
  selects the language). HTML emits the `<pre class="… mermaid">` container
  Mermaid renders, and Markdown a ` ```mermaid ` fence (rendered natively on
  GitHub). Build-time SVG inlining through the headless browser is the next
  step, so output becomes self-contained.
- Literal and frozen raw nodes (`@@name … @@`, `@@@name … @@@`) with
  `{{path}}` interpolation inside raw-node bodies.
- Styled render target and a Word/Docs-style default theme.
- External data seam: the `@load` node pulls a JSON/CSV/TSV/lines/text
  result from a configured program (`wit.sources.json`) into a def.
- `@table |rows @data|` — build a table from a referenced data collection.
- `@table` body form — author a table from `@row`/`@col` (or `@tr`/`@td`/
  `@th`) child nodes. Unlike the string-only `|rows|` forms, its cells may
  hold rich content (links, emphasis, nested nodes); the first row is the
  header unless `|header false|`, and a `@th` cell is always a header cell.
  `@row` and `@col` are interchangeable — the outer node is the row, the inner
  the cell. Wrap the row lines in `(each …)` to build the table from a
  collection, with `(if …)` to filter rows.
- Image sizing and placement (`|size|`, `|align|`) plus invisible
  `@row`/`@col` layout containers.
- Core vocabulary grows to 52 names (adds `div`, `span`, `cite`,
  `row`, `col`).
- Typed parameters and iterable captures; emphasis and escape fixes.

### Tooling

- VS Code: embedded syntax highlighting inside raw nodes — LaTeX in
  `@@math`/`@@mathblock`, Mermaid in `@@diagram` (Graphviz DOT with
  `(engine graphviz)`), alongside the existing CSS (`@@style`) and JS
  (`@@script`) embedding. Activates when a matching grammar extension is
  installed; the body is scoped as an embedded block regardless.
- `wit fmt` — re-indents a document to match its nesting without changing
  structure.
- HTML-like indentation (whitespace is for the author; scope comes only
  from open/close pairs).
- PDF output from the CLI, with a `<base href>` so relative assets resolve.

## 0.1.0 — 2026-06-14

Initial public release.

### Packages

- `@witlang/parser` — lexer + parser → typed AST.
- `@witlang/runtime` — resolver + expander.
- `@witlang/render-html` — HTML renderer.
- `@witlang/render-markdown` — Markdown renderer.
- `@witlang/cli` — `wit` command-line tool (parse, check, build, tour).

### Language features

- Nodes, definitions, additive partials, records, collections.
- Data access, conditionals, iteration, scripting.
- 47-name core vocabulary (h1-h6, dl/dt/dd, ul/li, table, etc.).
- Tables (inline-CSV, schema-array, schema-record forms).
- Opaque `@node` pass-through.
- Form-fill body shape (`key: value` lines).
- Record-args (`@x { a - 1, b - 2 }`).
- Colon parameters, quoted strings, multi-line values.
- Block-aware capture substitution.
- VS Code language extension (separate from npm publish; install via `pnpm vscode:install`).

### Known limitations

See `packages/parser/README.md` for current edge cases.
