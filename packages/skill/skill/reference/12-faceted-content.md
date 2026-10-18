# Faceted content — one source, many views

Draft and final, public and internal, paper and slides. Model each facet as
a data flag, gate content on it with `(if …)`, and give each edition its own
root file when the set of files differs.

## Gate blocks on a flag

```wit
#edition: { audience: public, status: draft } !!

(h2 Results h2)

Response rates rose in every region.

(if @edition.status is draft)
(aside(class: editorial) Check the Q3 figures with finance. aside)
(end)

(if @edition.audience is internal)
@section
(h3 Appendix: raw survey data h3)
Respondent-level tables follow.
section@
(end)
```

Change one field in `#edition` and every gate follows.

## Inline notes that vanish

Put the condition inside a definition to gate a phrase mid-sentence:

```wit
#edition: { status: draft } !!

#todo
(if @edition.status is draft)(strong TODO: strong) ::body::(end)
todo#

Rates rose in every region. (todo check the Q3 figures. todo) Margins held.
```

With `status: final` the note renders nothing. Notes that never render are
comments: `~ check with finance`.

## Membership

There is no `contains` and no `or`. Keep one boolean per facet and test it
directly:

```wit
#edition: { public: true, internal: false } !!

(if @edition.internal)
Internal only.
(end)
(if @edition.public)
Everyone sees this.
(end)
```

Per-item audiences in a list work the same way:

```wit
#sections: [
  { title: Introduction, public: true }
  { title: Methods, public: false }
  { title: Findings, public: true }
] !!

(each @sections as s)
(if @s.public)
(h2 @s.title h2)
(end)
(end)
```

For anything richer (sets of tags, grouping), filter in a `<% %>` script —
[`11-derived-content-recipes.md`](./11-derived-content-recipes.md).

## Paper and slides from one source

```wit
#target: { slides: false } !!

(if @target.slides)
@node(type: slide, title: Introduction)
The question: is attention a form of labour?
node@
(else)
@section
(h2 Introduction h2)
A long introduction that establishes context, surveys prior work, and
previews the argument.
section@
(end)

(h2 The argument h2)
Attention, properly understood, is labour.
```

`@node(type: …)` is a pass-through for a custom renderer
([`08-custom-nodes.md`](./08-custom-nodes.md)); content outside any gate
appears in both.

## Citation style as a facet

`reference` inside `(if …)` is not loaded, so a style switch is either a
flag tested inside one `#cite` definition, or one root file per style that
references a different `citations/<style>.wit`. See
[`14-citation-styles-and-footnotes.md`](./14-citation-styles-and-footnotes.md).

## One root file per edition

When editions ship different files, write a small root per edition: it sets
the flags, references what that edition includes, and places it.

```wit fragment
~ report-internal.wit
#edition: { audience: internal, status: final } !!
reference ./shared/body.wit
reference ./appendix/raw-data.wit

@body

@appendix
```

```wit fragment
~ report-public.wit
#edition: { audience: public, status: final } !!
reference ./shared/body.wit

@body
```

Build each root separately (`wit build report-internal.wit`). Chapter files
don't know which edition they are in; the diff between editions is visible in
the root files. This is also how to target different outputs (web, print,
slides): a root per target that sets a flag — scripts get no render-target
value from the runtime.

## When not to facet

- The audiences want substantially different text — write two documents.
- The hidden material outweighs the shared material.
- The "facet" is a private note — use a `~` comment.

## See also

- [`03-data-records-iteration.md`](./03-data-records-iteration.md) — conditionals and iteration.
- [`09-self-organising-documents.md`](./09-self-organising-documents.md) — data-driven section order.
- [`10-document-assembly.md`](./10-document-assembly.md) — `reference` and root files.
- [`11-derived-content-recipes.md`](./11-derived-content-recipes.md) — filtering and grouping in scripts.
- [`14-citation-styles-and-footnotes.md`](./14-citation-styles-and-footnotes.md) — citation style as a facet.
