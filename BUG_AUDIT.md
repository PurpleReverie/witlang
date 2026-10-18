# Wit — full code audit (2026-09-25)

Audit of `main @ cf47821` (v0.2.1) ahead of using Wit for academic writing.
Seven parallel reviews: lexer, parser, runtime, renderers, CLI/skill/LSP, a
realistic multi-file academic paper, and a re-check of every `BUG_FIX_PLAN.md`
item. Every entry was reproduced through the CLI
(`node packages/cli/dist/bin.js build <file> --fragment`); the starred ones (★)
were re-confirmed independently. Findings reported by several reviewers are
merged into one entry.

**Theme.** Almost every critical bug is *silent*: ordinary prose is read as
structure, text vanishes or paragraphs split, and `wit check` still prints
`ok`. Two root causes account for most of it:

1. Recognizers fire anywhere in prose (`(if`, `...`, `!!`, `|`, `word:`,
   `name@`, `#word`, `reference`), not only in structural positions.
2. Unmatched tokens fall back to `''` instead of their source text
   (`parser-inline.ts:116-121, 196-202` `fallbackText`; `parser.ts:50-52`).

Fixing (2) turns most data loss into visible text; fixing (1) makes it correct.
Also add a `wit check` warning for any dropped/unmatched token (see T1).

Severity is weighted for academic prose.

## Status — 2026-10-19 (evening), branch `feat/0.3`

Ready to release as 0.3.0 (versions bumped, README and CHANGELOG written); not
merged, tagged or pushed. Spec conformance: every case in `docs/spec.md` and
`tests/spec/` passes; 2129 tests.

- **Redesign** done, with `wit migrate` (see the earlier status below).
- **Bugs:** the audit list, plus everything found since — cross-file
  visibility and the parenthesis form across files, value blocks (paragraphs,
  missing `!!`, structure on the first line), comment/prose lines above blocks,
  glued `(else)`/`(end)`, lone `|`, `+` lists (bare and record entries),
  `E_MISSING_PARAM` on bare uses, `reference` inside `(if)`, `span`/`hr`/`br`,
  `@node`, inline declarations in scripts, `lh.set` on fields, captures naming
  data, stray inline marks. The skill and website gotchas were updated to match.
- **New:** bundled templates (`reference wit/<name>`, `--template`,
  `.wit/templates` lookup), warnings (`W_UNRESOLVED_FIELD`,
  `W_UNUSED_DEFINITION`, `W_SUSPECT_PARAM`) in the CLI and the editor, PDF
  outline, editor colouring of every close, the grammar checked in a real
  TextMate engine.
- **Academic features** built: numbering, `@ref`, `@contents`, footnotes,
  citations (APA/MLA/Chicago, `#sources` or `.bib`), `wit/apa`, `wit/mla`
  (`docs/plan/academic-features.md`).
- **Not done:** C3 (diagram/figcaption unwrap regexes, low risk); MLA short
  titles and APA 2020a/b.

## Status — 2026-10-18, branch `fix/prose-safety`

Fix-order step 1 (prose safety) is done. **Fixed:** A1, A2, A3, A5, A6
(transcripts, abstracts, nested list), A7, A8, A9, A10, A11, A12, the prose
half of A4, B2 (CRLF offsets in the parser), T1 (`check` runs the build
pipeline), the CLI half of T2 (errors name the right file), and the `check`
half of C21. Not done from step 1: a warnings pass for content the runtime
drops silently (use bodies without `...`, typo'd loop fields — B17, low
items). Every fix has a test in `packages/render-html/src/prose-safety.test.ts`
or `packages/cli/src/cmd-check.test.ts`, and `tests/rendered/` now pins the
HTML/Markdown of all 374 documents. Remaining: everything from fix-order
step 2 onward.

---

## Critical — silent loss or corruption of ordinary prose

**A1 ★ `(if` / `(each` / `(else)` / `(end)` in prose become control statements.**
`lexer-statements.ts:40-58`, `parser-statements.ts:117-122`.
`The effects (if any) were small.` → `<p>The effects </p><p> were small.</p>`.
`Respondents (each of whom consented) were paid.` → `E_NOT_ITERABLE` at build
(check says ok). `\(if` leaves the backslash. Fix: only recognise a well-formed
header (`(if @…)`, `(each @… as x)`, `(else)`/`(end)`); otherwise text. Add `(`
to the prose escape set.

**A2 ★ `...` in prose is deleted (body slot outside a def).**
`lexer-defs.ts:295` `tryBodySlot`, `expander.ts:240`.
`"the data [...] were incomplete"` → `[]`; `goes on ... and on` → `on  and`;
`\...` → `\`. Also inside record values (stops dataDef classification) and in
loaded data. Fix: lex `...` as a slot only standalone inside a def body; a slot
reached outside a def becomes `Text('...')`.

**A3 `!!` in prose ends a value-block / splits the paragraph.**
`lexer-defs.ts:128`, `parser-defs.ts:159-174`. No escape (`!` not in
`PROSE_ESCAPABLE`, `lexer.ts:204`).
`The result was surprising!! Really.` → two paragraphs, `!!` gone. Inside
`#intro … intro#` it reorders content and drops the close; in the test paper it
deleted the rest of §1. Fix: recognise `!!` only as a terminator of an open
value-block; prefer a matching `name#` close; add `!` to escapes.

**A4 ★ `|` in prose is deleted; inside a def it swallows the def.**
`lexer-nodes.ts:237` `tryPipeOpen`, `lexer-defs.ts:152` (`||`),
`parser-inline.ts:196-202`, `parser-nodes.ts:56`.
`P(A|B)` → `P(AB)`; `|x|` → `x`; `a || b` → `a  b`; `{x | x > 0}` loses the
pipe; `@a.author | @a.note | @a.t` eats `@a.note`; `The "|" char.` inside
`#s … s#` silently deleted the whole Results section in the test paper;
`@code grep a|b code@` leaks the close. Fix: pipes open params only right after
a node name; unpaired/unglued pipes are text; `||` only in a def header.

**A5 ★ A wrapped line beginning with `reference` vanishes.**
`lexer-directives.ts:30/43`, `parser-inline.ts:196`.
`we make\nreference to earlier work by Smith.` → second line gone. At paragraph
start: `E_MISSING_REFERENCE_FILE`. Fix: directive only at paragraph start with
a path-like argument (`./`, `../`, `/`, or `*.wit`).

