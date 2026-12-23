import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const outDir = resolve(here, '../public/icons')

const CIRCLE = [234, 88, 12]
const GLYPH = [255, 255, 255]

// Every size an extension host asks for:
//   Chrome   16, 32, 48, 128
//   Firefox  16, 32, 48, 64, 128
//   Safari   16, 19 (toolbar @1x), 32, 38 (toolbar @2x), 48/96 (preferences),
//            64 (websites pane, tab), 128, 256, 512
// Rendering each one natively keeps Safari's 19/38 and Firefox's 64 crisp
// instead of letting the browser stretch a neighbouring size.
const SIZES = [16, 19, 32, 38, 48, 64, 96, 128, 256, 512]

// Mark geometry, as a fraction of the canvas. The rounded square is the mark
// the popup already wears in its head (a Mantine ThemeIcon), and it is the
// shape Safari paints behind a toolbar item, so the icon reads as that chip
// instead of a dot sitting on one. The corner is 28% of the side, the ratio
// ThemeIcon's `md` radius gives at the popup's 28px.
const MARK_SIDE = 0.92
const MARK_CORNER = 0.28
const GLYPH_SPAN = 0.6
const GLYPH_STROKE = 0.09

// Prompt glyph in the Tabler `terminal-2` 24-unit grid: a chevron and a
// baseline underscore, widened a little so the chevron keeps its counter when
// the whole icon is 16 pixels wide.
const PROMPT_PATHS = [
  [[8, 8.8], [11.4, 12], [8, 15.2]],
  [[13.2, 15.2], [17, 15.2]],
]

function crc32(buf) {
  let crc = 0xffffffff
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i]
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1))
    }
  }
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length, 0)
  const name = Buffer.from(type, 'ascii')
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])), 0)
  return Buffer.concat([length, name, data, crc])
}

function distanceToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax
  const dy = by - ay
  const lengthSq = dx * dx + dy * dy
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSq))
  const cx = ax + t * dx
  const cy = ay + t * dy
  return Math.hypot(px - cx, py - cy)
}

const glyphBox = PROMPT_PATHS.flat().reduce(
  (box, [x, y]) => ({
    minX: Math.min(box.minX, x),
    minY: Math.min(box.minY, y),
    maxX: Math.max(box.maxX, x),
    maxY: Math.max(box.maxY, y),
  }),
  { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity },
)
const glyphCenterX = (glyphBox.minX + glyphBox.maxX) / 2
const glyphCenterY = (glyphBox.minY + glyphBox.maxY) / 2

// Geometry in canvas units (0..1), so one layout serves every pixel size.
const glyphScale =
  GLYPH_SPAN / Math.max(glyphBox.maxX - glyphBox.minX, glyphBox.maxY - glyphBox.minY)
const glyphSegments = PROMPT_PATHS.flatMap((path) =>
  path.slice(1).map(([bx, by], index) => {
    const [ax, ay] = path[index]
    return [
      0.5 + (ax - glyphCenterX) * glyphScale,
      0.5 + (ay - glyphCenterY) * glyphScale,
      0.5 + (bx - glyphCenterX) * glyphScale,
      0.5 + (by - glyphCenterY) * glyphScale,
    ]
  }),
)

function insideMark(x, y) {
  const half = MARK_SIDE / 2
  const radius = MARK_SIDE * MARK_CORNER
  const dx = Math.abs(x - 0.5) - (half - radius)
  const dy = Math.abs(y - 0.5) - (half - radius)
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) <= radius
}

function sample(x, y) {
  if (!insideMark(x, y)) return [0, 0, 0, 0]

  const onGlyph = glyphSegments.some(
    ([ax, ay, bx, by]) => distanceToSegment(x, y, ax, ay, bx, by) <= GLYPH_STROKE / 2,
  )

  return onGlyph ? [...GLYPH, 255] : [...CIRCLE, 255]
}

function render(size) {
  const supersample = 4
  const raw = Buffer.alloc((size * 4 + 1) * size)

  for (let y = 0; y < size; y += 1) {
    const rowStart = y * (size * 4 + 1)
    raw[rowStart] = 0
    for (let x = 0; x < size; x += 1) {
      let r = 0
      let g = 0
      let b = 0
      let a = 0
      for (let sy = 0; sy < supersample; sy += 1) {
        for (let sx = 0; sx < supersample; sx += 1) {
          const px = (x + (sx + 0.5) / supersample) / size
          const py = (y + (sy + 0.5) / supersample) / size
          const [sr, sg, sb, sa] = sample(px, py)
          const alpha = sa / 255
          r += sr * alpha
          g += sg * alpha
          b += sb * alpha
          a += sa
        }
      }
      const count = supersample * supersample
      const alphaOut = a / count
      const offset = rowStart + 1 + x * 4
      raw[offset] = alphaOut ? Math.round(r / (a / 255)) : 0
      raw[offset + 1] = alphaOut ? Math.round(g / (a / 255)) : 0
      raw[offset + 2] = alphaOut ? Math.round(b / (a / 255)) : 0
      raw[offset + 3] = Math.round(alphaOut)
    }
  }

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

mkdirSync(outDir, { recursive: true })
for (const size of SIZES) {
  const file = resolve(outDir, `icon-${size}.png`)
  writeFileSync(file, render(size))
  console.log(`wrote ${file}`)
}
