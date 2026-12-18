// Sequential UUIDv7s, one clock tick or counter step apart. Ids are unique, sort
// by creation, and read as ...0001 in a diff.

import { counterUuidv7 } from '../core/ids.js'

export function createTestIds(clock, start = 1) {
  let counter = start
  const ids = {
    next() {
      const id = counterUuidv7(clock(), counter)
      counter += 1
      return id
    },
    get issued() {
      return counter - start
    },
  }
  return ids
}