**A6 ★ Form-fill detection fires on prose (`Word: text` lines).**
`parser-body-forms.ts:54-68`, called from `parser-nodes.ts:279-282`,
`parser-defs.ts:219-223, 484-487`.
- Interview transcript `@blockquote\nInterviewer: How was it?\nP12: Honestly fine.\nblockquote@` → `<blockquote></blockquote>`.
- Structured abstract `#abstract\nBackground: …\nMethods: …\nabstract#` → empty.
- `#intro\nNote: covers X.\nIt continues.\nintro#` → `E_MALFORMED_FORM_FIELD` at 1:1 (wrong loc).
- `#intro:\nConsider the following:\n\nThe sea…\n!!` → paragraph break and space lost.
- `@li Supplies aboard the tender:\n@ul…ul@\nli@` (docs' own example) → `Supplies aboard the`; "tender:" and nested list gone.

Fix: form-fill only when every content line is `key:` shaped and (for uses)
keys match the def's captures; otherwise prose. Report the offending line.

**A7 ★ Colon-scatter eats `id:value` tokens in node bodies.**
`parser-body-scatter.ts:165`.
`@li See doi:10.1/abc li@` → `See .1/abc`; `arXiv:2101.00001` → `.00001`;
`ISBN:0262033844` vanishes; `odds:2.5` → `.5`; URLs with `a:b` lose it. The
documented `\:` escape doesn't work here (`k:name\:Nu` leaks `:Nu`). Fix: lift
only keys the def captures; honour `\:`.

**A8 Stray `name@` / `name#` / `#word` / `+#word` in prose drop text.**
`lexer-nodes.ts:192`, `lexer-defs.ts:73, 103`, `parser-defs.ts:150-157`,
`parser-inline.ts:116-121`, `parser.ts:50-52`.
`jane.doe@uni.edu` → `jane.` / `uni.edu` (split); `C# and F#` → both gone;
`…/intro#section` → split; `#MeToo spread online` → rest of paragraph gone;
`medium.com/@author` → `E_UNRESOLVED_REFERENCE`; `Score +#hash here.` → rest
gone; a typo'd close `@em x ems@` vanishes with no error. In a record value an
email is `E_UNCLOSED_DEFINITION`. Fix: emit source text (or
`E_MISMATCHED_CLOSE`); `#word` without `:`/close is text; `name@` glued to
`.`/handle char is text.

**A9 ★ Space lost after an inline close / bare ref at end of line.**
`lexer-nodes.ts:204-206` (close never sets `afterInline`).
`as argued by @weil\nis a moral act.` → `Weil (1952)is a moral act.`;
`By @a.name\nand more.` → `Maraand`; `@em z em@\nword` → `</em>word`. Hits
nearly every citation that ends a source line. Fix: set `afterInline` after an
inline close and a line-final bare ref.

**A10 ★ Unbalanced `"` inside pipes swallows the rest of the document.**
`lexer-params.ts:112` `handleQuotedString`.
`@img |src r.png| |alt A 12" ruler|` + more paragraphs → output ends at
`<img alt="">`. `Odd | pipe with a "quote` merges following paragraphs.
Check says ok. Fix: an unterminated quote stops at newline/blank line and falls
back to text (or errors).

**A11 Unclosed `(` in parens params swallows the rest of the document.**
`parser-params.ts:39-47`; `E_UNCLOSED_PAREN` is defined but never thrown.
`See @a(href https://x.org the site.\n\nSecond paragraph.` → one giant href.

**A12 Missing `(end)` raises no error.** `parser-statements.ts:117-122`.
The rest of the document silently becomes conditional / loop body.

**A13 Inline nodes split paragraphs.**
- Self-closing parens / record-arg / pipes mid-paragraph are `inline:false`
  (`parser-nodes.ts:237` `makeSelfClosing`, `parser-record-arg.ts:53`):
  `See @img(src a.png) here` → 3 blocks. The record-arg citation form
  `As shown @cite { author: Weil, year: 1952 }.` → 3 paragraphs.
- Inline node at paragraph start parsed as block (`parser.ts:136-150,
  173-179`): `@em Crucially em@, the results hold.` → `<em>…</em><p>, the…`.
- Block-form def whose body is a node, used inline (`expander.ts:406-423`
  `flattenSpliceForInline`): `a @hl key term hl@ here` → `<mark>` between two
  `<p>`; nested → malformed HTML.
- `@node(type footnote)` mid-sentence → `<div>` inside `<p>`.

**A14 A node cannot be glued to a word.**
`water is H@sub 2 sub@O` (docs' own example) → `water is ` / `sub 2 ` / `O`.
`Byrne@sup 1 sup@` same; inside `@header` → `E_MISMATCHED_CLOSE`. The skill's
footnote example `days@node(type footnote)` fails. `\@` doesn't help. Blocks
superscripts, footnote marks, units, chemical formulas.

**A15 Markdown: single-line lists vanish; HTML nests `<p>` in `<ul>`.**
`render-markdown/src/render-block.ts:133-147`; HTML list handler.
`@ul @li alpha li@ @li beta li@ ul@` → empty `.md`;
`<ul><p> <li>…</li> </p></ul>`. The shipped `@ul @bibliography ul@` /
`@ol @toc ol@` pattern (examples/16) loses the whole ToC/bibliography in MD.
A bare `@bibliography` line inside `@ol…ol@` → `E_MISMATCHED_CLOSE`. Fix:
descend into Paragraph children when collecting `li`; drop whitespace paragraphs.

---

## High

### Parser / lexer

**B1 Non-ASCII letters count as emphasis boundaries.** `lexer.ts:321` `isAlnum`.
`λ_1 and λ_2` → `λ<em>2…`; `α*β*γ` → bold β; `café_menu and bar_` → italics.
Fix: `/[\p{L}\p{N}]/u`.

**B2 CRLF files break raw-slice paths.** `parser.ts:41-42` (cursor gets raw
source; lexer normalised). Valid CRLF form-fill → "Missing required capture";
bogus `E_MALFORMED_FORM_FIELD`; `wit fmt` indents wrong lines; offsets off by
one per line (`lexer.ts:65`). Fix: normalise once in `parse()`/`format()`.

**B3 Numbers lose their source form.** `parser/src/ast.ts:36` (no raw lexeme),
`parser-data.ts:46-63`, `parser-record-arg.ts:81`,
`render-html/src/render-table.ts:329-335`, `render-markdown/src/render-table.ts:284-289`.
★ `#s: { p: 0.050 }` → `0.05`; `3.10` → `3.1`; `007` → `7`; ISBN `0262033844`
→ `262033844`; zip `02139` → `2139`; `12345678901234567890` →
`12345678901234567000`. Fix: keep `raw` on NumberValue and render it.

**B4 Record-arg collection/record values are JSON-stringified.**
`parser-record-arg.ts:84-86`. `@tags { items: [alpha, beta] }` →
`E_NOT_ITERABLE`; `::x::` → `{"items":["a","b"]}`.

**B5 W-19 residual — italics in a record without `!!` downgrade it to a nodeDef.**
`parser-defs.ts:231-234`. `#b: { title - _Being and Time_, year - 1927 }` →
`@b.title` renders the literal record; collection → `E_NOT_ITERABLE`. Also a
bare `,` plus italics silently becomes a nodeDef.

**B6 Defs without `!!` absorb the next non-blank line.**
`#xs: [ a, b ]\n(each @xs as i) @i (end)` → empty output.

**B7 Loops and conditionals always split paragraphs (W-18).**
`Authors: (each @auths as a)@a, (end)done.` → 5 `<p>`;
`Status is (if …) DRAFT (else) final (end) today.` → 3. No way to join items
with separators (trailing `;` after the last).

**B8 Multi-paragraph def bodies are flattened / merged.**
★ `#two\nPara one.\n\nPara two.\ntwo#` then bare `@two` → `<p>Para one. Para two.</p>`
(regression: bare `@name` marked `inline:true`; `@two\ntwo@` keeps 2). Def
body blank-line-separated blocks merge; value-block bodies keep a leading
`\n`+indent and merge paragraphs (`Intro.Bib content.`).

**B9 ★ Block elements after a prose line nest inside `<p>` (W-7).**
`render-html/src/render.ts:121-129` (+ parser). `Line two.\n@h3 x h3@` →
`<p>Line two. <h3>x</h3></p>`; same for `@ul`, `@table`, `@hr`, `@@diagram`.
Markdown already splits these via `BLOCK_VOCAB_NAMES`; port `paragraphChunks`.

**B10 Self-closing uses bind greedily to a later `x@` close.**
`parser-nodes.ts:157-159`. `@a(href x)` … later `See @a(href y) site a@` →
`E_UNCLOSED_NODE` at line 1. Same for pipes (`@x |a 1| then text.` … `@x |a 2| more x@`)
— the documented "blank line" workaround fails when text follows the call.
Breaks `packages/skill/skill/examples/all-permutations.wit:1057`.

### Runtime

**B11 Captures / refs are not substituted in parameter values.**
`#f ||src|| @img |src ::src::| f#` → `src=":src::"`; record-arg →
`src="::src::"`; `@a |href #::id::|`, `|href @project.homepage|` → literal.
Every figure/link template and the skill's ToC pattern are broken.

**B12 Captures and `...` inside `(if)`/`(each)` in a def body are never substituted.**
`expander-inline.ts:231` (substituteContainer skips statements). Renders
`wit-unresolved ::label::`; body dropped. `(if @note)` on a string capture is
always false (only typed params are pushed to the env).

**B13 ★ Conditions on scalar defs are always false.** `expander-conditions.ts:106`.
`#draft: true !!` then `(if @draft) DRAFT (else) FINAL (end)` → `FINAL`. Same
for `(if @status is final)`, `(if @year is 1923)`. Fix: reuse `nodeDefScalar`.

**B14 ★ `<% %>` and `@scriptCall` inside node bodies are dropped.**
`script-runner.ts:67-68`. `@section Inside: <% 2+2 %> done. section@` →
`Inside:  done.` The thesis example's word count is now empty.

**B15 Additive partials: glued, duplicated, mis-ordered.**
- Single-line `+#bib: … !!` contributions glued with no separator
  (`resolver-partials.ts:125`): `Weil (1952).Berger (1972).` — examples/thesis
  References is one run-on.
- Diamond references duplicate contributions; a base `#bib` referenced by two
  chapters appears 3× (`resolver-files.ts:173` + `resolver-partials.ts:53`).
- No dedupe of the same entry registered twice.
- Parent `#x` colliding with a child's base `#x` + `+#x` not detected (→ `CAB`).
- Local partials always follow referenced-file ones regardless of position
  (`resolver.ts`; docs say document order).

**B16 Loaded data and quoted strings are re-parsed as markup.**
`expander-inline.ts:340`. JSON `"ada@example.org"` → `example.org`;
`"we ... agree"` → `we  agree`; `"~ 50 people"` → dropped + paragraph split.
`|v "a|b"|` → `ab`. Fix: render loaded/quoted values as literal Text.

**B17 A misspelled field on a loop variable renders as nothing.**
`expander.ts:388-393`. `(each @refs as r) @r.autor (end)` → empty, no marker
(top level shows `wit-unresolved`).

### Renderers

**B18 Tables with `@thead`/`@tbody`/`@tfoot`/`@caption` render empty.**
`render-html/src/render-table.ts:60-75`, `render-markdown/src/render-table.ts:39-50`
(`ROW_NAMES` only row/col/tr). → `<table></table>`, all data lost.

**B19 Figures.** HTML ignores `|src|`/`|caption|` on `@figure`
(`render-core-vocab.ts:121-131`) → `<figure></figure>`; Markdown ignores the
body-form `@img`/`@figcaption` (`render-block.ts:99-103`) → `![Cap]()`. The two
renderers disagree on both forms.

**B20 `id`/`class` dropped on figure, img, table, a, audio/video, row/col.**
`render-core-vocab.ts:101-131, 217-225`, `render-table.ts:65, 277`. Every
`#fig-1` / `#tab-1` cross-reference link is dead. (`@h2 |id|` works.)

**B21 AsciiMath converter gaps.** `render-html/src/render-math.ts`.
- Missing symbols, mangled by longest-prefix matching (`:40-96`): `forall x exists y` → `f ∨ all x e ξ s t s`; `floor` → `f l ∞ r`; `upsilon` → `u ψ…`; `ddot`, `text(…)`, `quad`, `RR`/`NN`/`bbb`/`bb`/`mathbf`, `sinh`, `arcsin`, `tilde`, `ceil`, `varepsilon`, `varphi`, `Pr`.
- No matrices `[[a,b],[c,d]]` or cases `{(…),(…):}` (no `mtable`).
- Display limits use `msubsup`/`msub` for `sum`/`prod`/`int`/`lim` (`:190-205`) — should be `munderover`/`munder`.
- Unmatched `)` drops everything after it (`:147-152, 209-221`): `a) + b = c` → `a`.
- Number tokenizer swallows dots (`:129-134`): `x_1...x_n` → sub `1...`.
- No function-application spacing (`sin x` → "sinx", `:175`).

**B22 Markdown output escapes nothing.** `render-markdown/src/render-inline.ts:28-30`
and cells/captions. Lines starting `1.`, `# `, `- `, `> ` become structure;
`a*b*c` italicises; `<b>` passes as HTML; `\*star\*` → `*star*`. Rows-form
cells don't escape `|` (`render-table.ts:129-135`); code spans/fences collide
with backticks (`render-inline.ts:76`, `render-block.ts:161-167, 261-264`);
URLs with spaces aren't `<…>`-wrapped (`render-inline.ts:90-99`).

**B23 Markdown math has no delimiters.** `render-block.ts:43-57`. `@@math c*d*e`
→ `c*d*e` (italic d). Wrap in `$…$` or an `asciimath` fence.

### Tooling

**T1 `wit check` ≠ `wit build`.** `packages/cli/src/cmd-check.ts:30-40` skips
`@load` and expand. Passes files build rejects (missing capture, depth limit,
script error, skill citation pattern); fails every file using `@load`. Misses
all silent-loss cases above — add a warnings pass for dropped/unmatched tokens.

**T2 Errors in referenced files carry the root file name.**
`cmd-build.ts:300-303`, `cmd-check.ts:42-45` (+ parse/fmt/tour); LSP
`packages/vscode/server/diagnostics.ts:56`. `master.wit:5:19` for an error in
`chapters/one.wit:5:19`; LSP puts it past EOF of the root. Fix: use
`err.loc.file`; LSP: relatedInformation on the `reference` line.

**T3 `wit fmt` (and LSP format) changes meaning.** `parser/src/format.ts:31, 85-92`.
Flattens relative indentation in non-raw `@pre`/`@code` (Python breaks) —
examples blog-post/readme/decision-record render differently after `fmt -w`;
flattens multi-line record-arg values into `E_MALFORMED_RECORD`; CRLF (B2);
nested `(else)` to depth 0 (`:45-62`). Fix: shift bodies by indent delta;
treat pre/code and record spans as verbatim.

**T4 LSP: one unresolved reference kills hover/definition/completion for the file.**
`packages/vscode/server/document-cache.ts:95-104`. Keep last-good resolve or
resolve tolerantly.

**T5 LSP: user defs named like core vocab (`cite`, `figure`, `section`,
`table`, `caption`) get core-vocab hover and no go-to-definition.** `hover.ts:33`.

---

## Medium

- **C1 `@pre` (non-raw) mangled** — `<pre><p>…</p></pre>`, whitespace collapsed; MD joins lines (`render-core-vocab.ts:74-80`, `render-block.ts:161-164`, `render.ts:101`).
- **C2 Multi-paragraph `li`/`td`/`dd` → invalid HTML** — unwrap regex `^<p>([\s\S]*)</p>$` matches `<p>a</p><p>b</p>` (`render-core-vocab.ts:94-99`, `render-table.ts:91-95`).
- **C3 Diagram/figcaption `<p>`-unwrap regex spans paragraphs** (`render-html/src/render.ts:62-64`, `render-core-vocab.ts:127-129`).
- **C4 Markdown misc** — `@@style`/`@@script` leak as prose (`render-block.ts:56`); `|title|` replaces link/heading body (`:275-277`); nested lists flattened (`:141`); heading `|id|` dropped (`:94-97`); rows-form extra cells dropped (`render-table.ts:124-127`).
- **C5 BOM disables line-start constructs** (`lexer.ts:65`) — first-line comment/`reference` rendered as prose.
- **C6 Line comment mid-paragraph glues words** (`lexer-internals.ts:81`) — `First line\n~ note\nsecond` → `linesecond`.
- **C7 Italic around a data ref** — `_@r.title_.` → path eats `_`; `_@x_` → unresolved `@x_`. Workaround `@em @r.t em@`.
- **C8 Multi-line record values** (`parser-data.ts:267-271, 369-383`) — a comma in prose ends the value (`E_MALFORMED_RECORD`, also hits skill docs); `abstract -` + newline needs an invisible trailing space.
- **C9 ` - ` in a pipe/parens value re-splits the key** (`parser-params.ts:140, 171`) — `|title Wit - A Language|` → key `title Wit`.
- **C10 Mid-body pipe switching / pipe line after body text (W-4 residual)** — `|mood tense|` renders as text, lines glued, value unchanged.
- **C11 Bare ref before `(end)` or a node close (W-15 residual)** — `(each …)\n@bib\n(end)` → `E_UNCLOSED_NODE`; `@div\n@bib\ndiv@` → `E_MISMATCHED_CLOSE`.
- **C12 Additive-partial shape detection fragile (W-6b)** — same-looking `+#bib:` blocks mismatch (`single-line` vs `value-block`).
- **C13 W-16 residuals** — a 1-line form-fill isn't form-fill (misleading `E_NOT_ITERABLE`); passing a list param through to another def → `E_NOT_ITERABLE`; `::coll::` renders raw `[ Smith, Brown ]`.
- **C14 Condition syntax** — subject without `@`/`::` (`(if s.u is draft)`) raises no error, renders unconditionally and leaks ` draft`; quoted RHS `(if @x is "Two Words")` never matches (`parser-statements.ts:124-131, 251-253, 278-289`).
- **C15 Defs inside `(if)` hoisted unconditionally** (`resolver.ts:187`) — `E_DUPLICATE_DEFINITION` across branches; false-branch defs/`+#` still apply.
- **C16 `@load` in a referenced file or nested in a node fails** — `E_UNRESOLVED_REFERENCE @load` (`data-loader.ts:78`, `resolver-files.ts`).
- **C17 Script bridge** (`lh-bridge.ts`, `script-runner.ts`) — `wordCount()` overcounts (joins text nodes with spaces, counts `@@style`; `:265`); `lh.set` invisible to `lh.data` despite docs (`:89`); nested `function` declarations crash (`script-runner.ts:141` regex); `lh.inject` can't see document defs (`expander.ts:81`).
- **C18 CSV source isn't quote-aware** (`cli/src/data-sources.ts:177`) — `"Smith, J.",2020` shifts columns.
- **C19 Asset paths** — images in referenced chapter files resolve against the root dir (`cmd-build.ts:226`), broken in PDF silently; HTML output to another dir doesn't rebase relative paths; no missing-asset warning.
- **C20 PDF build reports success with a stale PDF** when Chrome can't write (`cmd-build.ts:242`); nonexistent out dir → "chrome exit 0".
- **C21 CLI args** — `wit check a.wit b.wit` checks only `a.wit` (`cmd-check.ts:11`, `cmd-parse.ts:8`); unknown flags read as filenames (`--strict`, `--help`, `fmt --check`).
- **C22 Raw-node edge cases** — `@@code(f x) code@@` → empty body (`lexer-raw.ts:48/63`); closer matched inside a word `mycode@@` (`:50`).

## Low

- `<%` in prose has no escape; `\<%` still runs the script (`lexer-script.ts:34`).
- Parens + pipes on one call accepted as `'mixed'`; spec says `E_MIXED_PARAM_SOURCE` (`parser-nodes.ts:123`).
- `\:`/`\,` stripped in node bodies but literal in top-level prose (`parser-body-forms.ts:294`).
- Spec's own `#aside2:\n…\naside2#` leaks a literal `:` (`parser-defs.ts:476-498`).
- Nested `(…)` inside a parens value closes early (documented gap).
- Block def `*...*` invoked block-form → `<strong></strong>`, body lost; use body silently dropped when def has no `...` (warn).
- Leading-space residue from `|| ` in single-line capture defs (`X  1 2 Y`).
- Loop variables leak (dynamic scope) into expanded defs (`ctx.iterEnv` shared).
- Access path on a non-data def ignored — `@title.subtitle` → `The Keeper`.
- Error locations: missing-capture points at the def not the call site; `E_MALFORMED_FORM_FIELD` at the node open; "not a collection" doesn't say what `@X` resolved to.
- `canonicalizeKey` drops non-ASCII/symbol chars → spurious `E_AMBIGUOUS_RECORD_KEY` (`canonical-key.ts:26`).
- Case-mismatched reference path on macOS → spurious `E_DUPLICATE_DEFINITION` (`resolver-files.ts:59`, realpath).
- `run` in `wit.sources.json` resolves against the `.wit` dir, not the sources file's.
- `|controls false|` still emits `controls` (`render-core-vocab.ts:249-252`).
- Dark-mode `mark` unreadable (`theme.ts:107`).
- LSP `::` completion offers captures from the wrong def/file (`completion.ts:95`).
- `wit-skill init --force` leaves stale files; `--name ""` / traversal unchecked.
- CRLF byte offsets drift (`lexer.ts:65`, FUTURE-IMPROVEMENT).

---

## Docs, skill and examples that are wrong

An agent writing papers learns from these, so they matter as much as code.

- **Skill `reference/04-citations.md` flagship pattern fails** — `E_MISSING_RECORD_FIELD "page"` (also `10-document-assembly.md`). Check passes it (T1).
- **Skill snippets that don't parse/build:** `08-custom-nodes.md:494` (`mermaid#`); `09-self-organising-documents.md:73`, `13-glossary…md:104` (commas in record values); `10-document-assembly.md:118` (bibliography aggregation, `E_UNCLOSED_NODE`); `14-citation-styles…md:170` (bare `@r` in each), `:225` (`E_MISMATCHED_CLOSE`); `15-common-document-genres.md:209` (email in record); `examples/readme.wit:37`, `:74`; `examples/all-permutations.wit:1057`; `07-gotchas.md:66` claims parens are always self-closing (B10).
- **Skill `08-custom-nodes.md`** says math is `@node(type math)` + LaTeX — the CLI uses `@@math` AsciiMath. Footnote pattern described there isn't implemented and its example is broken (A14).
- **`examples/09-citations.wit`** uses plain strings, so the schema is never applied; relies on the single-line-capture form.
- **`examples/thesis`** "builds green" but output is broken: literal `#` headings in HTML, empty word count (B14), `*<strong></strong>*`, glued references (B15). README "known gaps" stale.
- **Website examples that fail as written:** `write/prose.wit` `H@sub 2 sub@O` (A14); `write/structure.wit` nested list (A6).
- **Stale limitations:** `reference/limitations.wit` still lists the single-line capture leak and numeric index access (both fixed); cheatsheet/gotchas say `@list.0.field` renders unresolved (works).
- **Math (`@@math`/`@@mathblock`) is undocumented on the website.**
- **`build/scripting.wit`** claims `lh.set` values show in `lh.data` (C17); `derived-content.wit` compares `=== 'true'` but booleans arrive typed.
- **Contradictions / omissions:** emails via frozen code (gotchas) vs `\@` (prose); pipe-escape guidance misses `"|"`, `|x|`, pipes in `@code` and doesn't warn of silent loss; additive-partials guide says bare `@bibliography` works (fails inside a container); no Markdown `**strong**` contrast (W-11).

---

## Missing features for academic writing (not bugs)

| Gap | Impact |
|---|---|
| Footnotes / endnotes | Severe (humanities) |
| Automatic numbering: sections, figures, tables, equations | Severe |
| Cross-references (labels → "Figure 2", "§3") | Severe |
| Citation engine: BibTeX/CSL import, styles, sorting, dedupe, et al., disambiguation | Severe for a thesis |
| Table of contents / auto heading ids | High |
| Equation numbering; LaTeX math input | High (STEM) |
| Warnings for dropped/unmatched tokens | High (see T1) |
| Superscript/subscript glued to a word | High (A14) |
| Join-with-separator in `(each)` (keywords, author lists) | Medium |
| Title page / abstract / keywords / affiliations semantics | Medium |
| Word count inside section defs | Medium (B14) |
| Code block language / highlighting / line numbers | Low–medium |

---

## `BUG_FIX_PLAN.md` status (re-verified)

| ID | Status | Residual (entry above) |
|---|---|---|
| W-1, memory bug (a) | Fixed | leading-space residue (Low) |
| W-2, W-3/3a | Fixed | block def into inline slot (Low) |
| W-4 | Partial | C10 |
| W-5 | Fixed | B10 neighbours |
| W-6/6b | Partial — messages done, detection fragile | C12 |
| W-7 | **Still broken** | B9 |
| W-8 | Fixed | error loc (Low) |
| W-9 | Fixed (recursion) | A2 |
| W-10 | Fixed (API callback only; no syntax/CLI flag) | — |
| W-12b, W-12c, W-17, W-20, W-21, W-22 | Fixed | — |
| W-13 | Partial | A13, B8 |
| W-15 | Partial | C11 |
| W-16 | Partial | C13, B4 |
| W-18 | **Still broken** | B7 |
| W-19 | Partial | B5 |
| Quick-win errors | Partial | Low (iteration error kind) |
| W-11 (doc) | Open | Docs section |
| W-12/W-14 (doc) | Partial | A15 |
| Memory bug (b) greedy bind | Still broken (documented) | B10 |

## Design change: remove pipe syntax

**Decision (2026-10-18): pipes are ugly — get rid of them.** Both forms:

- `||captures||` in def headers (`#cite ||author, year||`). Captures can be
  inferred from the `::name::` uses in the body (`parser-captures.ts` already
  does shape inference).
- `|key value|` params at use sites (`@img |src a.png|`). Replace with the
  record-arg (`@img { src: a.png }`), parens (`@img(src a.png)`) and form-fill
  forms, which already exist.

Removing pipes also removes a whole class of bugs above: A4 (`|` in prose
deleted), A10 (a stray `"` inside pipes swallows the document), B10 (greedy
close binding), C9 (` - ` re-splitting keys), C10 (mid-body pipe switching).

**Decisions (2026-10-18):**

- **Hard removal, no deprecation period.** Delete the syntax. Run a one-off
  `wit fmt --migrate` over the examples, docs, skill, fixtures and the user's
  own files (20+ files use `||`).
- **Params plus a body: support both shapes.** Form-fill with prose allowed
  after the `key:` lines (the paused form-fill unification plan), and
  record-arg followed by a body:

  ```wit
  @dialogue
    who: AARON
    Hello there.
  dialogue@

  @dialogue { who: AARON }
  Hello there.
  dialogue@
  ```

  A record-arg body needs a binding rule so `@x { a }` early on can't bind a
  later `x@` (the B10 problem).
- **Order:** prose safety (fix-order step 1) first, then pipe removal together
  with the form-fill work.

**Further decisions (2026-10-18, after step 1 merged):**

- **Old pipe syntax is a clear error after removal:**
  `E_PIPE_SYNTAX_REMOVED: pipe params were removed in 0.3 — run wit migrate <file>`.
  Release as 0.3.0.
- **Mid-body param switching is dropped**, with no replacement syntax. Nothing
  real uses it (only demos, docs and fixtures, here and in story-bible and
  wit_writer_test), and it is broken today (C10). The documented alternatives
  are child nodes (`@beat { mood: tense } … beat@`) and closeless marker nodes
  (`@cue { mood: tense }`); record-arg is already closeless, so markers work today.
- **A def without `...` takes no body, so its uses need no closing tag.** Today
  the parser ignores this. It decides by looking for a matching `name@` anywhere
  ahead, and the docs say a body given to a slot-less def is "silently dropped".
  New rule:
  1. A close pairs with the **nearest open** of the same name (replacing
     "any matching close ahead"). A paired close means a body. This fixes the B10
     greedy bind and gives record-arg-with-body (S1) a safe rule.
  2. With no paired close, what is known about the name decides. A def without
     `...`, or a void core name (`br`, `hr`, `img`, …), is closeless, with no error.
     A def with `...`, or a core container (`section`, `div`, …), raises
     `E_UNCLOSED_NODE` as today. A name defined nowhere keeps today's rule.
  3. A close on a use of a slot-less def is an error (it replaces the silent drop).
  4. Defs in referenced files count. The CLI pre-scans the reference graph's
     tokens for defs (name → has `...`) and passes that to `parse`.

  Rewrite `guides/gotchas.wit`, `guides/parameters.wit` and the skill's
  `02-defs-and-captures.md`, which document the silent drop.

**Pipe-removal plan.** Record-arg cannot yet carry what 640 pipe params carry.
- Phase 0 (complete the replacements):
  - nearest-open pairing and the closeless rule above;
  - void core names;
  - record-arg with a body (S1);
  - structured record-arg values: collections, table rows, records (B4);
  - form-fill with prose after the `key:` lines.
- Phase 1 — `wit migrate` (token-level rewrite):
  - `|k v|` → `{ k: v }`, `|x!|` → `{ x: true }`;
  - positional → named (6 cases);
  - drop `||captures||` (already inferred from `::name::`).

  Run it over the 147 files. The `tests/rendered/` snapshots must stay
  byte-identical, apart from pipe-specific pages and fixtures.
- Phase 2 — remove pipe tokens, parser paths and `paramsSource: 'pipes'`;
  `|` becomes plain text; add the E_PIPE_SYNTAX_REMOVED error; update the VS Code
  grammar and LSP.
- Phase 3 — rewrite docs and skill (333 website uses, 116 in skill `.md`),
  then the changelog.
- **Last: update the VS Code syntax highlighter** (`packages/vscode/syntaxes/
  wit.tmLanguage.json`) for the 0.3 syntax — parens params and def headers,
  `::body::`, `@x(…): … !!`, `@name` glued to a word, the universal escape;
  drop pipe, scatter and record-arg scopes. Bring over S2 (bare `~` comment)
  at the same time. (User request, 2026-10-19.)

**Test suite for the redesign (done 2026-10-19, branch `chore/spec-suite`):**
`docs/spec.md` is the executable 0.3 spec; `tests/spec/` holds edge cases
and 0.3 counterparts of the frozen fixtures; every example has an
`.expected.html`; `tests/spec/pending.txt` lists what isn't implemented,
with the reason (the ratchet fails the run when a pending case starts
passing). The 0.2-syntax fixture categories and `tests/integration/` are
frozen as the `wit migrate` corpus.

### Decisions on open questions (2026-10-18)

- **A14 (attach a node to a word): allow `@name` directly after a letter** when
  `name` is a known node (core vocabulary or a def) and is not followed by `.`.
  `H@sub 2 sub@O` works; `jane@uni.edu` stays an email.
- **B16: loaded data and quoted values are literal text.** Unquoted values
  written in source are still re-parsed as markup (keeps W-2's `_italic_`).
- **C15: a def inside `(if)`/`(each)` is an error** ("definitions can't be
  conditional — put the `(if)` inside the definition").
- **B21: extend the built-in zero-dependency AsciiMath converter** — standard
  symbol and function tables, `text()`, matrices, cases, display limits.
- **Academic features (footnotes, numbering, cross-refs, citation engine, ToC)
  wait until the bugs are resolved.**
- **B7 (lists inside a sentence): a loop position on the item plus `(if)`.**
  Each loop item exposes `@a.index`, 0-based to match `@list.0`. Separators
  are written with ordinary conditionals, typically once inside a def, e.g.
  `#authorlist`. Inline loops must stay inline (the B7 bug fix). No join node
  and no separator syntax. Open detail: whether `@a.first`, `@a.last` and
  `@a.count` come too, and what happens when a record already has a field with
  that name.
- **B15 (bibliography): `+` contributions form a list the author renders with
  their own loop.** `+#bibliography: … !!` adds one entry per contribution, and
  `(each @bibliography as entry) … (end)` iterates them; the author's loop
  supplies the layout, which resolves the run-together entries. Today
  `(each @bibliography …)` fails with E_NOT_ITERABLE because the contributions
  are merged into one body. Still bugs to fix in collection:
  - a file reached by two reference paths adds its entries twice, so record
    each contribution once by file and position;
  - entries should come in the order the `+` calls are met (R21).
- **Prose-safety rules confirmed:** `reference` needs a path-like argument;
  colon-scatter keys are lowercase standalone words with clean values; parens
  must close on their own line. The lowercase form-fill key rule stands, and
  `\:` forces a body to be prose — `note\: this is prose` already works.
- **Drop the `key - value` separator; `key: value` everywhere.** `:` already
  works in records, record-arg and form-fill, and splits at the first colon,
  so `{ url: https://x.org, time: 10:30 }` is fine. There are 789 uses in 117
  files; `wit migrate` rewrites them with the pipes. It also frees ` - ` inside
  values and removes C9.
- **Parameters use parens only (decided 2026-10-18).** `@x(k: v)` is the one
  parameter syntax; `{ … }` record-arg is dropped for calls (`{}` stays for
  record *data*, e.g. `#m: { a: 1 }`). Colon-scatter is dropped. Space-separated
  parens (`@x(k v)`) are dropped; `key: value` only. Positional arguments stay
  (`@cite(Weil, 1952)`). `equals` is dropped; `is` stays. This supersedes the
  "record-arg with a body" wording above — the body form is
  `@a(href: https://x.org) the site a@` — and the multi-line record-arg form.
  Details (decided 2026-10-18):
  - **Positional order comes from an optional def header in parens:**
    `#cite(author, year)`, so `@cite(Weil, 1952)` binds by the header.
    Without a header, captures are inferred from `::name::` and only named
    calls work; a positional call to a header-less def is an error.
  - **A named value runs until the next `key:` that is a parameter of that
    node** — a declared or inferred capture, or a known attribute for a core
    name. So `@img(src: a.png, alt: A ruler, 12 inches long)` keeps the whole
    alt text. No quoting is needed (quotes occur naturally in prose values).
    Splitting therefore needs the def's parameters: done at resolve time from
    the raw parens text, or via the cross-file def pre-scan. Undefined names
    fall back to splitting before any `, identifier:`. Leftover text that
    can't be placed is an error, never dropped.
  - **Only parens glued to the name are params** (`@weil (1952)` is prose,
    as today). Inside them, parentheses balance, so
    `href: https://en.wikipedia.org/wiki/Mercury_(planet)` stays whole; only an
    unbalanced `)` in a value needs `\)`.
  - **Params may span lines:**
    ```wit
    @card(
      title: Delta
      status: draft
      owner: Mara Finch
    )
    ```
    Rule 4 changes from "close on the same line" to "close before the next
    blank line"; a blank line first is E_UNCLOSED_PAREN, which keeps the A11
    protection. (Default chosen here — revisit if blank lines inside params
    are wanted.)
  - **Positional values with a comma are an error** when they give more pieces
    than declared params: `@cite(Weil, S., 1952)` → "@cite takes 2 positional
    arguments, got 3"; write it named instead.
  - **Value splitting uses the node's declared params, "the previous value be
    damned":** in `@img(src: a.png, alt: A ruler, size: 50%)` a `, size:` starts
    a new param whenever `size` is a param of `img`. Core vocabulary declares
    its params the same way defs do.

**More decisions (2026-10-18):**
- **Universal escape:** a backslash before any punctuation is literal,
  everywhere, and disappears; a backslash before a letter, digit or space is
  kept (`C:\Users`).
- **The body slot gets a new, rarer symbol** — `...` is too common in prose.
  Symbol to be chosen.
- **Definitions declare how each param's value is read** — a modifier in the
  def header (for example markup vs. literal). Syntax to be chosen.
- **All `key: value` pairs go in the `( )` on the opening tag; none in the
  body.** Form-fill bodies for uses are dropped: a body is always content.
  `@dialogue(who: AARON)` followed by the body and `dialogue@`. This removes
  the A6 class entirely, and the lowercase-key rule becomes moot.
- **Loop items expose `@a.index` and `@a.count`.**
- **Keep the `@card: … !!` use form** (now with params in parens).
- **Bugs before releases:** discuss release timing after the fixes.
- **Body slot is `::body::`** — the body is a reserved capture. `...` becomes
  plain prose everywhere; `body` is a reserved param name.
  `#aside\n@div(class: note) ::body:: div@\naside#`
- **Value-reading modifier is a prefix word in the def header:**
  `#link(literal href, label)`. The default is markup; `literal` means the value
  is never read as Wit (URLs, emails, code). Core vocab declares e.g. `href`,
  `src` as literal.
- **Loop items expose `@a.index`, `@a.count` and `@a.last`:**
  `(each @authors as a)@a(if @a.last)(else), (end)(end)`.
- **Data defs keep form-fill** (`#weil:` followed by `author: Weil, S.` lines
  and `!!` is a record). Only node *uses* lose it. The lowercase-key rule
  therefore still applies to data-def value blocks.
- **Proposed, not yet decided:**
  - a universal escape: a backslash before any punctuation is literal,
    everywhere, and the backslash disappears (today `\!`, `\(`, `\<` and `\...`
    don't work);
  - drop colon-scatter (`@x k:v body x@`), which record-arg with a body
    replaces — the source of A7;
  - drop parens (`@x(k v)` / `@x(k: v)` / positional), which overlaps
    record-arg;
  - keep `is` and drop `equals`.

  If all are adopted, there are three call shapes: bare `@x`, record-arg
  `@x { … }` with an optional body, and form-fill.
- Still open: release timing (0.2.2 now vs. only 0.3.0).

### Loose ends noted at the end of the design session (2026-10-19)

- **Existing `body` captures:** about ten files (fixtures 25-content-in-captures,
  `feature-tour.wit`, some docs) pass content through a `body:` form-fill field
  into `::body::`. With form-fill uses gone, `wit migrate` turns that field into
  the real body: `@card(title: My card)` followed by `Line one.` and `card@`.
  The meaning is unchanged, because `::body::` is now the body slot.
- **`!!` closes value blocks only:** defs (`#x: … !!`) and the kept use form
  `@card(title: Delta): … !!`. It never closes an ordinary node use, so P0-1
  stands.
- **`index`, `count` and `last` are reserved field names (decided).** A record
  that defines one is an error at the record itself, wherever it is written:
  `#authors: [ { first: Simone, last: Weil } ] !!` → error at `last`
  ("`last` is reserved for loop positions — rename it, e.g. `surname`"). So
  `@a.last` is never ambiguous. `wit migrate` should flag existing records that
  use these names.

### Open design question: easier-to-type inline nodes (2026-10-19)

The user finds `@a … a@` awkward to type all the time; `(a … a)` is easier
(see `scratch/test.wit`). Today `(h1 … h1)` and `|h1 … h1|` are plain prose.
Nothing has been decided. The options:

1. **Editor auto-close, no language change.** Typing `@a ` makes VS Code insert
   ` a@` after the cursor; renaming the open renames the close. No prose risk.
   It only helps in VS Code. *Recommended first.*
2. **`(name … name)` for inline nodes only**, with strict rules:
   - it opens only when the word after `(` is a known node followed by a space,
     so `(see figure 2)` and `(a) first item` stay prose;
   - it needs a matching `name)` in the same paragraph, so `(a few)` stays prose;
   - block nodes keep `@section … section@`;
   - `if`, `each`, `else` and `end` stay reserved.

   Example: `See (a(href: https://x.org) the site a) and (em really em).`
   Remaining risk: a sentence with both `(a ` and a later `a)`. The
   single-letter core names (`a`, `b`, `i`, `p`, `s`, `u`) make this likelier.
3. **Anonymous close:**
   - `(em really)` is unsafe — `(a few things)` would always become a link;
   - `@em really @` is safe: a lone `@` closes the nearest open, but
     `meet me @ home` then needs `\@`.

Pipes (`|h1 … h1|`) are out: they are being removed, and `|x|` is common in
math. Open question for the user: is the pain the `@` key itself, or typing the
name twice? Decide after trying editor auto-close on real writing.

### Found while planning (2026-10-18)

- **P0-1 The stray pass treats `!!` after a same-line node as a close.** `!!` is
  not a use-side closer (DS-21 short-close was never built;
  `guides/composing.wit` says so), so `Say @em loud words !! now.` gives an empty
  `<em>` and a split paragraph instead of keeping `!!` as text. Fix
  `onBangBang` in `parser-stray.ts` to skip a same-line node, not close it.
- **P0-2 A line break before a line-ending reference at paragraph end is lost.**
  `Yours,\n@sig` → "Yours,— M. Finch". It is the mirror image of A9.
- **P0-4 The colon after `https` is eaten in a parens value.**
  `@a(href: https://x.org/a) …` → `href="https//x.org/a"`. The param splitter
  treats the second `:` as a key separator.
- **P0-5 A comma inside an unquoted named value silently truncates it.**
  `@img(src: a.png, alt: A ruler, 12 inches long)` → `alt="A ruler"`; the rest
  is dropped. Resolved by the "until the next matching `key:`" rule.
- **P0-6 Raw-node params don't accept `key: value`.** `@@diagram(engine: graphviz)`
  silently falls back to mermaid; only the space form `(engine graphviz)` works.
  Found while rewriting examples/19-diagrams for 0.3.
- **P0-3 `@hr` only works with a blank line on both sides.** `@hr` alone in a
  paragraph gives `<p><hr></p>`, and `@hr` followed by text on the next line gives
  `E_UNCLOSED_NODE`. Fixed by void core names plus the B9 paragraph split.

### Found by the story-bible project (2026-08), not yet listed above

- **S1 A record-arg can't take a body, and fails silently.** `@dialogue { who: AARON }`
  followed by a body and `dialogue@` → at top level the body becomes a separate
  paragraph and the stray `dialogue@` is deleted (no error); inside a `#def … def#`
  → a misleading `E_UNCLOSED_DEFINITION`. Cause: `parser-record-arg.ts:50`
  (`body: null`, always self-closing). Resolved by the "record-arg followed by a
  body" decision above.
- **S2 VS Code: a bare `~` line isn't highlighted as a comment.**
  `packages/vscode/syntaxes/wit.tmLanguage.json:35` `^\s*~ .*$` requires a space.
  The fix (`^\s*~(?:\s.*)?$`) is commit `51c9f9c` on branch
  `fix/tmlanguage-bare-tilde-comment` in
  `story-bible-what-worlds-are-these/scratch/witlang`. It was never pushed;
  bring it over.
- The story-bible findings #1 and #2 are B11 and A13.

## Suggested fix order

1. Prose safety: the `fallbackText → ''` fallback, then A1–A10 recognizer
   tightening, plus a `wit check` warning pass. This removes nearly all silent
   loss.
2. Paragraph model: A13, A9, B7, B8, B9, A15 (one coherent inline/block pass).
3. `wit check` = build (T1), correct file in errors (T2), `fmt` safety (T3).
4. Runtime correctness for templates: B11–B17.
5. Renderers: B18–B23, then Medium items.
6. Fix the skill and docs examples, then the academic gaps (footnotes,
   numbering, cross-refs, citations).
