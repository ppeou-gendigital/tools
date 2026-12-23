import test from 'node:test'
import assert from 'node:assert/strict'
import { panThumb } from './panThumb.js'

const board = { scrollWidth: 2214, clientWidth: 768, track: 764 }

test('the thumb starts at the left edge and ends on the right edge', () => {
  const max = board.scrollWidth - board.clientWidth

  assert.deepEqual(panThumb({ ...board, scrollLeft: 0 }), {
    width: (768 / 2214) * 764,
    left: 0,
  })

  const end = panThumb({ ...board, scrollLeft: max })
  assert.ok(Math.abs(end.left + end.width - board.track) < 1e-6)
})

test('the thumb moves in step with the content', () => {
  const max = board.scrollWidth - board.clientWidth
  const half = panThumb({ ...board, scrollLeft: max / 2 })
  const end = panThumb({ ...board, scrollLeft: max })

  assert.ok(Math.abs(half.left / end.left - 0.5) < 1e-6)
})

test('the thumb keeps a usable width on a very long board', () => {
  const thumb = panThumb({ scrollLeft: 9000, scrollWidth: 40000, clientWidth: 800, track: 760 })
  assert.equal(thumb.width, 28)
  assert.ok(thumb.left + thumb.width <= 760)
})

test('a scroll position past the end is clamped to the track', () => {
  const end = panThumb({ ...board, scrollLeft: board.scrollWidth })
  assert.ok(Math.abs(end.left + end.width - board.track) < 1e-6)
})

test('a board that fits has no thumb', () => {
  assert.equal(panThumb({ scrollLeft: 0, scrollWidth: 800, clientWidth: 800, track: 764 }), null)
  assert.equal(panThumb({ scrollLeft: 0, scrollWidth: 900, clientWidth: 800, track: 0 }), null)
})
