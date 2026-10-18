---
name: wit
version: 0.3.0
license: MIT
description: Authoring guide for the Wit markup language (.wit files). Activate when editing a .wit file, generating Wit source, answering questions about the Wit language, or building tools (renderers, parsers, integrations) on top of @witlang/parser, @witlang/runtime, @witlang/render-html, @witlang/render-markdown, or @witlang/cli.
---

# Authoring Wit (0.3)

A router: the cheat sheet covers most tasks; the manifest below points at the
deep-dive files. The normative spec is `docs/spec.md` in the Wit repo.

## Design principles

1. **Prose unless marked.** Plain text is never structure by accident. Write
   sentences; mark only what needs marking.
2. **Content goes in bodies; parameters are metadata.** Never carry a node's
   content in a parameter.
3. **Parameters only in glued parens**: `@img(src: a.png, alt: A lamp)`. One
   key separator (`:`), one escape (`\`).
4. **Prefer the parenthesis form for readability**: `(h1 Title h1)`,
   `(em really em)`, `(a(href: /x/) the page a)`. Use `@name … name@` for
   multi-line containers and for a node glued to a word (`H@sub 2 sub@O`).
5. **Name content once** as `#name: … !!` and reference it with a bare `@name`.
6. **Lift repeated structure into data** and render it with `(each …)`.

## Cheat sheet

Every block builds as written.

**Prose and inline nodes**

```wit
(h1 The Keeper h1)

This is _italic_ and *bold*. A (em one-line em) use, a
(a(href: https://x.org) link a), and H@sub 2 sub@O.
~ a line comment
Escape \@name, \#tag and \*stars\*. Emails like jane@uni.edu stay prose.

@img(src: lamp.png, alt: The second-order Fresnel lens)
```

**Named content and bare references**

```wit
#weil: Weil, _Gravity and Grace_ (1952), p. 117 !!
#epigraph:
The sea does not forgive forgetting.
— coastal proverb
!!

@epigraph

Attention, as @weil argued, is a moral act.
```

**Templates with a header and a body slot**

```wit
#lit(place, year): ::place:: (lit ::year::) !!

#card(title)
@section
(h3 ::title:: h3)
::body::
section@
card#

Ships steered by @lit(Dunmore Head, 1871).

@card(title: Delta)
The beam swept the harbour.
card@

@card(title: Echo):
A long body, closed by two bangs on their own line.
!!
```

**Blocks spanning paragraphs**

```wit
(section
The beam swept the harbour.

The keeper slept.
section)
```

**Data, conditionals, loops**

```wit
#keeper: { name: Aldous Vane, years at post: 31, lamp lit: true } !!
#themes: [ attention, perception, failure ] !!

@keeper.name kept the light @keeper.years_at_post years.

(if @keeper.lamp_lit)Lit.(else)Dark.(end)
(if @keeper.name is Aldous Vane)Known keeper.(end)

@ol
(each @themes as t)
(li @t (@t.index of @t.count) li)
(end)
ol@
```

**Entry lists and tables**

```wit
#sites: [
  { name: Dunmore Head, status: operational }
  { name: Carrick Point, status: maintenance }
] !!

@table(schema: { name: Site, status: Status }, rows: @sites)

@ol
(each @stations as s)
(li @s li)
(end)
ol@

+#stations: Dunmore Head (1871) !!
+#stations: Carrick Point (1902) !!
```

**Papers: citations, footnotes, numbering, contents**

```wit
reference wit/paper

#sources: [
  { id: weil, author: Weil, Simone, year: 1952, title: Gravity and Grace, publisher: Routledge },
  { id: berger, author: Berger, John; Blomberg, Sven, year: 1972, title: Ways of Seeing, publisher: Penguin },
] !!

(title On Attention title)

@contents

(h2(id: intro) Introduction h2)

Attention is generous @cite(weil, p. 117).(fn Her notebooks, 1940–42. fn)
As @cite(berger, narrative: true) show, looking is learned @cite(weil; berger).

@figure(src: lamp.png, caption: The lamp room, id: lamp)

(h2 Looking h2)

See @ref(intro) and @ref(lamp).

@bibliography
```

`wit/paper` numbers sections and figures and cites in APA; `wit/apa`,
`wit/mla`, `wit/thesis` (chapters) likewise. Sources may come from
`reference ./refs.bib` or per-file `+#sources: { … } !!`. Unknown ids are
`E_UNKNOWN_SOURCE` / `E_UNKNOWN_LABEL`. Don't hand-roll `#cite`, numbers or
a contents list.

## The shape of a Wit file

Fragment (`./shared/sources.wit` must exist):

```wit fragment
~ References first: other files' definitions and entries, or a template.
reference ./shared/sources.wit
reference wit/paper

~ Definitions next. A ~ comments only at the start of a line.
#title_text: On Attention !!

(title @title_text title)

Prose flows freely.
```

## Forms at a glance

| Form | Shape | Use for |
|---|---|---|
| Bare reference | `@name` | insert a definition; a use with no body |
| Parenthesis form | `(name … name)` | **preferred** one-line use |
| Block parenthesis form | `(name` / … / `name)` on own lines | a block spanning paragraphs |
| Body form | `@name … name@` | multi-line containers; glued to a word |
| Parameters | `@name(k: v, …)` | metadata; may span lines |
| Positional | `@name(v1, v2)` | needs a header `#name(a, b)` |
| Value-block use | `@name(…):` … `!!` | a long body |
| Block definition | `#name … name#` | templates with `::param::`, `::body::` |
| Value definition | `#name: … !!` | named content or data |
| Entry | `+#name: … !!` | one item of a list built across files |

A definition without `::body::` takes no body: its uses need no close.

## Templates

A bundled template supplies a manuscript's pieces (`title`, `author`, `date`,
`abstract`, `chapter`, `note`, `references`, letter pieces, …) and its print
look.

