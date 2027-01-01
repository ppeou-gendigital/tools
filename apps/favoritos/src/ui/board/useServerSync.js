// Keeps this browser's database and the local-ops copy in step.
//
// The server holds the one document both profiles look at. One cycle is: read
// the server copy, merge it into the local database (the merge engine unions
// whatever each side changed), then write the result back when it says more
// than the server already had. A local edit schedules the same cycle, and a
// short poll runs it while the board is visible, so the other browser catches
// up on its own.
//
// A field both sides changed is settled by the server copy: the server is the
// shared one, so it wins, and the panel-visible notice says how many.

import { useCallback, useEffect, useRef, useState } from 'react'
import { conflictKey } from '../../api/merge.js'
import { sameValue } from '../../api/core/stable.js'
import { createLocalOps, connectionLabel, discoverLocalOps } from '../../platform/local-ops.js'
import { SyncFileError, documentCounts, unwrapDocument, wrapDocument } from '../../platform/sync-file.js'

const PUSH_DELAY_MS = 900
const POLL_MS = 4000

// What both copies mean by "the same content": the records, not the bookkeeping
// stamps that ride along with them.
const contentOf = (document) => ({
  types: document?.types ?? {},
  tags: document?.tags ?? {},
  bookmarks: document?.bookmarks ?? {},
})

const sameContent = (a, b) => sameValue(contentOf(a), contentOf(b))

export function useServerSync({ api, revision, token = '', onAdopted }) {
  const [connection, setConnection] = useState(null)
  const [phase, setPhase] = useState('opening')
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
  const [remote, setRemote] = useState(null)

  const client = useRef(null)
  if (!client.current) client.current = createLocalOps()

  const stamp = useRef(null)
  const synced = useRef(null)
  const running = useRef(false)
  const again = useRef(false)
  const adopted = useRef(onAdopted)
  adopted.current = onAdopted

  const fail = useCallback((cause) => {
    if (cause instanceof SyncFileError) {
      setPhase('error')
      setError(cause.message)
      return
    }
    if (cause?.code === 'offline') {
      setPhase('offline')
      setError(`${connectionLabel(connection)} is not answering; this browser keeps its own copy.`)
      return
    }
    if (cause?.code === 'auth') {
      setPhase('error')
      setError(
        'The server refused this browser. Paste the local-ops token under Settings → Server token, then press Sync now.',
      )
      return
    }
    setPhase('error')
    setError(String(cause?.message ?? cause))
  }, [connection])

  const syncOnce = useCallback(
    async (conn) => {
      const stored = await client.current.read(conn)
      const local = await api.document.toDocument()
      const localRevision = await api.document.revision()

      // Nothing moved on either side since the last cycle: no plan, no write.
      if (stored?.stamp && stored.stamp === stamp.current && synced.current === localRevision) {
        setPhase('idle')
        return
      }

      if (!stored) {
        // Nothing on the server yet: this browser seeds it.
        const saved = await client.current.write(conn, wrapDocument(local), { ifMatch: null })
        stamp.current = saved.stamp
        synced.current = localRevision
        setRemote({
          revision: local.revision ?? localRevision,
          uploadedAt: new Date().toISOString(),
          counts: documentCounts(local),
        })
        setNotice('Seeded the server with this browser’s copy.')
        setError(null)
        setPhase('idle')
        return
      }

      setNotice(null)
      const parsed = unwrapDocument(stored.text)
      const plan = await api.merge.plan(parsed.document)

      let merged = plan.document
      let current = localRevision

      if (plan.conflicts.length > 0 || !sameContent(plan.document, local)) {
        const resolutions = Object.fromEntries(
          plan.conflicts.map((conflict) => [conflictKey(conflict), 'remote']),
        )
        await api.merge.apply(plan, resolutions)
        await api.document.markSynced()
        merged = await api.document.toDocument()
        current = await api.document.revision()
        adopted.current?.()
        if (plan.conflicts.length > 0) {
          setNotice(
            `${plan.conflicts.length} field${plan.conflicts.length === 1 ? '' : 's'} changed in both copies; the server’s was kept.`,
          )
        }
      }

      if (!sameContent(merged, parsed.document)) {
        const saved = await client.current.write(conn, wrapDocument(merged), {
          ifMatch: stored.stamp,
        })
        stamp.current = saved.stamp
        synced.current = current
        setRemote({
          revision: merged.revision ?? parsed.revision,
          uploadedAt: new Date().toISOString(),
          counts: documentCounts(merged),
        })
      } else {
        stamp.current = stored.stamp
        synced.current = current
        setRemote({
          revision: parsed.revision,
          uploadedAt: parsed.uploadedAt,
          updatedAt: stored.updatedAt,
          counts: documentCounts(parsed.document),
        })
      }

      setError(null)
      setPhase('idle')
    },
    [api],
  )

  const sync = useCallback(
    async (conn) => {
      if (running.current) {
        again.current = true
        return
      }
      running.current = true
      try {
        do {
          again.current = false
          await syncOnce(conn)
        } while (again.current)
      } catch (cause) {
        if (cause?.code === 'conflict') {
          // The server moved between the read and the write: read it again.
          again.current = true
          try {
            do {
              again.current = false
              await syncOnce(conn)
            } while (again.current)
          } catch (next) {
            fail(next)
          }
        } else {
          fail(cause)
        }
      } finally {
        running.current = false
      }
    },
    [fail, syncOnce],
  )

  // Find the service once, and keep looking while it is not there: the server
  // is often started after the browser. A token edit starts the search over.
  useEffect(() => {
    setConnection(null)
  }, [token])

  useEffect(() => {
    if (connection) return undefined
    let alive = true
    let timer = null

    const attempt = async () => {
      if (!alive) return
      const found = await discoverLocalOps().catch(() => null)
      if (!alive) return
      if (found) {
        // The extension is trusted by origin; a web page needs the token from
        // the pairing page, and it is stored with the other UI preferences.
        setConnection(token ? { ...found, token } : found)
        return
      }
      setPhase('offline')
      setError('No local-ops server on 127.0.0.1:23001; this browser keeps its own copy.')
      timer = setTimeout(() => void attempt(), POLL_MS)
    }

    void attempt()
    return () => {
      alive = false
      if (timer) clearTimeout(timer)
    }
  }, [connection, token])

  // The cycle on open and while the board is visible.
  useEffect(() => {
    if (!connection) return undefined
    let alive = true

    const tick = () => {
      if (!alive || running.current) return
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      void sync(connection)
    }

    void tick()
    const id = setInterval(tick, POLL_MS)
    return () => {
      alive = false
      clearInterval(id)
    }
  }, [connection, sync])

  // A local change is written about a second after the edit, like any save.
  useEffect(() => {
    if (!connection || revision == null) return undefined
    if (synced.current === revision) return undefined
    const timer = setTimeout(() => {
      setPhase('saving')
      void sync(connection)
    }, PUSH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [connection, revision, sync])

  return {
    configured: Boolean(connection),
    host: connectionLabel(connection) || '127.0.0.1:23001',
    phase,
    error,
    notice,
    remote,
    syncNow: () => (connection ? sync(connection) : Promise.resolve()),
  }
}
