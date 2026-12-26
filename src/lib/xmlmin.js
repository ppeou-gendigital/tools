// Conservative XML/SVG minification. CDATA blocks are preserved verbatim;
// comments are removed only when `keepComments` is false, and whitespace is
// collapsed between tags, never inside text content.

const CDATA = /<!\[CDATA\[[\s\S]*?\]\]>/g

export function minifyXml(input, { keepComments = false } = {}) {
  const source = String(input)
  const kept = []
  let xml = source.replace(CDATA, (match) => {
    kept.push(match)
    return `\u0000${kept.length - 1}\u0000`
  })

  if (!keepComments) xml = xml.replace(/<!--[\s\S]*?-->/g, '')
  xml = xml.replace(/>[ \t]*\r?\n[ \t]*</g, '><')
  xml = xml.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '')
  xml = xml.replace(/\u0000(\d+)\u0000/g, (_, index) => kept[Number(index)])
  return xml
}