```wit
reference wit/paper

(title Attention as a Moral Practice title)
(author T. Greig author)

(abstract
This paper argues that attention is a moral act.
abstract)

(h2 Introduction h2)
```

Bundled: `wit/document`, `paper`, `apa`, `mla`, `thesis`, `report`,
`letter`, `article`, `book`, `manuscript`. Swap without editing: `wit build essay.wit --template
thesis -o essay.pdf`; `--paper letter` overrides the page size. Define a piece
yourself to override it. Details in
[`reference/10-document-assembly.md`](./reference/10-document-assembly.md).

## Removed in 0.3 — don't write these

`wit migrate <file|dir> -w` rewrites them. Run it only on 0.2 files: on 0.3
prose it reads `word:value` as an old form.

| 0.2 form | 0.3 form |
|---|---|
| `@x \|k v\|`, `\|flag!\|` | `@x(k: v)`, `@x(flag: true)` |
| `#x \|\|a, b\|\|` | `#x(a, b)` |
| `@x { k: v }` call, `@x(k v)` | `@x(k: v)` |
| `@x k:v body x@` | `@x(k: v) body x@` |
| form-fill use (`@x` + `k: v` lines) | `@x(k: v)` + body |
| `...` body slot | `::body::` |
| `{ k - v }` | `{ k: v }` |
| `(if @x equals v)` | `(if @x is v)` |

## What to read when — manifest

**Authoring basics**

| If you're … | Read |
|---|---|
| Choosing how to write a use, passing parameters | [`reference/01-invocation-forms.md`](./reference/01-invocation-forms.md) |
| Defining a node: value vs block, headers, `::body::`, `literal`, `+#` | [`reference/02-defs-and-captures.md`](./reference/02-defs-and-captures.md) |
| Records, collections, conditionals, iteration, tables | [`reference/03-data-records-iteration.md`](./reference/03-data-records-iteration.md) |

**Content patterns**

