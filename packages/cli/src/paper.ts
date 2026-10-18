// `--paper a4|a5|letter|legal` for HTML documents and PDFs. The size goes in
// an `@page` rule after the theme, so a document's own `@@style` `@page`
// rule still wins.

const SIZES: Record<string, string> = { a4: 'A4', a5: 'A5', letter: 'letter', legal: 'legal' };

export function paperSize(value: string | undefined): string | null {
  return value === undefined ? null : SIZES[value.toLowerCase()] ?? null;
}

export const PAPER_NAMES = Object.keys(SIZES).join(', ');

export function withPaper(html: string, size: string | undefined): string {
  if (size === undefined) return html;
  return html.replace('</head>', `<style>@page { size: ${size}; }</style>\n</head>`);
}
