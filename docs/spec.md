---
title: "Wit — Language Specification"
subtitle: "Write everything. Render anything."
author: "v0.3.0 (target)"
date: "October 2026"
---

# About this document

This is the normative description of Wit 0.3. It is also a test suite: every
`wit` example followed by an `html expected`, `md expected` or
`text expected-error` block is run by `tests/runner/spec.test.ts`. Examples
not yet implemented are listed in `tests/spec/pending.txt`; every other
example passes. Edge cases that would clutter this text live in `tests/spec/`.

Expected HTML is compared without the `<article class="wit-doc">` wrapper,
ignoring whitespace between tags and just inside block-level tags. Whitespace
inside text and between inline elements is significant.

# Introduction

Wit is a plain-text markup language with the formatting power of HTML and the
composability of a component framework, designed around a single principle: the
writer should never have to take off the writing hat.

You write prose. The structure, the formatting, the citations, the figures, the
branching, the data — all of it lives in a syntax light enough that it never
interrupts the sentence you're in the middle of. And because a Wit document
parses into a clean tree — the same kind of structure HTML produces — anything
downstream can consume it: a renderer, a typesetter, a game engine, a static-site
builder, a data pipeline.

## Why Wit exists

Markdown reads ordinary characters as control characters: a sentence starting
"1970." becomes a list, "5\*6\*7" italicises the 6, a line starting ">" becomes
a quote. The failure is invisible while you type and only shows when you
render.

Wit inverts the default. **Prose unless marked.** A blank line is a paragraph.
A sentence is a sentence. Nothing you type means anything special until you
deliberately, visibly say so — and when something only looks like markup, it
stays prose.

# Core ideas

1. **`@` uses, `#` defines.** You use a node with `@`. You define one with `#`.
2. **No fixed vocabulary.** Wit ships a core vocabulary that mirrors HTML's
   semantic shapes, but the node name is the meaning: a novelist defines
   `@chapter`, an academic `@theorem`, a game writer `@choice`.
3. **It's a DOM.** A document parses into a tree. Names carry semantics,
   nesting carries hierarchy, parameters carry attributes.