| If you're … | Read |
|---|---|
| Citing: `#sources`, `.bib`, `@cite`, `@bibliography` | [`reference/04-citations.md`](./reference/04-citations.md) |
| Sections, inline lists, see-also sidebars from data | [`reference/09-self-organising-documents.md`](./reference/09-self-organising-documents.md) |
| Many files, a thesis, templates (`reference wit/paper`) | [`reference/10-document-assembly.md`](./reference/10-document-assembly.md) |
| One source, several views (draft / final / public / internal) | [`reference/12-faceted-content.md`](./reference/12-faceted-content.md) |
| Numbering, `@ref`, `@contents`, a glossary | [`reference/13-glossary-and-cross-references.md`](./reference/13-glossary-and-cross-references.md) |
| APA / MLA / Chicago, footnotes `(fn … fn)` | [`reference/14-citation-styles-and-footnotes.md`](./reference/14-citation-styles-and-footnotes.md) |
| A specific genre (README, ADR, paper, letter, blog post, notes, recipe, CV …) | [`reference/15-common-document-genres.md`](./reference/15-common-document-genres.md) |
| Reviewing a draft | [`reference/17-patterns-and-anti-patterns.md`](./reference/17-patterns-and-anti-patterns.md) |

**Scripts**

| If you're … | Read |
|---|---|
| Reaching for `<% %>` — the `lh` bridge | [`reference/05-scripts-lh-bridge.md`](./reference/05-scripts-lh-bridge.md) |
| Ready-made script recipes (word counts, sorting, grouping) | [`reference/11-derived-content-recipes.md`](./reference/11-derived-content-recipes.md) |

**Renderer integration**

| If you're … | Read |
|---|---|
| Building a custom renderer on `@witlang/runtime` | [`reference/06-custom-renderers.md`](./reference/06-custom-renderers.md) |
| Callouts, math, diagrams, marginalia, `@node(type: …)` | [`reference/08-custom-nodes.md`](./reference/08-custom-nodes.md) |

**Debugging**

| If you're … | Read |
|---|---|
| A parse error, an unclosed node, output you didn't expect | [`reference/07-gotchas.md`](./reference/07-gotchas.md) |

## Examples

| File | Purpose |
|---|---|
| [`examples/quickstart.wit`](./examples/quickstart.wit) | Smallest correct document |
| [`examples/preferred.wit`](./examples/preferred.wit) | A realistic mini-document in the preferred shapes |
| [`examples/blog-post.wit`](./examples/blog-post.wit) | Essay with citations, callouts, pull quotes |
| [`examples/readme.wit`](./examples/readme.wit) | Software README — metadata, install steps, code blocks |
| [`examples/decision-record.wit`](./examples/decision-record.wit) | Architecture decision record with an options table |
| [`examples/multi-file-thesis/`](./examples/multi-file-thesis/) | `wit/thesis` + `chapters/`: sources, `@cite`, footnotes, `@contents`, `@bibliography` |
| [`examples/all-permutations.wit`](./examples/all-permutations.wit) | Every 0.3 form — read to verify an exact shape |

## CLI

```sh
wit check doc.wit                 # full dry run; exit 1 on errors
wit build doc.wit -o doc.html     # also .md, .pdf; --fragment for a bare <article>
wit fmt doc.wit -w                # re-indent without changing meaning
wit tokens -e '(em x em)'         # how a snippet lexes
wit migrate old/ -w               # rewrite 0.2 sources
```

From a workspace clone: `node packages/cli/dist/bin.js <subcommand> …`.

## When in doubt

1. Named content: `#name: … !!` + `@name`.
2. One-line use: the parenthesis form.
3. Repeated shape: a definition with a header; repeated list: data + `(each)`.
4. Declarative `(if)` / `(each)` before `<% %>`.
5. A paper: a template, `#sources` + `@cite`, `(fn … fn)`, `@ref`,
   `@contents`, `@bibliography` — nothing numbered by hand.
6. Run `wit check` before reporting work done.
