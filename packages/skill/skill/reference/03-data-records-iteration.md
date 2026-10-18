# Data, conditionals, iteration, tables — full reference

Data lives in `#name: … !!` definitions. Conditionals and loops read it at
build time. Define a fact once; render every view of it from the data.

## Records `{ key: value }`

A key may contain spaces; the first `:` ends it. A value runs until the next
`key:`, so it may hold commas. Multi-line records need no commas. Records nest.

```wit
#keeper: {
  name: Aldous Vane
  years at post: 31
  lamp lit: true
  history: { incidents: 2, abstract: Short, plain, and honest. }
} !!

@keeper.name served @keeper.years_at_post years; @keeper.history.incidents incidents.
```

A value block whose lines are all `key: value` is a record too (lowercase
keys):

```wit
#weil:
  author: Weil, S.
  year: 1952
!!

@weil.author (@weil.year)
```

## Collections `[ … ]`

Items separated by commas or newlines. `[ red green blue ]` is one item.

```wit
#themes: [ attention, perception, moral failure ] !!
#findings: [
  { claim: Attention precedes perception, strength: strong }
  { claim: Looking is never neutral, strength: moderate }
] !!

@themes.1, and @findings.0.claim.
```

## Scalars

`-?[0-9]+(\.[0-9]+)?` is a number and renders as written (`0.050` stays
`0.050`); exact `true` / `false` / `null` are boolean and null; anything else
is text; a quoted value (`"Came, H."`) is always text.

## Data access

`@name.field.0` — dot paths; numeric segments index from 0. Keys match loosely:
`years at post`, `years_at_post`, `yearsAtPost` are one key. A space ends a
path, so write `@keeper.years_at_post`. An undefined name is
`E_UNRESOLVED_REFERENCE`; a missing field on a defined record renders a
`wit-unresolved` marker. `index`, `count` and `last` are reserved field names
(`E_RESERVED_FIELD`).

## Conditionals

`(if @x)` tests truthiness — defined, non-empty, not `false`, `null` or `0`.
`(if @x is v)` compares. `(else)` is optional; `(end)` is required.

```wit
#book: { status: draft, audience: external } !!

(if @book.status is draft)
(aside Draft — do not distribute. aside)
(else)
Final.
(end)

(if @book.status is final)
(if @book.audience is external)Final, external.(else)Final, internal.(end)
(end)
```

Written inside a line, a statement stays inline. Put a space or punctuation
before a glued statement after a word: `Done.(end)`, not `Done(end)`.

## Iteration

`(each @list as item) … (end)`. Each item has `@item.index` (from 0),
`@item.count` and `@item.last`.

```wit
#authors: [ Smith, Brown, Jones ] !!
#chapters: [
  { number: I, title: The Lamp }
  { number: II, title: The Voice }
] !!

#entry(number, title)
(li ::number:: — ::title:: li)
entry#

By (each @authors as a)@a(if @a.last)(else), (end)(end).

@ol
(each @chapters as ch)
@entry(@ch.number, @ch.title)
(end)
ol@

(each @chapters as ch)
(if @ch.number is II)
(aside Chapter two — featured. aside)
(end)
(end)
```

Iterating a non-list is `E_NOT_ITERABLE`. A definition cannot sit inside a
loop or conditional.

## Tables

From rows — a list of lists, the first being the header:

```wit
@table(caption: Practicum hours, rows: [
  [Client hours, COUN603, Total]
  [One to one, 62.75, 104]
])
```

From records — `schema` picks and labels columns:

```wit
#staff: [
  { name: Aldous Vane, role: head keeper }
  { name: Mara Finch, role: inspector }
] !!

@table(schema: { name: Name, role: Role }, rows: @staff)
```

Rich cells — `row` and `col` children, rows from data with `each`:

```wit
#modules: [
  { name: Parser, status: stable, page: /docs/parser/ }
  { name: Sandbox, status: draft, page: /docs/sandbox/ }
] !!

@table(caption: Stable modules)
(row (col Module col) (col Status col) row)
(each @modules as m)
(if @m.status is stable)
(row (col (a(href: @m.page) @m.name a) col) (col (em @m.status em) col) row)
(end)
(end)
table@
```

`header: false` makes every row data.

## See also

- [`05-scripts-lh-bridge.md`](./05-scripts-lh-bridge.md) — `lh.data` exposes every data definition to JavaScript.
- [`09-self-organising-documents.md`](./09-self-organising-documents.md) — TOCs and lists rendered from data.
- [`../examples/all-permutations.wit`](../examples/all-permutations.wit) — every data, logic and table shape.
