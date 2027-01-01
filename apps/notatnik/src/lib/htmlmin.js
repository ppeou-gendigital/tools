// Conservative HTML minification for the browser. It deliberately avoids
// rewriting attribute quotes or optional tags: only comments and the whitespace
// between tags are removed. Raw-text elements and conditional comments are
// carried through untouched.

const RAW = /<(pre|textarea|script|style)\b[\s\S]*?<\/\1\s*>/gi

export function minifyHtml(input) {
  const source = String(input)
  const kept = []
  let html = source.replace(RAW, (match) => {
    kept.push(match)
    return `\u0000${kept.length - 1}\u0000`
  })

  // Conditional comments are load-bearing for old IE-targeted builds; keep
  // them, drop the rest.
  html = html.replace(/<!--(?!\[if)[\s\S]*?-->/g, '')
  html = html.replace(/>[ \t]*\r?\n[ \t]*</g, '><')
  html = html.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '')
  html = html.replace(/\u0000(\d+)\u0000/g, (_, index) => kept[Number(index)])
  return html
}
