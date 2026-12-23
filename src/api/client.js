// The API tier's only entry point. It wires a store and a clock into the
// services and returns them as one object; nothing above this file touches the
// store directly.
//
//   const api = createApi({ store: createMemoryStore(), clock: () => new Date() })
//   await api.bookmarks.save({ url, title, tag_keys: ['it:llm'] })

import { createWriter } from './write.js'
import { createTypes } from './types.js'
import { createTags } from './tags.js'
import { createBookmarks } from './bookmarks.js'
import { createMigration } from './migration.js'
import { createRetire } from './retire.js'
import { createSearch } from './search.js'
import { createDocument } from './document.js'
import { createMerge } from './merge.js'
import { nowIso } from './core/time.js'
import { defaultRandom, uuidv7 } from './core/ids.js'

export function createApi({ store, clock = () => new Date(), random = defaultRandom, newId = null } = {}) {
  if (!store) throw new Error('createApi needs a store')

  const ctx = {
    store,
    clock,
    now: () => nowIso(clock),
    newId: newId ?? (() => uuidv7(clock(), random)),
  }

  const writer = createWriter(ctx)

  return {
    types: createTypes(ctx, writer),
    tags: createTags(ctx, writer),
    bookmarks: createBookmarks(ctx, writer),
    migration: createMigration(ctx, writer),
    retire: createRetire(ctx, writer),
    search: createSearch(ctx, writer),
    document: createDocument(ctx, writer),
    merge: createMerge(ctx, writer),
    onChange: writer.onChange,
  }
}