4. **The writer expresses intent; the renderer supplies meaning.**
5. **One way to do each thing.** One way to pass parameters (parens), one
   key separator (`:`), one escape character (`\`).

# Quick taste

```wit
~ A small Wit file. Everything is opt-in.

#post: { title: Why I stopped using a citation manager, author: Aldous Vane } !!

#callout
@aside ::body:: aside@
callout#

@h1 @post.title h1@

For three years I kept my references in a database. Every time I sat down to
actually _write_, I broke flow to hunt down a citation key.

@callout The tool meant to help me write was the thing stopping me. callout@
```

```html expected
<h1>Why I stopped using a citation manager</h1>
<p>For three years I kept my references in a database. Every time I sat down to
actually <em>write</em>, I broke flow to hunt down a citation key.</p>
<aside><p>The tool meant to help me write was the thing stopping me.</p></aside>
```

# Lexical structure

## Characters

Wit source is UTF-8. The characters that can carry structure are `@`, `#`,
`(`, `)`, `{`, `}`, `[`, `]`, `:`, `~`, `\`, `_`, `*`, `<`, `%` and `!`; each
does so only in the positions this document describes. Everywhere else they
are prose.

## Newlines

`LF`, `CRLF` and bare `CR` are accepted and normalised to `LF`. A trailing
newline at end of file is optional. Error locations refer to the normalised
text.

## Blank lines

A line holding only whitespace separates paragraphs. Several in a row count as
one break.

## Whitespace

Indentation is cosmetic: scope comes only from explicit open and close tokens.
Inside a line, a run of whitespace is preserved in the text; HTML rendering
displays it as one space.

## Comments

A `~` at the start of a line, followed by a space or the end of the line,
starts a line comment. A bare `~` line is an empty comment.

```wit
~ remember to verify this date
~
~ before publishing
The lighthouse was commissioned in 1847.
```

```html expected
<p>The lighthouse was commissioned in 1847.</p>
```

`~~` opens a block comment and `~~/` closes it; block comments work mid-line.

```wit
The bell ~~ TODO: confirm year ~~/ rang on the hour.
```

```html expected
<p>The bell  rang on the hour.</p>
```

A tilde attached to anything else (`~5`, `~/path`, `x~y`) is prose.

```wit
It took ~5 minutes to reach ~/data from x~y.
```

```html expected
<p>It took ~5 minutes to reach ~/data from x~y.</p>
```

A comment line between two lines of one paragraph keeps the words apart.

```wit
First line
~ a note to self
second line.
```

```html expected
<p>First line second line.</p>
```

# The prose layer

## Paragraphs

Prose is the default. A blank line separates paragraphs; a single line break
inside a paragraph is part of the text.

```wit
The keeper had not spoken aloud in eleven days.

He had not noticed, until his own voice surprised him.
```

```html expected
<p>The keeper had not spoken aloud in eleven days.</p>
<p>He had not noticed, until his own voice surprised him.</p>
```

## Emphasis

`_underscore_` is italic and `*asterisk*` is bold — the only two inline marks.

```wit
This is _italic_ and this is *bold*.
```

```html expected
<p>This is <em>italic</em> and this is <strong>bold</strong>.</p>
```

A mark needs a non-word character outside and a non-space character inside,
so arithmetic and identifiers stay prose, in any script.

```wit
I multiplied 5*6*7 in snake_case_names, and λ_1 and λ_2 differ.
```

```html expected
<p>I multiplied 5*6*7 in snake_case_names, and λ_1 and λ_2 differ.</p>
```

Emphasis may end with punctuation and may span a line break.

```wit
*Streaming inputs.* A _Journal of
Applied Things_, vol. 3.
```

```html expected
<p><strong>Streaming inputs.</strong> A <em>Journal of
Applied Things</em>, vol. 3.</p>
```

## Prose stays prose

Characters that carry structure elsewhere are prose wherever no construct can
use them. Nothing is dropped and no paragraph is split.

```wit
Contact jane.doe@uni.edu about C# and F#, see https://x.org/docs#intro, or
tweet #MeToo. Report effects (if any) in the table. The result was
surprising!! The data [...] were incomplete. We compute P(A|B) and |x|.
```

```html expected
<p>Contact jane.doe@uni.edu about C# and F#, see https://x.org/docs#intro, or
tweet #MeToo. Report effects (if any) in the table. The result was
surprising!! The data [...] were incomplete. We compute P(A|B) and |x|.</p>
```

A line beginning with the word "reference" is prose unless a path follows
(see Composition).

```wit
In this chapter we make
reference to earlier work by Smith.
```

```html expected
<p>In this chapter we make
reference to earlier work by Smith.</p>
```

Identifiers with colons in them are prose, inside nodes too.

```wit
@li See doi:10.1/abc, arXiv:2101.00001 and ISBN:0262033844. li@
```

```html expected
<li>See doi:10.1/abc, arXiv:2101.00001 and ISBN:0262033844.</li>
```

Lines that look like labels are prose in a node body.

```wit
@blockquote
Interviewer: How was it?
P12: Honestly, fine.
blockquote@
```

```html expected
<blockquote><p>Interviewer: How was it?
P12: Honestly, fine.</p></blockquote>
```

## Escapes

A backslash before any punctuation character makes that character literal,
everywhere, and the backslash is removed. A backslash before a letter, digit or
space is an ordinary character.

```wit
Use \@weil, \#tag, \*not bold\*, \_not italic\_ and \~ here.
Write \(if \@x) or \<% in docs. C:\Users\mara stays as typed.
```

```html expected
<p>Use @weil, #tag, *not bold*, _not italic_ and ~ here.
Write (if @x) or &lt;% in docs. C:\Users\mara stays as typed.</p>
```

# Nodes

A node has a name, optional parameters and an optional body. Using one starts
with `@name`.

## Bare reference

`@name` with nothing attached inserts a definition — the usual way to cite or
reuse named content.

```wit
#threshold: the last threshold !!

She crossed @threshold alone.
```

```html expected
<p>She crossed the last threshold alone.</p>
```

## Body

`@name` opens, `name@` closes; everything between is the body. A use that
fills its own lines is a block; inside a sentence it stays inline.

```wit
@aside
Fresnel lenses rarely fail. Keepers do.
aside@

She crossed the @em last em@ threshold. @em Crucially em@, she did not look back.
```

```html expected
<aside><p>Fresnel lenses rarely fail. Keepers do.</p></aside>
<p>She crossed the <em>last</em> threshold. <em>Crucially</em>, she did not look back.</p>
```

A line break after an inline close or a reference reads as a space.

```wit
#weil: Weil (1952) !!

Attention, as argued by @weil
is a moral act. It is @em rare em@
and hard.
```

```html expected
<p>Attention, as argued by Weil (1952)
is a moral act. It is <em>rare</em>
and hard.</p>
```

## Parameters

Parameters go in parens attached to the name — no space between — as
`key: value` pairs separated by commas. This is the only parameter syntax.

```wit
@img(src: lamp.png, alt: The second-order Fresnel lens)
```

```html expected
<img src="lamp.png" alt="The second-order Fresnel lens">
```

Parens separated from the name by a space are prose.

```wit
#weil: Weil !!

As @weil (1952) argued.
```

```html expected
<p>As Weil (1952) argued.</p>
```

A value runs until the next `key:` that is a parameter of that node, so a
value may contain commas and colons. No quoting is needed.

```wit
@img(src: a.png, alt: Note: a ruler, 12 inches long)
```

```html expected
<img src="a.png" alt="Note: a ruler, 12 inches long">
```

A glued `(` that starts with `if`, `each`, `else` or `end` is a statement, not
parameters, so statements can follow a reference directly.

```wit
#xs: [ a, b ] !!

(each @xs as x)<@x>(end) and (each @xs as x)@x(end).
```

```html expected
<p>&lt;a&gt;&lt;b&gt; and ab.</p>
```

Parentheses inside a value balance, so URLs keep theirs.

```wit
See @a(href: https://en.wikipedia.org/wiki/Mercury_(planet)) Mercury a@.
```

```html expected
<p>See <a href="https://en.wikipedia.org/wiki/Mercury_(planet)">Mercury</a>.</p>
```

Parameters may span lines, one per line; commas are then optional. A blank
line before the closing `)` is an error, so a forgotten `)` cannot swallow the
document.

```wit
@img(
  src: lamp.png
  alt: The second-order Fresnel lens
)
```

```html expected
<img src="lamp.png" alt="The second-order Fresnel lens">
```

```wit
@img(src: lamp.png,

The rest of the document.
```

```text expected-error
E_UNCLOSED_PAREN at 1:5
```

Parameters and a body combine: parameters on the opening tag, content in the
body. A body is always content; it is never scanned for parameters.

```wit
See @a(href: https://x.org) the site a@ for more.
```

```html expected
<p>See <a href="https://x.org">the site</a> for more.</p>
```

## Positional parameters

A definition header lists its parameters in order. Calls may then pass values
by position, by name, or both — positional first.

```wit
#cite(author, year)
::author:: (::year::)
cite#

As @cite(Weil, 1952) argued, and @cite(author: Berger, year: 1972) agreed.
```

```html expected
<p>As Weil (1952) argued, and Berger (1972) agreed.</p>
```

A positional value cannot contain a comma: more pieces than declared
parameters is an error. Use names instead.

```wit
#cite(author, year)
::author:: (::year::)
cite#

@cite(Weil, S., 1952)
```

```text expected-error
E_TOO_MANY_ARGUMENTS at 5:1
```

Positional values need a header to bind to.

```wit
#cite
::author:: (::year::)
cite#

@cite(Weil, 1952)
```

```text expected-error
E_POSITIONAL_WITHOUT_HEADER at 5:1
```

## Closing tags

A definition without `::body::` takes no body, so its uses need no closing
tag, wherever they sit.

```wit
#sig
— M. Finch, Keeper
sig#

Yours,
@sig
and with thanks.
```

```html expected
<p>Yours,
— M. Finch, Keeper
and with thanks.</p>
```

Closing such a use is an error, not a silently dropped body.

```wit
#sig
— M. Finch, Keeper
sig#

@sig With thanks. sig@
```

```text expected-error
E_BODY_WITHOUT_SLOT at 5:1
```

A close pairs with the nearest open of the same name, so an earlier closeless
use is never captured by a later close.

```wit
See @a(href: a.org) here, and @a(href: b.org) the second site a@.
```

```html expected
<p>See <a href="a.org"></a> here, and <a href="b.org">the second site</a>.</p>
```

The void core names — `br`, `hr`, `img` — never take a body. A block element
on its own line ends the paragraph before it.

```wit
Above the rule.
@hr
Below the rule.
```

```html expected
<p>Above the rule.</p>
<hr>
<p>Below the rule.</p>
```

A use whose definition has `::body::` (or a core container such as `section`)
must be closed when it opens a block.

```wit
@section
Some text that never ends.
```

```text expected-error
E_UNCLOSED_NODE at 1:1
```

## Attaching a node to a word

`@name` may follow a letter directly when `name` is a known node and is not
followed by `.` — for formulas, units and marks. Email addresses stay prose.

```wit
Water is H@sub 2 sub@O, the area is 12 km@sup 2 sup@, and jane@uni.edu replied.
Line one@br
line two.
```

```html expected
<p>Water is H<sub>2</sub>O, the area is 12 km<sup>2</sup>, and jane@uni.edu replied.
Line one<br>
line two.</p>
```

## Parenthesis form

`(name … name)` is `@name … name@`, for any known node — easier to type.
Params glue to the name as usual.

```wit
#tip
Tip: ::body::
tip#

(h1 The Keeper h1)

See (em really em) and (a(href: https://x.org) the site a).

(tip Keep the wick trimmed. tip)
```

```html expected
<h1>The Keeper</h1>
<p>See <em>really</em> and <a href="https://x.org">the site</a>.</p>
<p>Tip: Keep the wick trimmed.</p>
```

Blocks work the same way:

```wit
(section
The beam swept the harbour.
section)
```

```html expected
<section><p>The beam swept the harbour.</p></section>
```

A `(name` alone on its line closes at a `name)` alone on a later line, so the
body can run over several paragraphs.

```wit
(section
The beam swept the harbour.

The keeper slept.
section)
```

```html expected
<section><p>The beam swept the harbour.</p><p>The keeper slept.</p></section>
```

Across a blank line, both ends must stand alone; otherwise it is prose.

```wit
(section
The beam swept the harbour.

The keeper slept, section) and woke.
```

```html expected
<p>(section
The beam swept the harbour.</p><p>The keeper slept, section) and woke.</p>
```

It opens only when a known node name and a space, line break or its params
follow `(`, and the matching `name)` closes it in the same paragraph. Other
parentheses are prose.

```wit
(see figure 2) — (a) first item, (a few notes), and (em dash).
```

```html expected
<p>(see figure 2) — (a) first item, (a few notes), and (em dash).</p>
```

## Value-block use

`@name(…):` opens a block that `!!`, alone on its line, closes — handy when the
body is long and the closing tag would be far away.

```wit
#card(title)
@section
@h3 ::title:: h3@
::body::
section@
card#

@card(title: Delta):
The beam swept the harbour.
!!
```

```html expected
<section><h3>Delta</h3><p>The beam swept the harbour.</p></section>
```

`!!` closes only value blocks; elsewhere it is two exclamation marks.

```wit
Say @em loud words em@ now!!
```

```html expected
<p>Say <em>loud words</em> now!!</p>
```

## Indentation is cosmetic

```wit
@section
  @aside Keepers do. aside@
  He read the letter twice.
section@
```

```html expected
<section><aside><p>Keepers do.</p></aside><p>He read the letter twice.</p></section>
```

# Defining nodes

`#` defines. This is how you build the vocabulary for your document.

## Block definition

`#name` opens and `name#` closes. Inside, `::param::` inserts a parameter and
`::body::` marks where the use's body goes.

```wit
#chapter(number, title)
@h2 ::number:: — ::title:: h2@
::body::
chapter#

@chapter(I, The Keeper)
For eleven days the lamp had burned untended.
chapter@
```

```html expected
<h2>I — The Keeper</h2>
<p>For eleven days the lamp had burned untended.</p>
```

The header is optional. Without one, parameters are inferred from the
`::name::` placeholders and must be passed by name.

```wit
#farewell
Goodbye, ::name::.
farewell#

@farewell(name: Tauraj)
```

```html expected
<p>Goodbye, Tauraj.</p>
```

`...` is ordinary prose, inside definitions too. `body` is reserved for the
body slot.

```wit
#quote
He said ... and stopped: ::body::
quote#

@quote Enough. quote@
```

```html expected
<p>He said ... and stopped: Enough.</p>
```

## How values are read

By default a value is read as Wit, so emphasis and references work inside it.
A header can mark a parameter `literal`: its value is used exactly as written.
Core attributes such as `href` and `src` are literal.

```wit
#link(literal href, label)
@a(href: ::href::) ::label:: a@
link#

Read @link(href: https://x.org/a_b_c, label: the _paper_).
```

```html expected
<p>Read <a href="https://x.org/a_b_c">the <em>paper</em></a>.</p>
```

## Single-line and value-block definitions

`#name: value !!` defines named content in one line; the value may span lines
up to `!!`.

```wit
#year: 1923 !!
#place: Dunmore Head !!
#epigraph:
The sea does not forgive forgetting.
— coastal proverb
!!

In @year at @place.

@epigraph
```

```html expected
<p>In 1923 at Dunmore Head.</p>
<p>The sea does not forgive forgetting.
— coastal proverb</p>
```

A value block may hold several paragraphs; they stay paragraphs.

```wit
#note:
The lamp was lit at dusk.

It burned until dawn.
!!

@note
```

```html expected
<p>The lamp was lit at dusk.</p><p>It burned until dawn.</p>
```

A `#name:` that ends its line opens a value block; without its `!!` the
definition is unclosed.

```wit
#epigraph:
The sea does not forgive forgetting.

@epigraph
```

```text expected-error
E_UNCLOSED_DEFINITION at 1:1
```

A header works on single-line definitions too.

```wit
#cite(author, year): ::author:: (::year::) !!

As @cite(Weil, 1952) argued.
```

```html expected
<p>As Weil (1952) argued.</p>
```

A definition cannot sit inside a conditional or loop — put the condition
inside the definition instead.

```wit
#flags: { draft: true } !!

(if @flags.draft)
#status: DRAFT !!
(end)
```

```text expected-error
E_CONDITIONAL_DEFINITION at 4:1
```

Nor can a `reference` — files are read before any condition is tested.

```wit
#draft: true !!

(if @draft)
reference ./draft-notes.wit
(end)
```

```text expected-error
E_CONDITIONAL_DEFINITION at 4:1
```

## Additive partials

`+#name` adds an entry to a list instead of redefining. Entries are collected
from every file before rendering, in the order the `+` definitions are met,
and each entry is added once however many references reach its file. The
author renders the list with a loop.

```wit
@ol
(each @bibliography as entry)
@li @entry li@
(end)
ol@

+#bibliography: Weil, S. (1952). _Gravity and Grace_. !!
+#bibliography: Berger, J. (1972). _Ways of Seeing_. !!
```

```html expected
<ol><li>Weil, S. (1952). <em>Gravity and Grace</em>.</li><li>Berger, J. (1972). <em>Ways of Seeing</em>.</li></ol>
```

An entry may be a record; the loop reads its fields.

```wit
+#figure: { caption: The lamp room, src: lamp.png } !!
+#figure: { caption: The gallery, src: gallery.png } !!

@ul
(each @figure as f)
(li @f.caption — @f.src li)
(end)
ul@
```

```html expected
<ul><li>The lamp room — lamp.png</li><li>The gallery — gallery.png</li></ul>
```

Used bare on its own line, the list renders one paragraph per entry.

```wit
+#sources: Weil, S. (1952). _Gravity and Grace_. !!
+#sources: Berger, J. (1972). _Ways of Seeing_. !!

@sources
```

```html expected
<p>Weil, S. (1952). <em>Gravity and Grace</em>.</p><p>Berger, J. (1972). <em>Ways of Seeing</em>.</p>
```

# Records

A record is a set of named values in `{ … }`, written `key: value`. A key may
contain spaces; the first `:` ends it.

```wit
#keeper: { name: Aldous Vane, years at post: 31, lamp lit: true } !!

@keeper.name served @keeper.years_at_post years.
```

```html expected
<p>Aldous Vane served 31 years.</p>
```

A value runs until the next `key:`, so it may hold commas.

```wit
#paper: { abstract: Short, plain, and honest., year: 2026 } !!

@paper.abstract (@paper.year)
```

```html expected
<p>Short, plain, and honest. (2026)</p>
```

Records may span lines; commas are then optional. They nest.

```wit
#keeper: {
  name: Aldous Vane
  history: { years: 31, incidents: 2 }
} !!

@keeper.history.incidents incidents.
```

```html expected
<p>2 incidents.</p>
```

A value-block definition whose lines are all `key: value` is a record too
(form-fill). Keys are lowercase identifiers here.

```wit
#weil:
  author: Weil, S.
  year: 1952
!!

@weil.author (@weil.year)
```

```html expected
<p>Weil, S. (1952)</p>
```

Numbers keep the form they were written in.

```wit
#stats: { p: 0.050, isbn: 0262033844, version: 3.10 } !!

p = @stats.p, ISBN @stats.isbn, version @stats.version.
```

```html expected
<p>p = 0.050, ISBN 0262033844, version 3.10.</p>
```

`index`, `count` and `last` are reserved for loop positions; a record may not
use them as field names.

```wit
#authors: [ { first: Simone, last: Weil } ] !!
```

```text expected-error
E_RESERVED_FIELD at 1:30
```

The old `key - value` separator is no longer accepted.

```wit
#world: { location - Bag End } !!
```

```text expected-error
E_MALFORMED_RECORD at 1:11
```

# Collections

`[ … ]` holds an ordered list of values or records.

```wit
#themes: [ attention, perception, moral failure ] !!
#findings: [
  { claim: Attention precedes perception, strength: strong }
  { claim: Looking is never neutral, strength: moderate }
] !!

@themes.1, and @findings.0.claim.
```

```html expected
<p>perception, and Attention precedes perception.</p>
```

# Data access

Dot paths reach into records and collections; numeric segments index from 0.
Keys match loosely: `years at post`, `years_at_post` and `yearsAtPost` are the
same key. A missing field renders as an unresolved marker.

```wit
#keeper: { name: Aldous Vane } !!

@keeper.name, @keeper.nickname.
```

```html expected
<p>Aldous Vane, <span class="wit-unresolved">@keeper.nickname</span>.</p>
```

# Conditionals

Statements are wrapped in parentheses so logic reads as an aside.

```wit
#book: { status: draft } !!

(if @book.status is draft)
Draft — do not distribute.
(else)
Final.
(end)
```

```html expected
<p>Draft — do not distribute.</p>
```

`is` compares; the right side is a value. A bare subject tests truthiness —
defined, non-empty, not `false`, not `null`, not `0`. Simple definitions can
be tested too.

```wit
#draft: true !!
#meter: { value: 99 } !!

(if @draft)Draft. (end)(if @meter.value is 99)On target.(end)
```

```html expected
<p>Draft. On target.</p>
```

Inside a line, `(else)` and `(end)` may touch the word before them.

```wit
#draft: true !!

Status: (if @draft)draft(else)final(end), and the f(end) of prose stays.
```

```html expected
<p>Status: draft, and the f(end) of prose stays.</p>
```

A statement must end with `(end)`.

```wit
#p: { draft: true } !!

(if @p.draft)
Draft.

The rest of the paper.
```

```text expected-error
E_UNCLOSED_STATEMENT at 3:1
```

`equals` was removed; use `is`.

```wit
#p: { status: draft } !!

(if @p.status equals draft) Draft. (end)
```

```text expected-error
E_MALFORMED_STATEMENT at 3:1
```

# Iteration

`(each @list as name) … (end)` repeats its body for every item. Written inline
it stays inline. Each item exposes its position: `index` (from 0), `count` and
`last`.

```wit
#authors: [ Smith, Brown, Jones ] !!

By (each @authors as a)@a(if @a.last)(else), (end)(end).
```

```html expected
<p>By Smith, Brown, Jones.</p>
```

```wit
#themes: [ attention, perception ] !!

@ol
(each @themes as t)
@li @t (@t.index of @t.count) li@
(end)
ol@
```

```html expected
<ol><li>attention (0 of 2)</li><li>perception (1 of 2)</li></ol>
```

Iterating something that is not a list is an error.

```wit
#x: { name: Ada } !!

(each @x as item)@item(end)
```

```text expected-error
E_NOT_ITERABLE at 3:7
```

# Scripting

`<% … %>` runs JavaScript. Inline, the expression's value is inserted; this
works inside node bodies too. Scripts read the document through the `lh`
bridge (see `packages/skill` reference 05 for the full API).

```wit
#paper: { words: 4200 } !!

@section The paper has <% lh.data.paper.words %> words. section@
```

```html expected
<section><p>The paper has 4200 words.</p></section>
```

A script that throws raises `E_SCRIPT_ERROR`.

# Composition

`reference` followed by a path pulls in another file's definitions and data.
The path starts with `./`, `../`, `/` or `~/`, or ends in `.wit`; paths are
relative to the referencing file. A `.bib` file is read as citation sources
(see Academic writing). A folder stands for its `main.wit`, and
`wit/<name>` is a template (`reference wit/paper`): the nearest
`.wit/templates/<name>` above the file, then `~/.wit/templates`, then
`WIT_TEMPLATES_PATH`, then the templates bundled with Wit.

```wit
reference ./shared/schema.wit
reference ./chapters/one.wit
```

Definitions from every file of the graph are visible everywhere — a
referenced file may use a name its parent or a sibling defines — and `+#`
entries from all of them collect into one list — so each chapter can register
its own bibliography entries and table-of-contents rows. A file's own
definition overrides a referenced one of the same name, everywhere it is used;
two referenced files defining one name raise `E_DUPLICATE_DEFINITION`. A
referenced file's top-level `@@style` blocks apply too, before the document's
own. `(name … name)` opens for any name defined in the graph. A missing file raises
`E_MISSING_REFERENCE_FILE`; a cycle raises `E_CIRCULAR_REFERENCE`; an error in a
referenced file is reported against that file. Multi-file cases live in
`tests/spec/composition/`.

# Core vocabulary

These names need no definition. Each declares its parameters, like a
definition header; `literal` parameters are used as written.

| Category    | Names | Parameters |
| ----------- | ----- | ---------- |
| Headings    | `h1` … `h6` | `id` |
| Inline      | `em`, `strong`, `code`, `u`, `s`, `sub`, `sup`, `mark`, `small`, `span`, `cite` | `id`, `class` |
| Void        | `br`, `hr` | — |
| Lists       | `ul`, `ol`, `li`, `dl`, `dt`, `dd` | `id`, `class` |
| Links/media | `a`, `img`, `figure`, `figcaption`, `audio`, `video` | `a`: literal `href`, `title`; `img`: literal `src`, `alt`, `size`, `align`; media: literal `src`, `controls` |
| Tables      | `table`, `thead`, `tbody`, `tfoot`, `tr`, `th`, `td`, `caption`, `row`, `col` | `table`: `rows`, `schema`, `caption`, `header` |
| Blocks      | `p`, `blockquote`, `pre`, `div` | `id`, `class` |
| Sectioning  | `section`, `article`, `aside`, `header`, `footer`, `nav`, `main` | `id`, `class` |
| Raw         | `@@name … name@@` (verbatim), `@@@name … name@@@` (frozen) — `code`, `pre`, `math`, `mathblock`, `diagram`, `style`, `script` | |
| Academic    | `ref`, `fn`, `contents`, `footnotes`, `bibliography`; `cite` with an id | see Academic writing |

`img` is void. `@node(type: x, …)` is an opaque pass-through for custom
renderers. A definition may reuse a core name; it then replaces the core
meaning.

```wit
@h2(id: methods) Methods h2@
@ul
@li First li@
@li Second li@
ul@
```

```html expected
<h2 id="methods">Methods</h2>
<ul><li>First</li><li>Second</li></ul>
```

# Tables

`@table` builds a table from `rows` — a list of rows, the first being the
header — or from child `@row`/`@col` nodes, whose cells may hold rich content.

```wit
@table(caption: Practicum hours, rows: [
  [Client hours, COUN603, Total]
  [One to one, 62.75, 104]
])
```

```html expected
<table><caption>Practicum hours</caption><thead><tr><th>Client hours</th><th>COUN603</th><th>Total</th></tr></thead><tbody><tr><td>One to one</td><td>62.75</td><td>104</td></tr></tbody></table>
```

`schema` picks and labels the columns of a list of records.

```wit
#sites: [
  { name: Dunmore Head, status: operational }
  { name: Carrick Point, status: maintenance }
] !!

@table(schema: { name: Site, status: Status }, rows: @sites)
```

```html expected
<table><thead><tr><th>Site</th><th>Status</th></tr></thead><tbody><tr><td>Dunmore Head</td><td>operational</td></tr><tr><td>Carrick Point</td><td>maintenance</td></tr></tbody></table>
```

# Academic writing

Numbering, cross-references, a table of contents, footnotes and citations
are built in. Templates turn on what suits them (`wit/paper` numbers
sections); a document sets or overrides each one with a definition.

## Numbering and cross-references

`#wit_number_headings: h2 !!` numbers headings from that level down. A
figure, table or display equation with an `id` is numbered (all of them with
`#wit_number_figures: true !!`). `@ref(id)` links to one by its number;
`@ref(id, number)` gives the number alone. An unknown id is `E_UNKNOWN_LABEL`.

```wit
#wit_number_headings: h2 !!

(h2(id: method) Method h2)

@figure(src: lamp.png, caption: The lamp room, id: lamp)

As @ref(method) shows, @ref(lamp) is the lamp room.
```

```html expected
<h2 id="method"><span class="wit-number">1</span> Method</h2><figure id="lamp"><img src="lamp.png" alt="The lamp room"><figcaption>Figure 1. The lamp room</figcaption></figure><p>As <a href="#method">Section 1</a> shows, <a href="#lamp">Figure 1</a> is the lamp room.</p>
```

`#wit_labels: { figure: Fig. } !!` changes the words (`section`, `figure`,
`table`, `equation`, `contents`). A heading inside a `wit-` piece (an
abstract, a reference list) or with a class of its own is not numbered.

## Contents

`@contents(depth: n)` lists the headings, linked and nested, `n` levels deep
(2 by default). Headings without an id get one from their words. A PDF gets
bookmarks; Chrome's PDF can't print page numbers in the list.

```wit
@contents

(h2 Introduction h2)

(h3 Scope h3)
```

```html expected
<nav class="wit-contents"><h2>Contents</h2><ul><li><a href="#introduction">Introduction</a><ul><li><a href="#scope">Scope</a></li></ul></li></ul></nav><h2 id="introduction">Introduction</h2><h3 id="scope">Scope</h3>
```

## Footnotes

`(fn … fn)` is a footnote; it may touch the word before it. Notes are listed
where `@footnotes` stands, or else before each chapter heading, before the
reference list, and at the end. They are endnotes: Chrome's PDF can't place
notes at the foot of a page.

```wit
The log survives.(fn Except for 1931. fn)
```

```html expected
<p>The log survives.<sup class="wit-fnref"><a href="#fn-1" id="fnref-1">1</a></sup></p><section class="wit-footnotes"><ol><li id="fn-1">Except for 1931. <a href="#fnref-1" class="wit-backref">↩</a></li></ol></section>
```

## Citations

Sources are records with an `id` in `#sources`, or `+#sources` entries, or a
BibTeX file (`reference ./refs.bib`). Authors are `Last, First`, separated by
`;`. A source's kind — book, article, chapter, thesis, report, web page —
comes from its fields (`journal`, `booktitle`, `school`, `institution`, a
`url` alone) or `type:`. `@cite(id)`, `@cite(id, p. 117)`, `@cite(a, 3; b, 7)` and
`@cite(id, narrative: true)` format in the document's style —
`#wit_citation_style: apa | mla | chicago !!`, APA by default.
`@bibliography` lists the works cited (every source, when none is), sorted.
An unknown id is `E_UNKNOWN_SOURCE`. With a body, `@cite … cite@` is still
the `<cite>` element. APA and Chicago suffix one author's works of one year
(`1952a`); MLA adds a short title (`short:`, else the title up to a colon)
for an author with several works.

A house style is a library: definitions `#wit_reference(…)` and
`#wit_citation(…)`, in a template or the project, format the entries and the
in-text citations from the fields their headers name.

```wit
#sources: [
  { id: weil, author: Weil, Simone, year: 1952, title: Gravity and Grace, publisher: Routledge },
] !!

Attention is generous @cite(weil, 117).

@bibliography
```

```html expected
<p>Attention is generous (Weil, 1952, p. 117).</p><section class="wit-bibliography"><h2>References</h2><p>Weil, S. (1952). <em>Gravity and Grace</em>. Routledge.</p></section>
```

# Scalars

In records, collections and condition values, `-?[0-9]+(\.[0-9]+)?` is a
number, exact `true`/`false` a boolean, exact `null` null, and anything else
text. Numbers keep their written form when rendered. A quoted value
(`"Came, H."`) is always text.

# Removed syntax

Wit 0.3 removed several older forms. `wit migrate <file>` rewrites them.

| Old form | Now | Old form in 0.3 |
| --- | --- | --- |
| `@x \|k v\|`, `@x \|k - v\|`, `@x \|flag!\|` | `@x(k: v)`, `@x(flag: true)` | `E_PIPE_SYNTAX_REMOVED` |
| `#x \|\|a, b\|\|` capture list | `#x(a, b)` header | `E_PIPE_SYNTAX_REMOVED` |
| `@x { k: v }` call | `@x(k: v)` | `E_REMOVED_SYNTAX` |
| `@x(k v)` space-separated | `@x(k: v)` | `E_REMOVED_SYNTAX` |
| `@x k:v body x@` colon-scatter | `@x(k: v) body x@` | prose |
| form-fill use body (`@x` + `k: v` lines) | `@x(k: v)` + body | prose |
| `...` body slot | `::body::` | prose |
| `{ k - v }` | `{ k: v }` | `E_MALFORMED_RECORD` |
| `(if @x equals v)` | `(if @x is v)` | `E_MALFORMED_STATEMENT` |
| mid-body pipe switching | child nodes or closeless markers, e.g. `@cue(mood: tense)` | — |

```wit
@cite |author Weil| |year 1952|
```

```text expected-error
E_PIPE_SYNTAX_REMOVED at 1:7
```

```wit
@img { src: a.png }
```

```text expected-error
E_REMOVED_SYNTAX at 1:6
```

# Errors

Every error has a stable code, a message and a location naming the file it is
in.

| Code | When |
| --- | --- |
| `E_UNCLOSED_NODE` | a block-opening use with a body slot never closes |
| `E_UNCLOSED_DEFINITION` | `#name` without `name#` or `!!` |
| `E_UNCLOSED_COMMENT` | `~~` without `~~/` |
| `E_UNCLOSED_PAREN` | params not closed before a blank line |
| `E_UNCLOSED_STATEMENT` | `(if …)` / `(each …)` without `(end)` |
| `E_UNCLOSED_COLLECTION`, `E_UNCLOSED_SCRIPT`, `E_UNCLOSED_RAW_NODE` | `[`, `<%`, `@@x` not closed |
| `E_MISMATCHED_CLOSE` | a close that pairs with no open, inside a node |
| `E_MALFORMED_RECORD` | a record that is not `key: value` pairs |
| `E_MALFORMED_STATEMENT` | a statement header other than `(if @path …)` / `(each @path as name)` |
| `E_MALFORMED_FORM_FIELD` | a non-field line in a form-fill data definition |
| `E_PIPE_SYNTAX_REMOVED`, `E_REMOVED_SYNTAX` | a removed 0.2 form (see above) |
| `E_BODY_WITHOUT_SLOT` | a body given to a definition without `::body::` |
| `E_TOO_MANY_ARGUMENTS` | more positional values than header parameters |
| `E_POSITIONAL_WITHOUT_HEADER` | positional values for a definition with no header |
| `E_MISSING_PARAM`, `E_UNKNOWN_PARAM` | a required parameter missing, or one the node doesn't declare |
| `E_RESERVED_FIELD` | a record field named `index`, `count` or `last` |
| `E_CONDITIONAL_DEFINITION` | a definition inside `(if …)` or `(each …)` |
| `E_UNRESOLVED_REFERENCE` | `@name` with no definition |
| `E_UNKNOWN_LABEL`, `E_UNKNOWN_SOURCE` | `@ref(id)` or `@cite(id)` naming nothing |
| `E_CIRCULAR_REFERENCE`, `E_MISSING_REFERENCE_FILE` | reference graph problems |
| `E_DUPLICATE_DEFINITION`, `E_PARTIAL_SHAPE_MISMATCH` | conflicting definitions |
| `E_NOT_ITERABLE`, `E_AMBIGUOUS_RECORD_KEY`, `E_TYPE_MISMATCH` | data problems |
| `E_EXPANSION_DEPTH_LIMIT`, `E_SCRIPT_ERROR`, `E_LOAD_FAILED` | runtime problems |

`wit check` and `wit build` also print warnings, as `file:line:col: warning:
CODE: message`. A warning never stops a build.

| Warning | Meaning |
| --- | --- |
| `W_UNRESOLVED_FIELD` | `@r.autor` names no value; it renders as a marker |
| `W_UNUSED_DEFINITION` | a definition in a file with content of its own that nothing uses, so its text never appears |
| `W_SUSPECT_PARAM` | `@img(src: a.png, bogus: 1)`: a `, key:` the node doesn't declare, read as part of the value before it |

# The AST

A document parses into a tree; every node has a `kind` and a source `loc`.

| Kind | Shape |
| --- | --- |
| `document`, `paragraph`, `comment` | containers and comments |
| `nodeUse` | `@name`, with `params` (`paramsSource: 'parens' \| 'none'`) and `body` (`null` when closeless) |
| `nodeDef`, `dataDef` | definitions; `nodeDef.params` lists the header, each with an optional `literal` mode |
| `record`, `collection` | data values |
| `ifStatement`, `eachStatement` | statements |
| `scriptBlock`, `referenceDirective` | scripts and references |
| `text`, `italic`, `bold`, `interpolation`, `bodySlot`, `scriptCall` | inline kinds (`bodySlot` is `::body::`) |
| `stringValue`, `numberValue` (with its source `raw`), `booleanValue`, `nullValue` | scalar kinds |

Types live in `packages/parser/src/ast.ts`, exported from `@witlang/parser`.

# Tools

```
wit parse <file>                     AST as JSON
wit check <file>… [--sources f]      dry-run build (parse, load, resolve, expand)
wit build <file> [-o out.html|.md|.pdf] [--fragment|--raw]
wit fmt <file> [-w]                  re-indent without changing meaning
wit migrate <file>… [-w]             rewrite 0.2 syntax to 0.3
wit tokens [--parser] <file> | -e <source>
```

Packages: `@witlang/parser` (`parse`, `lex`, `parserTokens`, AST types),
`@witlang/runtime` (`resolve`, `expand`), `@witlang/render-html`,
`@witlang/render-markdown`, `@witlang/cli`. Zero runtime dependencies.

# Worked example

```wit
#report: { title: Q3 Operations Review, status: final } !!
#metrics: [
  { label: Uptime, value: 99.2%, met: false }
  { label: Incidents, value: 3, met: true }
] !!

#metric(label, value, met)
@li ::label:: — ::value::(if ::met::) ✓(end) li@
metric#

@h1 @report.title h1@

(if @report.status is draft)
@aside Draft — not for circulation. aside@
(end)

@ul
(each @metrics as m)
@metric(@m.label, @m.value, @m.met)
(end)
ul@
```

```html expected
<h1>Q3 Operations Review</h1>
<ul><li>Uptime — 99.2%</li><li>Incidents — 3 ✓</li></ul>
```

# Design principles

1. **Prose unless marked.** Nothing typed means anything special by accident.
2. **One source, many outputs.** The renderer decides what the tree becomes.
3. **Cost scales with rarity.** Sentences cost nothing; structure carries a
   light, visible mark.
4. **One way to do each thing.** Parens for parameters, `:` for keys, `\` to
   escape.
5. **Name the meaning.** `@finding` reads as "this is a finding".
6. **Never lose text silently.** If Wit can't use something, it stays prose or
   it is an error.

# Syntax reference

| Syntax | Meaning |
| --- | --- |
| `_x_`, `*x*` | italic, bold |
| `~ x`, `~~ x ~~/` | line comment, block comment |
| `@name` | bare reference / closeless use |
| `@name … name@` | use with a body |
| `@name(k: v, …)` | parameters (may span lines) |
| `@name(v1, v2)` | positional parameters (needs a header) |
| `@name(…): … !!` | value-block use |
| `@x.field.0` | data access |
| `#name … name#` | block definition |
| `#name(a, literal b)` | definition header |
| `#name: value !!` | single-line / value-block definition |
| `+#name` | add an entry to a list |
| `::name::`, `::body::` | parameter, body slot |
| `{ k: v }`, `[ a, b ]` | record, collection |
| `(if @x is v)` `(else)` `(end)` | conditional |
| `(each @xs as x)` … `(end)`, `@x.index` / `.count` / `.last` | iteration |
| `reference ./path.wit` | pull in another file |
| `<% … %>`, `@scriptCall(fn, …)` | JavaScript |
| `\` + punctuation | literal character |
