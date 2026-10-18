# Using nodes — full reference

A use starts with `@name` or `(name`. Parameters always go in parens glued to
the name. Content always goes in the body.

| Form | Shape | Use for |
|---|---|---|
| Bare reference | `@name` | inserting a definition; a use with no body |
| Parenthesis form | `(name … name)` | **preferred** for one-line uses |
| Block parenthesis form | `(name` … `name)` on their own lines | a block that spans paragraphs |
| Body form | `@name … name@` | multi-line containers; a node glued to a word |
| Value-block use | `@name(…):` … `!!` | a long body whose close would be far away |

## Bare reference

```wit
#weil: Weil (1952) !!

Attention, as @weil argued, is a moral act.
```

## Parenthesis form

`(name … name)` is `@name … name@`. It opens only when a known node name and a
space, line break or its params follow `(`, and `name)` closes it in the same
paragraph. Other parentheses stay prose.

```wit
(h1 The Keeper h1)

See (em really em) and (a(href: https://x.org) the site a).
(see figure 2) and (a) first item stay prose.
```

`(name` alone on a line closes at a `name)` alone on a later line, so the body
may span paragraphs:

```wit
(section
The beam swept the harbour.

The keeper slept.
section)
```

## Body form

A use that fills its own lines is a block; inside a sentence it is inline.

```wit
@aside
Fresnel lenses rarely fail. Keepers do.
aside@

She crossed the @em last em@ threshold.
```

A known node may attach to a word (not followed by `.`). Email addresses stay
prose.

```wit
Water is H@sub 2 sub@O, 12 km@sup 2 sup@, and jane@uni.edu replied.
Line one@br
line two.
```

## Parameters

`key: value` pairs, comma-separated, in parens glued to the name. With a space
before `(` it is prose: `@weil (1952)` is a reference then a year.

```wit
@img(src: lamp.png, alt: The second-order Fresnel lens)
```

- A value runs until the next `key:` that the node declares, so it may hold
  commas and colons. No quoting.
- Parentheses inside a value balance: `@a(href: https://en.wikipedia.org/wiki/Mercury_(planet))`.
- One pair per line is fine; commas are then optional. A blank line before the
  `)` is `E_UNCLOSED_PAREN`.
- A value may be a reference or data path; it passes the value itself. In a
  `literal` parameter (`href`, `src`, `alt`, …) only a value that is wholly
  one path is looked up; `@site.name, the sign` stays as typed.
- Parameters and a body combine. The body is never scanned for parameters.

```wit
#site: { logo: /img/logo.svg, name: Harbour Books } !!

@img(
  src: @site.logo
  alt: @site.name
)

See @a(href: https://x.org) the site a@ for more.
```

## Positional values

A definition header (`#visit(keeper, year)`) fixes the order. Pass by position,
by name, or both — positional first. A positional value cannot hold a comma;
pass it by name.

```wit
#visit(keeper, year, station)
::keeper:: (::year::, ::station::)
visit#

Logged by @visit(Finch, 1958, station: Dunmore), and @visit(keeper: Vane, A., year: 1952, station: Carrick).
```

## Closeless uses

A definition without `::body::` takes no body, so its uses need no close.
Closing one is `E_BODY_WITHOUT_SLOT`. Void core names (`br`, `hr`, `img`) never
take a body. A use with a body slot (or a core container) that opens a block
must close (`E_UNCLOSED_NODE`).

```wit
#sig
— M. Finch, Keeper
sig#

Yours,
@sig
@hr
```

A close pairs with the nearest open of the same name, so an earlier closeless
use is never captured: in `@a(href: a.org) here, and @a(href: b.org) site a@`
the first link is empty. Use `(a(href: a.org) here a)`.

## Value-block use

`@name(…):` opens; `!!` alone on its line closes. Elsewhere `!!` is prose.

```wit
#exhibit(title, room)
@section
(h3 ::title:: — Room ::room:: h3)
::body::
section@
exhibit#

@exhibit(title: Northern Light, room: 4):
Twelve canvases painted over one winter.

The last three were never shown.
!!
```

## Changing a setting partway through a body

Use closeless markers or child nodes, not parameters:

```wit
#cue(mood): @span(class: cue-::mood::) span@ !!

@section
@cue(mood: calm)
The harbour was still.
@cue(mood: tense)
Then the bell began to ring.
section@
```

## See also

- [`02-defs-and-captures.md`](./02-defs-and-captures.md) — headers, `::body::`, literal parameters.
- [`07-gotchas.md`](./07-gotchas.md) — values that run on, glued statements, pairing closes.
- [`../examples/all-permutations.wit`](../examples/all-permutations.wit) — every form, checked.
