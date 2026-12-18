// Test wiring: a real memory store, a hand-driven clock, sequential ids. No
// mocks and no sleeps; the API under test is the same one part 2 will ship.

import { createApi } from '../client.js'
import { createMemoryStore } from '../../db/memory.js'
import { createTestClock } from './clock.js'
import { createTestIds } from './ids.js'

export function createTestApi({
  start = '2026-12-17T09:00:00.000Z',
  idStart = 1,
  seed = null,
  store = null,
} = {}) {
  const clock = createTestClock(start)
  const ids = createTestIds(clock, idStart)
  store = store ?? createMemoryStore(seed)
  const api = createApi({ store, clock, newId: () => ids.next() })
  return { api, store, clock, ids }
}
