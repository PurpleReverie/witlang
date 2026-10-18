# Custom nodes — formatting beyond core HTML/Markdown

Three ways to add vocabulary, in order of preference:

1. **A definition** — pure composition from core nodes; no renderer
   change. See [`02-defs-and-captures.md`](./02-defs-and-captures.md).
2. **A core raw node** — `@@math`, `@@mathblock`, `@@diagram` already
   cover maths and Mermaid.
3. **The opaque node** `@node(type: x, …)` — survives expansion for a
   renderer to dispatch on. Wrap it in a definition.

## Maths and diagrams — already core

```wit
Euler: @@math e^(i pi) + 1 = 0 math@@.

@@mathblock
int_0^oo e^(-x^2) dx = sqrt(pi)/2
mathblock@@

@@diagram
graph LR
  A[Source] --> B(Parse) --> C(Render)
diagram@@
```

`@@math` is AsciiMath → inline MathML; `@@mathblock` is block MathML;
`@@diagram` emits `<pre class="wit-diagram mermaid">` (a fenced
`mermaid` block in Markdown). Bodies are verbatim.

## The opaque node

`@node(type: x, …)` keeps every parameter and its body in the expanded
AST. The HTML renderer emits:

- for a `type` that is a core name, that element
  (`@node(type: img, src: a.png)` → `<img>`) — so don't name a custom
  type `code`, `figure`, `aside` …;
- otherwise a `<div>` with every parameter as `data-*`:
  `@node(type: chart, layout: wide) … node@` →
  `<div data-type="chart" data-layout="wide">…</div>`.

Markdown emits the body only. Unknown types therefore degrade to their
content in any renderer.

## Wrap it in a definition

Authors write a project name; the renderer still sees `type`.

```wit
#info
@node(type: callout, tone: info)
::body::
node@
info#

#warn
@node(type: callout, tone: warn)
::body::
node@
warn#

(info Do not service the lamp during fog. info)

@warn
The bell rope frays under sustained tension.

Replace it every spring.
warn@
```

Parameters forward through the header:

```wit
#plate(literal src, id)
@node(type: plate, src: ::src::, id: ::id::)
::body::
node@
plate#

@plate(src: plates/dunmore.jpg, id: fig_dunmore)
Dunmore Head lighthouse, from the cove at dawn.
plate@
```

`literal` keeps a path or URL exactly as written. A wrapper with no
`::body::` takes no body, so its uses need no close:

```wit
#pagebreak
@node(type: page_break)
pagebreak#

End of part one.

@pagebreak

Part two.
```

## Catalog

Shapes for common extensions. Each would normally sit behind a wrapper
like those above; the `type` and parameter names are a contract
between your wrappers and your renderer.

```wit
@node(type: callout, tone: tip)
Use the inner cleat for the relief line.
node@

@node(type: pull_quote, attribution: Weil)
Attention is the rarest form of generosity.
node@

@node(type: margin)
The lens is named for Augustin-Jean Fresnel, 1788–1827.
node@

@node(type: collapsible, title: Details)
Hidden behind a disclosure triangle.
node@

@node(type: tabs)
@node(type: tab, label: Source) The source. node@
@node(type: tab, label: Output) The output. node@
node@

@node(type: chart, kind: bar, rows: [ { quarter: Q1, revenue: 42 }, { quarter: Q2, revenue: 51 } ])

@node(type: listing, lang: typescript)
export const answer = 42;
node@
```

| Type | Renderer sketch |
|---|---|
| `callout` | `<aside class="callout callout--{tone}">` |
| `pull_quote` | `<blockquote class="pull">` + `<cite>{attribution}</cite>` |
| `margin` | `<aside class="margin-note">`; a footnote in print |
| `collapsible` | `<details><summary>{title}</summary>` |
| `tabs` / `tab` | a tablist with ARIA roles; headings in Markdown |
| `chart` | read `rows` from `param.typedValue` (a parsed collection), hand to Chart.js / Vega-Lite |
| `listing` | syntax-highlight the body with Shiki / Prism |
| `page_break` | `<div style="break-after: page">`; ignored on screen |

A value that looks like data — `[ … ]`, `{ … }`, a number, a boolean —
arrives with a parsed `typedValue` next to its raw `value`; see
[`06-custom-renderers.md`](./06-custom-renderers.md#param).

Opaque nodes render as a `<div>` in HTML, so keep them on their own
lines. Inside a sentence, prefer a definition built from inline core
nodes:

```wit
#term(literal target)
@a(href: #::target::, class: term) ::body:: a@
term#

The (term(target: fresnel) Fresnel lens term) focuses light.
```

## Project shape — `shared/types.wit`

Collect the wrappers in one file; every chapter references it. The file
is the catalog of what your renderer supports.

```wit fragment
~ chapters/one.wit — the wrappers live in ../shared/types.wit
reference ../shared/types.wit

(info The lens is a second-order Fresnel. info)

@plate(src: plates/fresnel.jpg, id: fig_fresnel)
Concentric prisms collimate the light.
plate@
```

See [`10-document-assembly.md`](./10-document-assembly.md).

## Renderer side

```ts
import { RESERVED_OPAQUE } from '@witlang/runtime';
import type { NodeUse } from '@witlang/parser';

const param = (n: NodeUse, k: string) => n.params.find(p => p.name === k)?.value;

function renderNodeUse(use: NodeUse): string {
  if (use.name !== RESERVED_OPAQUE) return renderCore(use);
  switch (param(use, 'type')) {
    case 'callout': return renderCallout(use);
    case 'chart':   return renderChart(use);
    default:        return renderBody(use);   // unknown type: keep the content
  }
}
```

Never throw on an unknown `type`; emit the body so the same source
works in every renderer. Full walker in
[`06-custom-renderers.md`](./06-custom-renderers.md).

## See also

- [`02-defs-and-captures.md`](./02-defs-and-captures.md) — headers, `::body::`, `literal`.
- [`06-custom-renderers.md`](./06-custom-renderers.md) — building the renderer.
- [`10-document-assembly.md`](./10-document-assembly.md) — `shared/types.wit` across files.
- [`05-scripts-lh-bridge.md`](./05-scripts-lh-bridge.md) — scripts can find opaque nodes by `type`.
