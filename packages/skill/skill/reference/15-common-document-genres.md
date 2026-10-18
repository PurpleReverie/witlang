# Common document genres

Each genre below lists its load-bearing features and a sketch or worked
example. Manuscript genres (paper, thesis, report, letter, book, fiction)
start from a bundled template — see
[`10-document-assembly.md`](./10-document-assembly.md#templates).

## README

Project metadata as a record, install/usage/license sections, code blocks,
a callout.

```wit
#project: { name: WidgetKit, tagline: A tiny library for building widgets., version: 1.2.0, license: MIT } !!

#info
(aside(class: info) ::body:: aside)
info#

(h1 @project.name h1)

@project.tagline

(info Version @project.version · @project.license licence. info)

(h2 Install h2)

@@pre
npm install widgetkit
pre@@
```

Worked example: [`examples/readme.wit`](../examples/readme.wit).

## Blog post / essay

Prose first; `@cite` with `#sources`, or named definitions for informal
references ([`04-citations.md`](./04-citations.md)); a callout or pull quote.
Worked example: [`examples/blog-post.wit`](../examples/blog-post.wit).

## Decision record (ADR)

An `#adr` record for number/status/date, sections for context, options,
decision, consequences; the options as a schema table.
Worked example: [`examples/decision-record.wit`](../examples/decision-record.wit).

## Academic paper

A template, sources, `@cite`, footnotes, `@ref`, `@bibliography`.

```wit
reference wit/paper

(title Attention as a Moral Practice title)
(author T. Greig author)
(affiliation University of Somewhere affiliation)
(date October 2026 date)

#sources: [
  { id: weil, author: Weil, Simone, year: 1952, title: Gravity and Grace, publisher: Routledge },
  { id: murdoch, author: Murdoch, Iris, year: 1970, title: The Sovereignty of Good, publisher: Routledge },
] !!

(abstract
This paper argues that attention is a moral act.
abstract)

(keywords attention, ethics, perception keywords)

(h2(id: intro) Introduction h2)

Attention is "the rarest and purest form of generosity" @cite(weil, 117).(fn
Weil's notebooks were edited after her death. fn)

(h2 Looking h2)

The moral life goes on between choices @cite(murdoch, 37), as
@ref(intro) began to show.

@bibliography
```

`wit/paper` numbers sections (`1`, `1.1`) and figures, cites in APA.
`wit/apa` and `wit/mla` give those styles; `wit/thesis` and `wit/report`
number chapters — or build with `--template thesis`. A long paper adds
`@contents` after the abstract. Details:
[`04-citations.md`](./04-citations.md),
[`13-glossary-and-cross-references.md`](./13-glossary-and-cross-references.md),
[`14-citation-styles-and-footnotes.md`](./14-citation-styles-and-footnotes.md).

## Thesis

`reference wit/thesis`; `@contents` after the front matter; one
`(chapter …)` per chapter; sources in a `.bib` or per-chapter `+#sources`.
Layout in [`10-document-assembly.md`](./10-document-assembly.md#thesis-layout),
runnable in [`examples/multi-file-thesis/`](../examples/multi-file-thesis/).

## Letter

```wit
reference wit/letter

(title Dunmore Head Lighthouse title)
(from 1 Harbour Road, Dunmore from)
(date 14 March 2026 date)
(to The Secretary, Trinity House to)
(subject Re: replacement wicks subject)

Dear Secretary,

The winter stock of wicks ran out on the ninth.

(closing Yours faithfully, closing)
(signature Mara Finch signature)
```

## Meeting notes

Parallel collections (attendees, agenda, actions) rendered as lists and
schema tables.

```wit
#meeting: { date: 2026-03-14, location: the lighthouse } !!
#attendees: [ Mara, Aldous, Trinity rep ] !!
#agenda: [
  { item: Lamp inspection schedule, owner: Aldous, status: decided }
  { item: Logbook digitisation, owner: Mara, status: pending }
] !!
#actions: [
  { task: Order replacement wicks, owner: Aldous, due: 2026-03-21 }
] !!

(h1 Keepers' meeting — @meeting.date h1)

Attending: (each @attendees as a)@a(if @a.last).(else), (end)(end)

(h2 Agenda h2)
@table(schema: { item: Item, owner: Owner, status: Status }, rows: @agenda)

(h2 Actions h2)
@table(schema: { task: Task, owner: Owner, due: Due }, rows: @actions)
```

## Recipe / how-to

```wit
#recipe: { title: Lighthouse stew, serves: 4, time: 90 min } !!
#ingredients: [
  { item: butter, qty: 50g }
  { item: onion, qty: 1 }
  { item: potatoes, qty: 500g }
] !!
#steps: [
  Melt the butter and soften the onion.
  Add the cubed potatoes.
  Simmer in stock for 45 minutes.
] !!

(h1 @recipe.title h1)

Serves @recipe.serves · @recipe.time

(h2 Ingredients h2)
@table(schema: { item: Item, qty: Quantity }, rows: @ingredients)

(h2 Method h2)
@ol
(each @steps as step)
(li @step li)
(end)
ol@
```

A list item cannot hold a comma; quote it (`"Season, then serve."`).

## Changelog

Nested iteration: versions outside, change groups inside. Gate optional
groups with `(if …)`.

```wit
#versions: [
  { version: 1.2.0, date: 2026-03-14, added: [ Value-block uses, Templates ], fixed: [ Nested close pairing ] }
  { version: 1.1.0, date: 2026-02-28, added: [ Entry lists ] }
] !!

(h1 Changelog h1)

(each @versions as v)
(h2 @v.version — @v.date h2)
(if @v.added)
(h3 Added h3)
@ul
(each @v.added as item)
(li @item li)
(end)
ul@
(end)
(if @v.fixed)
(h3 Fixed h3)
@ul
(each @v.fixed as item)
(li @item li)
(end)
ul@
(end)
(end)
```

## CV / bio

```wit
#person: { name: Mara Finch, email: mara.finch@example.org, headline: Senior keeper } !!
#experience: [
  { role: Senior Keeper, employer: Trinity House, dates: 2018–present }
  { role: Inspector, employer: Trinity House, dates: 2014–2018 }
] !!

(h1 @person.name h1)

@person.headline · @person.email

(h2 Experience h2)
(each @experience as job)
(h3 @job.role — @job.employer h3)
@job.dates
(end)
```

## API reference entry

```wit
#endpoint: { method: GET, path: /api/lighthouses/:id, description: Retrieve one lighthouse. } !!
#params: [
  { name: id, in: path, type: string, required: true }
  { name: expand, in: query, type: string, required: false }
] !!

(h2 @endpoint.method @endpoint.path h2)

@endpoint.description

(h3 Parameters h3)
@table(schema: { name: Name, in: In, type: Type, required: Required }, rows: @params)

(h3 Example h3)
@@pre
curl https://api.example.com/lighthouses/dunmore?expand=keepers
pre@@
```

## Bug report

```wit
#bug: { id: 42, title: Lamp fails after fog, severity: high, reporter: Mara } !!
#repro: [
  Run the foghorn above 95% humidity.
  Wait 30 minutes.
  Watch the lamp dim.
] !!

(h1 Bug @bug.id — @bug.title h1)

(strong Severity: strong) @bug.severity · reported by @bug.reporter

(h2 Steps to reproduce h2)
@ol
(each @repro as step)
(li @step li)
(end)
ol@
```

## Lab notebook entry

Conditions as a record, measurements as a table, derived stats in a script
([`05-scripts-lh-bridge.md`](./05-scripts-lh-bridge.md)).

```wit
#entry: { date: 2026-03-14, observer: Mara, weather: clear } !!
#measurements: [
  { time: 04:00, height: 2.1 }
  { time: 04:30, height: 2.3 }
  { time: 05:00, height: 2.4 }
] !!

(h1 Tide log — @entry.date h1)

Observer: @entry.observer · Weather: @entry.weather

@table(schema: { time: Time, height: Height (m) }, rows: @measurements)

Peak: <% Math.max(...lh.data.measurements.map(m => Number(m.height))) %> m.
```

## Fiction

`reference wit/manuscript` (submission format) or `wit/book` (print);
chapters with `(chapter One chapter)`, scene breaks with `@scenebreak`.

## Anything else

A few data definitions at the top, named content as `#name: … !!`, prose with
`@name` references, a script only for derived values. Baseline:
[`examples/quickstart.wit`](../examples/quickstart.wit),
[`examples/preferred.wit`](../examples/preferred.wit).

## See also

- [`17-patterns-and-anti-patterns.md`](./17-patterns-and-anti-patterns.md) — what each genre shouldn't do.
- [`02-defs-and-captures.md`](./02-defs-and-captures.md), [`03-data-records-iteration.md`](./03-data-records-iteration.md) — the shapes every genre uses.
- [`08-custom-nodes.md`](./08-custom-nodes.md) — callouts, code, figures.
- [`10-document-assembly.md`](./10-document-assembly.md) — templates and multi-file layouts.
