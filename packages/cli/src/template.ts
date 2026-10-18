// `--template <name>` — build a manuscript with another template without
// editing it: the manuscript's own `reference wit/<x>` line is swapped for
// the named one, or one is added when it has none. Line numbers are kept,
// so errors still point at the right place. An unknown name is reported by
// the resolver, which lists the templates the document can reach.

const TEMPLATE_LINE = /^([ \t]*reference[ \t]+)wit\/[A-Za-z][\w-]*([ \t]*)$/gm;

export function templateName(value: string | undefined): string | null {
  return value !== undefined && /^[A-Za-z][\w-]*$/.test(value) ? value : null;
}

export const TEMPLATE_USAGE = '--template takes a template name, as in --template thesis';

export function withTemplate(source: string, name: string | undefined): string {
  if (name === undefined) return source;
  if (TEMPLATE_LINE.test(source)) {
    TEMPLATE_LINE.lastIndex = 0;
    return source.replace(TEMPLATE_LINE, `$1wit/${name}$2`);
  }
  return `${source.replace(/\n*$/, '')}\n\nreference wit/${name}\n`;
}
