# Citations — the argument-map pattern

Cite **ideas, not page numbers**. Four layers: a schema, named sources,
named ideas, prose.

## Step 1 — the schema

A definition with a header names the rendering contract.

```wit
#cite(author, year, page): ::author:: (::year::, p. ::page::) !!
```

## Step 2 — sources

One definition per source, so its constants live in one place. A header
parameter it leaves open (`page`) becomes the source's own parameter.

```wit fragment
#weil(page): @cite(Weil, 1952, ::page::) !!
#berger(page): @cite(Berger, 1972, ::page::) !!
```

## Step 3 — the argument map

One definition per idea. The name is the idea.

```wit fragment
#weil_attention: @weil(117) !!
#weil_generosity: @weil(42) !!
#berger_looking: @berger(9) !!
```

## Step 4 — prose

```wit
#cite(author, year, page): ::author:: (::year::, p. ::page::) !!
#weil(page): @cite(Weil, 1952, ::page::) !!
#berger(page): @cite(Berger, 1972, ::page::) !!

#weil_attention: @weil(117) !!
#berger_looking: @berger(9) !!

Attention, as @weil_attention argued, is the rarest form of generosity.
Berger complicates this @berger_looking by insisting that we never look
at one thing alone.
```

Renders: `Attention, as Weil (1952, p. 117) argued, …`. Change a page in
the map and every mention follows; change the schema and every citation
restyles.

A citation with no locator is a plain definition:

```wit
#weil: Weil (1952) !!

The lamp burned, as @weil knew it would.
```

## Bibliography from data

```wit
#refs: [
  { author: Weil, S., title: Gravity and Grace, year: 1952 }
  { author: Berger, J., title: Ways of Seeing, year: 1972 }
] !!

#ref(author, title, year)
(li ::author:: (::year::). _::title::_. li)
ref#

(h2 References h2)

@ol
(each @refs as r)
@ref(@r.author, @r.title, @r.year)
(end)
ol@
```

A record value runs to the next `key:`, so `Weil, S.` keeps its comma.
Passed positionally, `@r.author` is one value — the comma inside it is
data, not a separator.

## Bibliography across files

Each chapter adds its own entries with `+#`; the master renders the list
once. Entries collect in the order files are met, each file once.

```wit
(h2 References h2)

@ol
(each @bibliography as entry)
(li @entry li)
(end)
ol@

+#bibliography: Weil, S. (1952). _Gravity and Grace_. Routledge. !!
+#bibliography: Berger, J. (1972). _Ways of Seeing_. Penguin. !!
```

## Pitfalls

- A positional value can't hold a comma: `@cite(Weil, S., 1952, 9)` is
  `E_TOO_MANY_ARGUMENTS`. Name the values: `@cite(author: Weil, S., year: 1952, page: 9)`.
- Two chapters declaring the same `+#` source add it twice — keep shared
  sources in a shared file.

## See also

- [`02-defs-and-captures.md`](./02-defs-and-captures.md) — definitions, headers, `::body::`.
- [`03-data-records-iteration.md`](./03-data-records-iteration.md) — records and loops behind the bibliography.
- [`10-document-assembly.md`](./10-document-assembly.md) — `+#` across a multi-file thesis.
- [`14-citation-styles-and-footnotes.md`](./14-citation-styles-and-footnotes.md) — styles, footnotes, ibid.
