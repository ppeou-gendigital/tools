// Named JSON stores: one small CRUD surface on disk, added so a browser
// extension can keep a document current without a native picker or a token of
// its own. The token already guards the API; this module only decides what a
// name means and how a write lands.
//
// A name is a file name, so it is validated hard and never resolved: no
// separators, no dots, no uppercase. The stamp is a hash of the bytes, which
// makes conditional writes exact — mtimes are only used to answer "when".

import { createHash } from 'node:crypto'
import {
  copyFileSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { STORE_DIR } from './config.mjs'
import { HttpError } from './jobs.mjs'

export const STORE_NAME_PATTERN = /^[a-z0-9][a-z0-9-]{0,40}$/
// Bigger than a config: a bookmark document carries tombstones for months.
export const STORE_LIMIT = 8 * 1024 * 1024

export function isValidStoreName(name) {
  return typeof name === 'string' && STORE_NAME_PATTERN.test(name)
}

export function stampOf(text) {
  return createHash('sha256').update(text).digest('hex').slice(0, 32)
}

// The wire format of a conditional write. Quoted because an ETag is, and
// `If-Match` compares byte for byte.
export function etagOf(stamp) {
  return stamp ? `"${stamp}"` : null
}

// `If-Match` arrives as a quoted ETag (sometimes weak), while a stamp is bare
// hex. `*` means "only if it exists", which is the other way to say it.
export function parseIfMatch(value) {
  if (typeof value !== 'string') return null
  const text = value.trim()
  if (!text) return null
  if (text === '*') return '*'
  return text.replace(/^W\//i, '').replace(/^"(.*)"$/, '$1')
}

export function createStore({ dir = STORE_DIR } = {}) {
  function fileOf(name) {
    if (!isValidStoreName(name)) {
      throw new HttpError(
        400,
        `Store names are 1-41 lowercase letters, digits or dashes: ${JSON.stringify(name)}`,
      )
    }
    return join(dir, `${name}.json`)
  }

  function readVerified(name) {
    const file = fileOf(name)
    let text
    try {
      text = readFileSync(file, 'utf8')
    } catch (error) {
      if (error.code === 'ENOENT') return null
      throw new HttpError(500, `Could not read ${name}.json: ${error.message}`)
    }
    return {
      name,
      text,
      bytes: Buffer.byteLength(text),
      stamp: stampOf(text),
      updatedAt: new Date(statSync(file).mtimeMs).toISOString(),
    }
  }

  function conflict(current) {
    return new HttpError(409, 'The store changed since it was read', {
      stamp: current?.stamp ?? null,
      updatedAt: current?.updatedAt ?? null,
    })
  }

  return {
    list() {
      let names
      try {
        names = readdirSync(dir)
      } catch (error) {
        if (error.code === 'ENOENT') return []
        throw new HttpError(500, `Could not list stores: ${error.message}`)
      }
      return names
        .filter((file) => file.endsWith('.json'))
        .map((file) => file.slice(0, -'.json'.length))
        .filter(isValidStoreName)
        .sort()
        .map((name) => {
          const entry = readVerified(name)
          return entry ? { name, bytes: entry.bytes, updatedAt: entry.updatedAt, stamp: entry.stamp } : null
        })
        .filter(Boolean)
    },

    read(name) {
      return readVerified(name)
    },

    write(name, value, { ifMatch = null } = {}) {
      const file = fileOf(name)
      const current = readVerified(name)
      const wanted = parseIfMatch(ifMatch)
      if (wanted === '*' ? !current : wanted != null && current?.stamp !== wanted) {
        throw conflict(current)
      }

      const text = `${JSON.stringify(value, null, 2)}\n`
      if (Buffer.byteLength(text) > STORE_LIMIT) {
        throw new HttpError(413, `That document is larger than ${Math.round(STORE_LIMIT / 1024 / 1024)} MB`)
      }

      mkdirSync(dir, { recursive: true })
      if (current) {
        try {
          copyFileSync(file, `${file}.bak`)
        } catch {
          // a missing backup is not worth failing the save
        }
      }

      // Temp file in the same directory, then a rename: a reader never sees a
      // half-written document, and a crash leaves the previous one intact.
      const temp = `${file}.${process.pid}.tmp`
      try {
        writeFileSync(temp, text, { mode: 0o600 })
        renameSync(temp, file)
      } catch (error) {
        try {
          unlinkSync(temp)
        } catch {
          // the temp file may not exist
        }
        throw new HttpError(500, `Could not write ${name}.json: ${error.message}`)
      }

      return {
        name,
        bytes: Buffer.byteLength(text),
        stamp: stampOf(text),
        updatedAt: new Date().toISOString(),
      }
    },

    remove(name, { ifMatch = null } = {}) {
      const file = fileOf(name)
      const current = readVerified(name)
      if (!current) return false
      const wanted = parseIfMatch(ifMatch)
      if (wanted != null && wanted !== '*' && current.stamp !== wanted) throw conflict(current)

      try {
        copyFileSync(file, `${file}.bak`)
      } catch {
        // the delete still wins over a missing backup
      }
      unlinkSync(file)
      return true
    },
  }
}
