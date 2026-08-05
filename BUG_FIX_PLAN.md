# Wit — bug fix plan

Bugs surfaced by exercising every Wit AST kind through a Reactwright
content bridge in
`/Users/taurajgreig/Projects/Personal/wit_writer_test`. The smoke
harness is `smoke/`, the realistic IEEE-paper stress test is
`report-wit/`. The Wit input that ships there
(`report-wit/source/sections/*.wit`,
`report-wit/source/shared/cite.wit`,
`report-wit/source/sections/08-references.wit`) is the largest
provoking corpus.

Bugs are grouped by which package they live in. Each has a minimal
repro, severity, the suggested fix sketch, and a test case to add.

---

## Parser (`@witlang/parser`)

### W-4 — block-form invocation rejects pipes on subsequent lines

**Severity: high.** The natural authoring shape is rejected as
"unclosed".

**Repro**
```
@greeting
|name Robert|
Body content threaded into greeting.
greeting@
```
→ `ParseError: unclosed @greeting`

**Works:**
```
@greeting |name Robert|
Body content threaded into greeting.
greeting@
```

**Expected.** Per example 05-parameters.wit ("pipes scatter, last one
wins") the pipes-on-subsequent-lines form is the documented authoring
shape. Should parse.

**Suggested fix.** The lexer treats the first newline after `@greeting`
as ending the open token's param region. Allow continuation lines that
start with `|` to keep adding to the same node's `params` until either
a non-pipe block-content line appears, or the close tag fires.

**Test case** — `tests/parser/block-form-pipes-on-subsequent-lines.test.ts`,
covering the four shapes from example 05.

---

### W-5 — bare pipes form clashes with a later block-form invocation of the same node

**Severity: medium.** Self-contradictory diagnostic; minimal repro
isolated.

**Repro** — these two lines together (other content between them is
irrelevant):
```
@cite |author Smith| |year 2024| |title Lighthouses|

@cite
  author: Came H.
  year: 2024
  title: Coastal Patterns
cite@
```
→ `ParseError: unclosed @cite` at the **first** (bare-pipes) line.

In isolation, each form parses fine.

**Suggested fix.** The parser is failing to record that the bare-pipes
form is self-closing once a later block-form `@cite\n…\ncite@` is
seen. Walk the bisect from `wit_writer_test/report-wit` PR comments:
the close tag of the block form is being consumed as a candidate
closer for the bare-pipes form too. Likely fix is to commit the
bare-pipes node as fully closed at the end of its line, regardless of
whether a later `@cite` appears.

**Test case** — `tests/parser/bare-pipes-then-block-form.test.ts`.

---

### W-12b — bare `~` on its own line is parsed as a literal text token

**Severity: low (surprising).** A line containing just `~` followed by
a newline is emitted as text `"~"`, not treated as an empty comment.

**Repro**
```
~ first comment line.
~ second comment line.
~
~ next comment line.
```
→ the body of the surrounding paragraph contains a `text("~")` node
from line 3.

**Expected.** Either treat `~\n` as a degenerate empty line comment, or
document the corner so authors don't use bare `~` lines as visual
separators in comment blocks (which most languages allow).

**Suggested fix.** Trivial — in `lexer-comments.ts`, recognise
`~` followed immediately by `\n` (no trailing space, no other content)
as a comment-open consuming no body. Or document and add a test that
the parser keeps emitting `text` until upstream confirms intent.

**Test case** — `tests/parser/bare-tilde-line.test.ts`.

---

### W-12c — emphasis with trailing punctuation fails to close

**Severity: critical.** This breaks practically every emphasised
lead-in in English prose. Surfaced in
`report-wit/source/sections/04-design.wit` — half a dozen
"*Streaming inputs.*", "*Important note?*"-style paragraphs all came
through with literal asterisks.

**Repro**
```
*Bold here.* text after   → text("*"), text("Bold here.* text after")
*Bold!*                    → text("*"), text("Bold!* …")
*Bold?*                    → text("*"), text("Bold?* …")
*Bold,*                    → text("*"), text("Bold,* …")
*Bold here*                → bold(text("Bold here"))   ← only this works
```

**Suggested fix.** Match Markdown's emphasis-closing rule: emphasis
closes on `*`/`_` if the preceding character is NOT whitespace
(currently the rule appears to be "preceding character is
alphanumeric", which excludes punctuation). The opening rule should
correspondingly allow the following character to be any non-whitespace.
See lexer-internals.ts `tryCloseEmph` (or equivalent).

**Test case** — `tests/parser/emphasis-trailing-punctuation.test.ts`
covering `.`, `!`, `?`, `,`, `:`, `;`.

---

### W-15 — bare reference `@name` at end of a def body parses as unclosed

**Severity: medium.** Inconsistent with the same construct at top
level.

**Repro**
```
#references
@h1 References h1@

@bibliography      ← E_UNCLOSED_NODE
references#
```

Works at top level (example 16):
```
@bibliography
```

**Suggested fix.** The bare-reference parser is consuming the
following close tag (`references#`) as part of a candidate
block-form open for `@bibliography`. Bare references at end of a def
body should self-close before the def-close token is matched.

**Test case** — `tests/parser/bare-ref-before-def-close.test.ts`.

---

### W-19 — italic `_…_` inside a record value silently downgrades `#name: [ … ]` from `dataDef` to `nodeDef`

**Severity: high.** Silent shape change with no error. Iteration over
the "collection" fails at expand time with a confusing error.

**Repro**
```
#refs: [
  { body - A study. _Neural Networks_, 106. }
]

(each @refs as r) … (end)
```
→ `ExpanderError: Iteration target is not a collection: @refs`

The same `#refs:` literal **without** the underscores parses cleanly
as `dataDef(value=collection)`. Adding any `_x_` in any record-value
field flips the parse to `nodeDef`. `\_` escape doesn't help.

**Suggested fix.** In the lexer or parser, when reading a record value
inside a collection literal, do not run inline emphasis parsing.
Record values are scalar strings; underscores inside them are
content, not formatting.

**Test case** — `tests/parser/record-value-with-underscores.test.ts`.

---

### W-17 — `(each …)` inside an additive `+#bibliography:` body parses as unclosed

**Severity: medium.** Iteration is allowed at top level and inside def
bodies, but not inside additive partial bodies.

**Repro**
```
+#bibliography:
(each @authors as a) @a, (end) (2024). …
!!
```
→ `ParseError: unclosed +#bibliography — missing !!`

**Suggested fix.** The additive-partial body parser is treating
`(each` as part of a directive that confuses partial-close detection.
Should be lifted into the same statement set the value-block def body
accepts.

**Test case** —
`tests/parser/additive-partial-with-iteration.test.ts`.

---

## Resolver (`@witlang/runtime/resolver`)

### W-6 / W-6b — additive-partial shape detection is fragile and unguided

**Severity: high.** The shape-mismatch constraint is real but the
detector is brittle and the diagnostic is unhelpful.

**Repro of fragility (W-6b)** — two `+#bibliography:` partials written
in **identical** source layout can be classified as different shapes
purely from body length:

```
+#bibliography:
@bib_entry |author Harris, R.| |year 2024|
Short body.
bib_entry@
!!
```
→ `shape: single-line`

```
+#bibliography:
@bib_entry |author Harris, R.| |year 2024|
A longer body that runs to
multiple lines.
bib_entry@
!!
```
→ `shape: value-block`

The first then fails W-6 against any other `value-block` partial of
the same name.

**Suggested fix.** Two parts:
1. Shape detection should look at the **source layout** (whether the
   value follows `:` on the same line or on subsequent indented lines)
   not at the resolved AST. `parser-defs.ts` already tracks this — use
   the source position.
2. The W-6 error message
   (`"Partial #X shape A does not match B"`) should include the file
   and line of the **prior** declaration so the author can compare.

**Test case** —
`tests/resolver/additive-partial-shape-stability.test.ts` plus an
explicit shape-determinism golden.

---

### W-10 — `reference` to a missing file is a hard `ResolverError`, no soft-fail

**Severity: low.** Forces stub files for intentionally-incomplete
documents.

**Repro**
```
reference ./does-not-exist.wit
```
→ `ResolverError E_MISSING_REFERENCE_FILE`

**Suggested fix.** Add `?` suffix or `optional` directive to mark a
reference as best-effort:
```
reference? ./does-not-exist.wit       ~ proposed syntax
```
…or expose a `ResolveOptions.onMissingReference` callback. The
canonical `examples/15-references/` master.wit ships a deliberate
missing reference for parser-coverage purposes and can't currently be
`resolve()`d as-is.

**Test case** — `tests/resolver/optional-reference.test.ts`.

---

### W-16 — params should be typed by syntactic shape; captures must be iterable

**Severity: critical.** This is the language design gap that most
visibly blocks data-driven authoring. The natural pattern — pass a
list of authors to a node, iterate them inside the def — is
impossible in current Wit. Workarounds either accept the literal
bracket/escape output in the rendered document (W-1 / W-20) or move
data into top-level data defs and iterate at the call site, defeating
the whole purpose of having parameters.

The good news is most of the machinery already exists; this is a
design / wiring task, not a research project.

**Repro**
```
#fmt ||authors||
(each @authors as a) @a, (end)
fmt#

@fmt
  authors: [ Smith, Brown ]
  filler: x
fmt@
```
→ `ExpanderError: Iteration target is not a collection: @authors`

The captured `authors` value is the literal string
`"[ Smith, Brown ]"`. No parsing, no list-awareness.

#### What the parser already does

The shape of the value is in many cases already detected at parse
time — it's just not preserved through to the captured param:

| Param syntax | What the parser sees | What the captured param is |
|---|---|---|
| `\|authors [ a, b, c ]\|` (pipe) | text `[ a, b, c ]` | string `"[ a, b, c ]"` |
| `authors: [ a, b, c ]` (form-fill) | text `[ a, b, c ]` | string `"[ a, b, c ]"` |
| `(authors [ a, b, c ])` (parens) | **split into 3 wrong params** by the `,` separator | broken |
| `{ authors: [ a, b, c ] }` (record-arg) | **parses as a Collection** | `'{"items":["a","b","c"]}'` (JSON-shaped string) |

The record-arg row is the proof: the lexer + parser have working
collection / record parsers (`parser-data.ts`,
`tryParseCollectionFromText`, `tryParseRecordFromText`), they just
re-serialise to a string instead of holding the typed value.

#### Proposed design

**Type captured params by their syntactic shape, in this order:**

1. **Block / inline node content.** If the value position has body
   content (block-form open/close with body, or pipes-with-body), the
   captured value is an AST subtree. `::name::` interpolates inline
   nodes / block nodes as-is.
2. **Collection.** If the value begins with `[` and parses as a
   collection literal, the captured value is a Collection.
   `::name::` is a parse error (can't interpolate a collection
   directly); `(each @name as a) … (end)` walks it; `@name.0`,
   `@name.length` etc. access it.
3. **Record.** If the value begins with `{` and parses as a record,
   the captured value is a Record. `::name::` errors; `@name.field`
   accesses fields.
4. **Single value** (`number` / `boolean` / `null` literal). The
   captured value is the typed scalar. `::name::` renders the scalar.
   `(if @name is 42)` works as today against any typed scalar.
5. **String.** Default. `::name::` interpolates the raw text.

The detection should use the same probe functions the parser already
exports — `tryParseCollectionFromText`, `tryParseRecordFromText` —
extended with a probe for scalar literals (the runtime already
exposes `StringValue`/`NumberValue`/`BooleanValue`/`NullValue` types
for this).

#### Where the change lands

- **`parser-defs.ts` / `parser-body-forms.ts`.** When reading a
  form-fill `key: value` line, run the shape-probe on the value
  immediately. Store the resulting `DataValue` (or text) on the param.
- **`parser-inline.ts` (pipe form).** Same — shape-probe the value
  between `|` markers.
- **`parser-data.ts` / parens param parser.** Fix the comma-splits-
  inside-brackets bug while reworking. Bracket-nest awareness when
  scanning the comma separators.
- **`ast.ts`.** Extend `Param` to carry `value: string | DataValue`.
  Add a `kind` discriminator so consumers can branch.
- **`expander.ts`.** When `(each @name …)` resolves `name` to a
  captured param, accept it as the iteration target if the param's
  value is a Collection. Same for `@name.field` against Record.
  Existing iteration over top-level dataDefs is unchanged.
- **`resolved-ast.ts` and consumers downstream.** The
  `bindings: Map<NodeUse, Binding>` table grows a case for
  capture-bound iteration targets.

#### Backwards compatibility

All existing docs treat captures as strings. Type widening is
non-breaking as long as:
- `::name::` falls back to "render as text" for non-string values
  (numbers / booleans / nulls render their textual form; collection
  / record render an error or a sentinel since you almost certainly
  meant `(each)` / `.field`).
- The string-typed branch is preserved for everything that doesn't
  match a collection / record / scalar literal probe.

#### Test cases

- `tests/parser/capture-shape-inference.test.ts` — pipe and form-fill
  values matching each of: block content, collection, record, number,
  boolean, null, string. Asserts the parsed `Param.value.kind`.
- `tests/runtime/capture-collection-iteration.test.ts` —
  `(each @name as a) … (end)` over a captured collection.
- `tests/runtime/capture-record-access.test.ts` — `@name.field`
  over a captured record.
- `tests/parser/parens-bracket-nesting.test.ts` — `@x(authors [ a, b, c ])`
  parses as one `authors` param with a collection value, not three
  broken params.

#### Authoring example after the fix

```
#bib_entry ||authors, year, body||
(each @authors as a)@a, (end) (::year::). ::body::
bib_entry#

+#bibliography:
@bib_entry
  authors: [ Buda, M., Maki, A., Mazurowski, M. A. ]
  year: 2018
  body: A systematic study of the class imbalance problem.
bib_entry@
!!
```

→ `Buda, M., Maki, A., Mazurowski, M. A., (2018). A systematic study
of the class imbalance problem.`

— no brackets, no backslashes, no per-entry top-level data defs.

---

## Expander (`@witlang/runtime/expander`)

### W-1 — single-line def capture list `||a, b, c||` leaks as text in expansion

**Severity: critical.** The capture-list declaration becomes part of
the output of every call.

**Repro**
```
#cite: ||author, year|| ::author:: (::year::). !!

@cite |author Smith| |year 2024|.
```
→ output text begins with the literal string `author, year ` (the
capture list verbatim), then the substituted values.

Block-form defs (`#x \n||captures||\n body \nx#`) do **not** leak the
capture list — only single-line defs do.

**Suggested fix.** `lexer-defs.ts` / `parser-defs.ts` for the
single-line `#name: ||...|| body !!` shape — the capture list is being
included in the body text. Strip it from the body before storing the
def.

**Test case** — `tests/expander/single-line-def-no-capture-leak.test.ts`.

---

### W-2 / W-3 — inline markup in expanded def output is not re-parsed

**Severity: high.** Authors of user-defined nodes cannot apply
`*bold*` / `_italic_` formatting in their schemas.

**Repro (W-2)** — single-line def schema with italic:
```
#cite: ||a, y|| ::a:: (::y::). _::title::_. !!

@cite |a Smith| |y 2024|.
```
→ output renders `Smith (2024). _Lighthouses_.` with **literal
underscores**, no italic node.

**Repro (W-3)** — body slot variant:
```
#shout: *...* !!

We can now @shout Yell shout@ inline.
```
→ output `We can now * Yell * inline.` (literal asterisks, plus
whitespace from W-3a).

**Suggested fix.** After substituting `::name::` interpolations and
the `...` body slot in `expander.ts`, re-run the inline-markup parser
over the resulting text spans. The parser already exposes
`parseInlineFromText` — call it on substituted text segments.

**Test case** — `tests/expander/inline-markup-around-substitution.test.ts`.

---

### W-3a — body-slot substitution preserves invocation-side whitespace

**Severity: medium (sub-issue of W-3).** `@shout Yell shout@` brings
the spaces around `Yell` into the body-slot substitution, so the
substituted body is `" Yell "`, not `"Yell"`.

**Suggested fix.** Trim the body content's leading/trailing
whitespace before substitution. Or expose a stricter `@shout:Yell:shout@`
delimiter form per the project owner's suggestion (recorded in the
test repo's ISSUES.md W-3 entry).

**Test case** — `tests/expander/body-slot-whitespace.test.ts`.

---

### W-7 — block-aware capture splices block content as inline

**Severity: high.** The `@card_b.body` pattern from `feature-tour.wit`
is documented as splicing block-shaped pieces as blocks, but the
expander emits inline text.

**Repro**
```
#card_b
  title: My card B
  body:
    Line one.

    Line two.
    @h3 Embedded heading h3@
card_b#

@card_b.body
```
→ the embedded `@h3` comes through as inline text inside the same
paragraph as "Line two.", with no h3 nodeUse in the AST. The expected
shape splices a `nodeUse(h3, …)` as a sibling block of the two text
paragraphs.

**Suggested fix.** In `expander.ts` for the field-access expansion
path (`@x.field`), when the captured value re-parses with block-shaped
content, splice it as siblings of the surrounding paragraph rather
than nesting it into the paragraph's children.

**Test case** — `tests/expander/block-aware-capture-h3-splice.test.ts`
(the upstream `card_b.expanded.json` golden may already encode the
expected shape; the bug is at runtime).

---

### W-8 — missing required capture silently produces empty interpolation

**Severity: medium.** A use without all required params should warn or
error, not silently emit `""` where `::name::` was.

**Repro**
```
#greeting ||name||
Hello, ::name::.
greeting#

A bare reference inline: @greeting.
```
→ output `A bare reference inline: Hello, .` — `::name::` substituted
with empty string.

**Suggested fix.** When `expandInterpolation` finds an unset capture,
either:
- emit a `RuntimeError` (preferred — matches the strict spirit of the
  language); or
- emit a warning and a sentinel like `«name?»`.

**Test case** — `tests/expander/missing-capture.test.ts`.

---

### W-9 — body slot `...` re-substituted inside the invocation body

**Severity: low.** A literal `...` in the invocation body text is
treated as another body slot.

**Repro**
```
#aside:
  An aside wraps ... and emits the wrapped body verbatim.
!!

@aside The aside wraps this body via the `...` slot. aside@
```
→ output `The aside wraps this body via the \`\` slot.` — the literal
`...` inside the invocation body was replaced with the (empty) inner
body recursively.

**Suggested fix.** Body slot substitution should be **single-pass** —
once `...` in the def is replaced with the invocation body, the
result is final text and should not be scanned again for body slots.

**Test case** — `tests/expander/body-slot-no-recursion.test.ts`.

---

### W-13 — inline use of a block-form def splits the surrounding paragraph

**Severity: critical.** This is the single biggest blocker for the
natural "block-defined cite used inline in prose" pattern, which the
canonical `#cite` example in `examples/09-citations.wit` invites.

**Repro**
```
#cite ||author, year||
::author:: (::year::)
cite#

Inline use here (@cite |author X| |year 2024| cite@) inside a sentence.
```
→ expands to **three** top-level paragraphs:
```
paragraph: [text("Inline use here (")]
paragraph: [text("X"), text(" ("), text("2024"), text(")")]
paragraph: [text(") inside a sentence.")]
```

**Suggested fix.** When a block-form def is invoked at inline position
(i.e. `nodeUse.inline === true` after parse), the expander should
either:
- splice the def's content as inlines into the surrounding paragraph
  (concatenating leading/trailing prose into one paragraph); or
- error at expand time with a clear message
  ("@cite is block-form; use a single-line def for inline use").

Silent paragraph-splitting is the worst option.

**Test case** — `tests/expander/inline-use-of-block-def.test.ts`.

---

### W-20 — backslash-comma escape `\,` is not stripped on output

**Severity: high.** The escape introduced to keep commas inside
collection items / record values lands in the rendered output
verbatim.

**Repro.** In `report-wit/source/sections/08-references.wit`:
```
@bib_entry
  authors: [ Buda\, M., Maki\, A., Mazurowski\, M. A. ]
  ...
bib_entry@
```

Rendered HTML:
```
[ Buda\, M., Maki\, A., Mazurowski\, M. A. ] (2018). ...
```

The `\,` survives all the way into `<p>` text. The escape exists to
prevent `,` from being read as an item separator inside `[ ... ]`,
but the lexer should strip the backslash once the disambiguation is
done.

**Suggested fix.** In `lexer-recognizers.ts` (or wherever
collection / record item values are tokenised), when consuming a `\,`
or `\:` sequence, push only `,` / `:` to the value buffer — drop the
backslash. Same for any other lexer escapes that aren't supposed to
appear in output (per the feature-tour line 118 escape demo —
`name\:Tauraj` should presumably render as `name:Tauraj`).

**Test case** —
`tests/expander/escape-stripping-in-output.test.ts`.

---

### W-21 — emphasis `_…_` / `*…*` does not span line breaks

**Severity: high.** Authors of long-form text routinely wrap journal
titles or book titles in italic across two or three lines; Wit
refuses to recognise the close marker if a `\n` (especially with
leading indentation) sits between the open and close.

**Repro.** Same `08-references.wit`:
```
description:
  Deep residual learning for image recognition. In _Proceedings of
  the IEEE Conference on Computer Vision and Pattern Recognition
  (CVPR)_ (pp. 770–778).
```

Rendered:
> Deep residual learning for image recognition. In _Proceedings of
> the IEEE Conference on Computer Vision and Pattern Recognition
> (CVPR)_ (pp. 770–778).

The `_..._` markers come through as literal underscores. The same
content on a single line works fine.

**Suggested fix.** Emphasis-parser scan should consume across `\n` +
following whitespace as if it were a single space. The corner case to
preserve: blank lines (paragraph breaks) still terminate emphasis.
So `_a\nb_` and `_a\n  b_` close; `_a\n\nb_` doesn't.

This is closely related to W-12c (trailing punctuation breaks close).
Both live in the same emphasis-close logic in `lexer-internals.ts` /
inline parser.

**Test case** — `tests/parser/multi-line-emphasis.test.ts`.

---

### W-22 — multi-line form-fill values preserve leading indentation

**Severity: medium.** A multi-line `key:\n    value` value carries
its source indentation into the captured param string, leading to
ugly double / triple spaces wherever the value is substituted.

**Repro.**
```
@bib_entry
  authors: [ Buda\, M. ]
  year: 2018
  description:
    A systematic study of the class imbalance problem.
bib_entry@
```

The captured `description` string is
`"    A systematic study of the class imbalance problem."` (note four
leading spaces). The def's `::author:: (::year::). ::description::`
schema then renders:
```
... (2018).     A systematic study ...
```

Five spaces between `).` and `A`: one from the schema, four from the
preserved indentation.

**Suggested fix.** When parsing a multi-line form-fill value in
`parser-body-forms.ts`, strip the common leading indentation
(the number of spaces of the most-indented line common to all
continuation lines) before storing the captured value.

**Test case** — `tests/parser/form-fill-multi-line-dedent.test.ts`.

---

### W-18 — `(each …)` emits one paragraph per item; no inline-concat form

**Severity: medium.** Common authoring pattern (comma-separated author
list) is impossible without downstream renderer workarounds.

**Repro**
```
#auths: [ Smith, Brown, Jones ]

Authors: (each @auths as a)@a, (end)done.
```
→ four top-level paragraphs:
```
paragraph: [text("Authors: ")]
paragraph: [text("Smith"), text(", ")]
paragraph: [text("Brown"), text(", ")]
paragraph: [text("Jones"), text(", ")]
paragraph: [text("done.")]
```

**Suggested fix.** When `(each)` sits inside a paragraph context (i.e.
the iteration block is mid-paragraph rather than at top level), keep
its body as inline children of that paragraph instead of breaking
into per-item paragraphs. Equivalently: don't paragraphify each
iteration item if the iteration itself is parsed as inline.

**Test case** — `tests/expander/each-inline-concat.test.ts`.

---

## Errors & diagnostics

### Quick wins (low effort, high authoring value)

- W-6 (above): include source line of the **prior** declaration that
  caused the mismatch.
- W-4 / W-15 (above): point the error at the **opening** node use,
  not at the unrelated close tag.
- `Iteration target is not a collection: @X` (W-16, W-19): include the
  AST kind that `@X` actually resolved to (`nodeDef`,
  `dataDef(scalar)`, `unresolved`).
- `ResolverError: Partial #X shape A does not match B`: include both
  source positions.

These don't change any semantics — just enrich the existing error
objects in `errors.ts`.

---

## Documentation gaps

These don't need code changes but the corner cases hurt new authors.

### W-11 — emphasis is single-char, not Markdown-style
README mentions emphasis but doesn't contrast against Markdown. Every
author coming from Markdown reaches for `**strong**` first; that
parses as `*` + `bold(x)` + `*`. One-line callout in the README +
example 02-emphasis would save the discovery.

### W-12 / W-14 — `nodeUse` block bodies are always wrapped in `paragraph`

`@h1 Title h1@` expands to `NodeUse(h1, body=[Paragraph([Text("Title")])])`.
`@ul` is worse: body is
`[Paragraph([whitespace-text, NodeUse(li, inline=true), whitespace-text,
NodeUse(li, inline=true), …])]`. Document the canonical AST shapes so
downstream consumers (renderers, codegen tools) don't each rediscover
this.

---

## Suggested priority order

1. **W-16** (typed params + iterable captures) — **critical**, blocks
   data-driven authoring; design sketch above.
2. **W-12c** (emphasis-with-punctuation) — critical, affects every doc.
3. **W-21** (emphasis doesn't span line breaks) — critical, every
   long-form journal-title italic breaks.
4. **W-13** (inline block-form def splits paragraph) — critical, blocks
   the canonical `@cite` pattern.
5. **W-1** (single-line def capture-list leak) — critical, breaks every
   `#cite:` schema.
6. **W-20** (escape `\,` not stripped on output) — high, every
   collection / record with commas in values shows escapes.
7. **W-2 / W-3** (no inline re-parse in substituted text) — high, makes
   user-defined nodes second-class.
8. **W-7** (block-aware capture splices as inline) — high, contradicts
   documented behaviour.
9. **W-4** (block-form invocation pipes-on-subsequent-lines) — high,
   documented authoring shape rejected.
10. **W-19** (italics inside record value silently downgrade dataDef) —
    high, silent failure mode.
11. **W-22** (form-fill multi-line value keeps indentation) — medium,
    quality-of-life.
12. Everything else — medium / low / docs.
