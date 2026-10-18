# Citation styles, footnotes, and reference chains

Builds on [`04-citations.md`](./04-citations.md) (schema → sources →
ideas → prose). Read that first.

## Switching styles

Only the schema changes; sources, ideas and prose stay put.

| Style | Schema | Renders |
|---|---|---|
| Chicago author-date | `#cite(author, year, page): ::author:: ::year::, ::page:: !!` | `Weil 1952, 117` |
| MLA | `#cite(author, year, page): ::author:: ::page:: !!` | `Weil 117` |
| APA | `#cite(author, year, page): (::author::, ::year::, p. ::page::) !!` | `(Weil, 1952, p. 117)` |

A full-note style needs more fields — name them, since a title may hold
a comma:

```wit
#cite(author, title, publisher, year, page)
::author::, _::title::_ (::publisher::, ::year::), ::page::.
cite#

#weil(page): @cite(author: Weil, title: Gravity and Grace, publisher: Routledge, year: 1952, page: ::page::) !!

@weil(117)
```

Renders: `Weil, <em>Gravity and Grace</em> (Routledge, 1952), 117.`

### One file per style

```text
project/
  citations/chicago.wit   #cite for Chicago
  citations/apa.wit       #cite for APA
  sources.wit             #weil, #berger … (call @cite)
  thesis.wit              references one style + sources.wit
```

```wit fragment
reference ./citations/chicago.wit
reference ./sources.wit
```

Swap the first line to restyle the whole document. A `#cite` defined in
`thesis.wit` itself overrides the referenced one. For build-time
switching see [`12-faceted-content.md`](./12-faceted-content.md).

## Inline vs footnotes

Inline is the bare-ref pattern from 04: `as @weil_attention argued`.

For footnotes, mark the attach point with an opaque node; a renderer
collects them in order, numbers them and emits endnotes
([`08-custom-nodes.md`](./08-custom-nodes.md#catalog)).

```wit
#fn(target): @node(type: footnote_ref, target: ::target::) !!

#weil_attention: Weil, _Gravity and Grace_ (1952), 117. !!

Attention is a moral act.@fn(weil_attention)
```

The default HTML renderer emits `<div data-type="footnote_ref" …>`;
a custom renderer looks `target` up and numbers it. Pick one genre per
document.

## Ibid

A render-time pass over the expanded tree. Each citation surfaces its
`source` and `page` as params on an opaque node; the script rewrites
repeats.

```wit
#cite(source, page): @node(type: cite, source: ::source::, page: ::page::) ::source::, p. ::page:: node@ !!

First (@cite(Weil, 117)). Then (@cite(Weil, 117)). Then (@cite(Weil, 42)).
Then (@cite(Berger, 9)).

<%
let prev = null;
const param = (n, k) => n.params.find((p) => p.name === k)?.value;
for (const c of lh.query('nodeUse')) {
  if (c.name !== 'node' || param(c, 'type') !== 'cite') continue;
  if (prev && param(prev, 'source') === param(c, 'source')) {
    const page = param(c, 'page');
    const text = param(prev, 'page') === page ? 'ibid.' : `ibid., p. ${page}`;
    c.body = [{ kind: 'text', value: text }];
  }
  prev = c;
}
%>
```

Renders: `Weil, p. 117 … ibid. … ibid., p. 42 … Berger, p. 9`. Reach for
this only when ibid matters; otherwise keep plain argument-map entries.

## Multi-source claims

List the ideas; the prose carries the separators.

```wit
#weil_attention: Weil 1952, 117 !!
#berger_looking: Berger 1972, 9 !!

Looking is never neutral (@weil_attention; @berger_looking).
```

## See-also chains

Put the pointer in the idea's definition:

```wit
#berger_looking: Berger 1972, 9 !!
#weil_attention: Weil 1952, 117; see also @berger_looking !!

Attention is rare (@weil_attention).
```

## Bibliography backrefs

Each entry carries a key; a script replaces each `backrefs` node's body
(the key) with links to the sections that cite it, using the `lh` bridge
([`05-scripts-lh-bridge.md`](./05-scripts-lh-bridge.md)).

```wit
#sources: [
  { key: weil, author: Weil, S., title: Gravity and Grace, year: 1952 }
] !!

@ol
(each @sources as s)
(li @s.author, _@s.title_ (@s.year). @node(type: backrefs) @s.key node@ li)
(end)
ol@
```

## Locators belong to the idea

```wit
#weil: Weil 1952 !!
#berger: Berger 1972 !!

#weil_attention: @weil, p. 117 !!
#weil_chapter: @weil, ch. 3 !!
#weil_range: @weil, pp. 117–125 !!
#berger_section: @berger, §1.4 !!

As @weil_range shows, and @berger_section confirms.
```

One entry per idea, not `@weil` plus a page at each use — the map is
where pages change.

## A per-use parameter

When the quote really belongs in the citation, give the definition a
parameter for it. Use a value-block use for a long value:

```wit
#cite_quoted(author, year, page)
::author:: (::year::, p. ::page::): “::body::”
cite_quoted#

@cite_quoted(Weil, 1952, 117):
Attention, taken to its highest degree, is the same thing as prayer.
!!
```

## See also

- [`04-citations.md`](./04-citations.md) — the argument-map pattern.
- [`08-custom-nodes.md`](./08-custom-nodes.md#catalog) — opaque nodes and how renderers treat them.
- [`10-document-assembly.md`](./10-document-assembly.md) — multi-file layout where style files live.
- [`11-derived-content-recipes.md`](./11-derived-content-recipes.md) — ibid and backref scripts.
- [`12-faceted-content.md`](./12-faceted-content.md) — switching style as a facet.
