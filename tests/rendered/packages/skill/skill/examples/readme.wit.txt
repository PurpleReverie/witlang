=== html (exit 0) ===
<article class="wit-doc"><h1>WidgetKit</h1>
<p>A tiny library for building widgets.</p>
<div data-type="callout" data-tone="info"><p>Version 1.2.0 · Requires Node 20+ · <span class="wit-unresolved">@project.license-licensed</span>.</p>
</div>
<h2>Install</h2>
<p>Pick a package manager:</p>
<code>npm install widgetkit</code><code>pnpm add widgetkit</code><code>yarn add widgetkit</code><h2>Usage</h2>
<p>A minimal widget:</p>
<code>import { createWidget } from &#39;widgetkit&#39;;</p>
<p>const button = createWidget({
  kind: &#39;button&#39;,
  label: &#39;Click me&#39;,
  onClick: () =&gt; console.log(&#39;clicked&#39;),
});</p>
<p>document.body.append(button.element);</code><h2>Documentation</h2>
<p>Full docs live at <a href="https://example.org/widgetkit">https://example.org/widgetkit</a>.</p>
<h2>Status</h2>
<p>WidgetKit is in active development. Authored by Mara Finch (mfinch on GitHub). Contributions welcome.</p>
<h2>License</h2>
<p>MIT. See `LICENSE` for full text.</p>
</article>

=== md (exit 0) ===
# WidgetKit

A tiny library for building widgets.

Version 1.2.0 · Requires Node 20+ · @project.license-licensed.

## Install

Pick a package manager:

`npm install widgetkit`

`pnpm add widgetkit`

`yarn add widgetkit`

## Usage

A minimal widget:

```
import { createWidget } from 'widgetkit';
const button = createWidget({
  kind: 'button',
  label: 'Click me',
  onClick: () => console.log('clicked'),
});
document.body.append(button.element);
```

## Documentation

Full docs live at [https://example.org/widgetkit](https://example.org/widgetkit).

## Status

WidgetKit is in active development. Authored by Mara Finch (mfinch on GitHub). Contributions welcome.

## License

MIT. See \`LICENSE\` for full text.
