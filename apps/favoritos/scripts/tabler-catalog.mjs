// Builds the icon picker's catalog from @tabler/icons: every outline SVG with
// its category and tags. The app imports this lazily, so the picker can search
// all ~5,600 names without putting them in the main bundle.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = 'node_modules/@tabler/icons'
const meta = JSON.parse(readFileSync(join(root, 'icons.json'), 'utf8'))
const outline = join(root, 'icons/outline')
const icons = {}

for (const [name, entry] of Object.entries(meta)) {
  let text
  try {
    text = readFileSync(join(outline, `${name}.svg`), 'utf8')
  } catch {
    continue
  }
  const svg = text
    .replace(/^[\s\S]*?<svg\b[^>]*>/, '')
    .replace(/<\/svg>\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!svg) continue
  icons[name] = {
    svg,
    category: entry.category ?? '',
    // Aliases are what make search useful beyond the name: "launch" finds the
    // rocket, "deploy" too.
    tags: Array.isArray(entry.tags) ? entry.tags : [],
  }
}

mkdirSync('src/generated', { recursive: true })
writeFileSync('src/generated/tabler-catalog.json', JSON.stringify(icons))
console.log(`tabler catalog: ${Object.keys(icons).length} outline icons`)
