// Wit 0.3 syntax highlighting for the website's <pre> blocks — one source
// for the docs (generate.mjs) and the landing page (finalize-landing.mjs).
//
// Input is HTML-escaped Wit (what renderHtml puts inside <pre>); output wraps
// recognised constructs in <span class="tok-…">. Statically, at build time.
//
// The parenthesis form `(name … name)` is coloured only when both ends are in
// the block, so prose parentheses — `(see figure 2)` — stay plain.

const RULES = [
  ['tok-com', /~~[\s\S]*?~~\//y],                                   // block comment
  ['tok-com', /(?<![^\s])~(?=\s|$)[^\n]*/y],                         // line comment
  ['', /\\[!-/:-@[-`{-~]/y],                                         // escape: literal
  ['tok-ctrl', /&lt;%[\s\S]*?%&gt;/y],                               // <% script %>
  ['tok-fence', /@@@?[A-Za-z][\w-]*|[A-Za-z][\w-]*@@@?(?!@)|!!/y],   // raw fences, !!
  ['tok-ctrl', /\((?:if|each)\s+(?:@|::)[^)\n]*\)|\((?:else|end)\)/y], // statements — `(if any)` is prose
  ['tok-interp', /\{\{[^}\n]*\}\}/y],                                // {{ path }}
  ['tok-kw', /::body::/y],                                           // body slot
  ['tok-interp', /::[A-Za-z_][\w-]*::/y],                            // ::capture::
  ['paren-open', /\(([A-Za-z][\w-]*)(?=[\s(])/y],                    // (name …
  ['paren-close', /(?<![\w-])([A-Za-z][\w-]*)\)/y],                  // … name)
  // @name / @a.b; glued to a word (`H@sub`) only when no `.` follows, so
  // an address (`jane@uni.edu`) stays plain — the lexer's own rule.
  ['tok-node', /(?<!\w)@[A-Za-z][\w-]*(?:\.[\p{L}\p{N}_-]+)*|(?<=\w)@[A-Za-z][\w-]*(?![.\w])/uy],
  ['tok-node', /(?<![\w-])[A-Za-z][\w-]*@(?![@\w])/y],               // name@
  ['tok-def', /\+?#[A-Za-z][\w-]*/y],                                // #name / +#name
  ['tok-def', /(?<=^[ \t]*)[A-Za-z][\w-]*#(?=[ \t]*$)/my],            // name# alone on its line; `C#` is prose
  ['tok-key', /(?<=[(,]\s*|^\s+)[A-Za-z_][\w-]*:(?=\s|$)/my],        // key: in params
  ['tok-kw', /(?<![\w-])(?:reference|literal)(?=\s)/y],              // keywords
  ['tok-kw', /(?<![\S])wit(?=\s)/y],                                 // the CLI
  ['tok-str', /\.\.?\/[^\s)]+/y],                                    // ./path
];

export function highlightWit(escaped) {
  const opens = namesMatching(escaped, /\(([A-Za-z][\w-]*)(?=[\s(])/g);
  const closes = namesMatching(escaped, /(?<![\w-])([A-Za-z][\w-]*)\)/g);
  let out = '';
  let i = 0;
  while (i < escaped.length) {
    const hit = matchAt(escaped, i, opens, closes);
    if (hit === null) { out += escaped[i]; i += 1; continue; }
    out += hit.cls === '' ? hit.text : `<span class="${hit.cls}">${hit.text}</span>`;
    i += hit.text.length;
  }
  return out;
}

function matchAt(text, i, opens, closes) {
  for (const [cls, re] of RULES) {
    re.lastIndex = i;
    const m = re.exec(text);
    if (m === null || m[0] === '') continue;
    if (cls === 'paren-open' && !closes.has(m[1])) continue;
    if (cls === 'paren-close' && !opens.has(m[1])) continue;
    return { cls: cls.startsWith('paren') ? 'tok-node' : cls, text: m[0] };
  }
  return null;
}

function namesMatching(text, re) {
  const names = new Set();
  for (const m of text.matchAll(re)) names.add(m[1]);
  return names;
}
