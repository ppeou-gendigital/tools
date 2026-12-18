// Every mutation goes through one queue, so two UI actions cannot interleave
// their reads and writes: a revision is computed, the work runs, the revision is
// persisted, all inside a single store transaction.
//
// The work function receives (tx, revision) and returns one of:
//   { value }                                   changed, revision bumped
//   { value, changed: false }                   nothing to do, revision unchanged
//   { value, revisionOverride, updatedAtOverride }   undo, which restores a state

export function createWriter(ctx) {
  const listeners = new Set()
  let queue = Promise.resolve()

  function notify(event) {
    for (const listener of listeners) {
      try {
        listener(event)
      } catch {
        // a broken listener must never fail the write that triggered it
      }
    }
  }

  function enqueue(work) {
    const run = queue.then(work)
    queue = run.then(
      () => {},
      () => {},
    )
    return run
  }

  function mutate(work, kind = 'write') {
    return enqueue(async () => {
      const outcome = await ctx.store.transaction(async (tx) => {
        const revision = (await tx.getMeta('revision')) ?? 0
        const result = await work(tx, revision)
        const changed = result?.changed !== false
        if (!changed) return { value: result?.value, revision, changed: false }
        const nextRevision = result.revisionOverride ?? revision + 1
        const nextUpdatedAt = result.updatedAtOverride ?? ctx.now()
        await tx.setMeta('revision', nextRevision)
        await tx.setMeta('updated_at', nextUpdatedAt)
        return { value: result?.value, revision: nextRevision, changed: true, at: nextUpdatedAt }
      })
      if (outcome.changed) notify({ kind, revision: outcome.revision, at: outcome.at })
      return outcome.value
    })
  }

  // Reads that must see one consistent state (document export, plan preview,
  // test capture). They do not bump the revision.
  function inspect(work) {
    return enqueue(() => ctx.store.transaction(work))
  }

  function onChange(listener) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }

  return { mutate, inspect, onChange }
}
