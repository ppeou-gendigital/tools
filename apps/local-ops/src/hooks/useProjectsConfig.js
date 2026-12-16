import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { cleanForm, errorIndex, isDirty } from '../lib/projectConfig.js'

function clone(value) {
  return value ? structuredClone(value) : value
}

// One draft for the whole Projects tile. The form is the effective config the
// server sent; edits stay local until Save, which sends the complete form and
// lets the server diff it into overrides.
export function useProjectsConfig(client) {
  const [view, setView] = useState(null)
  const [form, setForm] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)
  const [picking, setPicking] = useState(false)
  const [pickError, setPickError] = useState(null)
  const [checking, setChecking] = useState(false)
  const [validation, setValidation] = useState({ errors: {}, warnings: [] })
  const [conflict, setConflict] = useState(null)
  const [notice, setNotice] = useState(null)

  const clientRef = useRef(client)
  const generation = useRef(0)
  const validationRun = useRef(0)
  clientRef.current = client

  const apply = useCallback((next) => {
    setView(next)
    setForm(clone(next?.form))
    setConflict(null)
    setValidation({ errors: {}, warnings: [] })
  }, [])

  const load = useCallback(async () => {
    const target = clientRef.current
    if (!target) return
    const run = ++generation.current
    setLoading(true)
    setError(null)
    try {
      const next = await target.projectsConfig()
      if (run !== generation.current) return
      apply(next)
      setError(null)
      return next
    } catch (nextError) {
      if (run !== generation.current) return
      setError(nextError)
    } finally {
      if (run === generation.current) setLoading(false)
    }
  }, [apply])

  useEffect(() => {
    generation.current += 1
    if (!client) {
      setView(null)
      setForm(null)
      setLoading(false)
      return
    }
    load()
  }, [client, load])

  const dirty = useMemo(() => isDirty(form, view?.form), [form, view])
  const errors = validation.errors
  const hasErrors = Object.keys(errors).length > 0

  // Validate in the background, with the same rules Save will run. The 500 ms
  // delay keeps typing from flooding a local endpoint.
  useEffect(() => {
    const target = clientRef.current
    if (!target || !form || !view || !dirty) {
      validationRun.current += 1
      setValidation({ errors: {}, warnings: [] })
      setChecking(false)
      return undefined
    }

    setChecking(true)
    const run = ++validationRun.current
    const timer = window.setTimeout(async () => {
      try {
        const result = await target.validateProjectsConfig({ config: cleanForm(form) })
        if (run !== validationRun.current) return
        setValidation({
          errors: errorIndex(result.errors),
          warnings: result.warnings ?? [],
        })
      } catch (nextError) {
        if (run !== validationRun.current) return
        setValidation({ errors: {}, warnings: [], failed: nextError.message })
      } finally {
        if (run === validationRun.current) setChecking(false)
      }
    }, 500)

    return () => {
      window.clearTimeout(timer)
      setChecking(false)
    }
  }, [form, view, dirty])

  useEffect(() => {
    if (!dirty) return undefined
    function warn(event) {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const patch = useCallback((updater) => {
    setForm((current) => {
      if (!current) return current
      return typeof updater === 'function' ? updater(current) : { ...current, ...updater }
    })
    setNotice(null)
  }, [])

  const revert = useCallback(() => {
    setForm(clone(view?.form))
    setValidation({ errors: {}, warnings: [] })
    setNotice(null)
  }, [view])

  async function saveForm({ force = false } = {}) {
    const target = clientRef.current
    if (!target || !form || saving) return null
    setSaving(true)
    setNotice(null)
    try {
      const next = await target.saveProjectsConfig({
        config: cleanForm(form),
        ifHash: view?.hash ?? null,
        ...(force ? { force: true } : {}),
      })
      generation.current += 1
      apply(next)
      setNotice({ tone: 'success', message: 'Saved to projects.json' })
      return next
    } catch (nextError) {
      if (nextError.status === 409) {
        setConflict({
          source: 'form',
          message: nextError.message,
          hash: nextError.details?.hash ?? null,
          text: nextError.details?.text ?? '',
        })
      } else if (nextError.details?.errors) {
        setValidation({
          errors: errorIndex(nextError.details.errors),
          warnings: nextError.details.warnings ?? [],
        })
        setNotice({ tone: 'error', message: nextError.message })
      } else {
        setNotice({ tone: 'error', message: nextError.message })
      }
      return null
    } finally {
      setSaving(false)
    }
  }

  async function saveText(text, { force = false } = {}) {
    const target = clientRef.current
    if (!target || saving) return null
    setSaving(true)
    setNotice(null)
    try {
      const next = await target.saveProjectsConfig({
        text,
        ifHash: view?.hash ?? null,
        ...(force ? { force: true } : {}),
      })
      generation.current += 1
      apply(next)
      setNotice({ tone: 'success', message: 'Saved the JSON file' })
      return next
    } catch (nextError) {
      if (nextError.status === 409) {
        setConflict({
          source: 'text',
          message: nextError.message,
          hash: nextError.details?.hash ?? null,
          text: nextError.details?.text ?? '',
        })
      } else if (nextError.details?.errors) {
        setValidation({
          errors: errorIndex(nextError.details.errors),
          warnings: nextError.details.warnings ?? [],
        })
        setNotice({ tone: 'error', message: nextError.message })
      } else {
        setNotice({ tone: 'error', message: nextError.message })
      }
      return null
    } finally {
      setSaving(false)
    }
  }

  async function reset() {
    const target = clientRef.current
    if (!target || saving) return null
    setSaving(true)
    setNotice(null)
    try {
      const next = await target.resetProjectsConfig()
      generation.current += 1
      apply(next)
      setNotice({ tone: 'success', message: 'Removed projects.json; defaults are active' })
      return next
    } catch (nextError) {
      setNotice({ tone: 'error', message: nextError.message })
      return null
    } finally {
      setSaving(false)
    }
  }

  async function pickFolder(defaultPath) {
    const target = clientRef.current
    if (!target || picking) return null
    setPicking(true)
    setPickError(null)
    try {
      const result = await target.pickProjectFolder(
        defaultPath ? { defaultPath } : {},
      )
      return result?.path ?? null
    } catch (nextError) {
      // Closing the dialog is a normal answer, not a failure to report.
      if (nextError.status !== 409) setPickError(nextError.message)
      return null
    } finally {
      setPicking(false)
    }
  }

  const checkText = useCallback(async (text) => {
    const target = clientRef.current
    if (!target) return null
    try {
      const result = await target.validateProjectsConfig({ text })
      return {
        errors: result.errors ?? [],
        warnings: result.warnings ?? [],
      }
    } catch (nextError) {
      return {
        errors: [{ field: 'text', message: nextError.message }],
        warnings: [],
      }
    }
  }, [])

  return {
    client,
    view,
    form,
    loading,
    error,
    saving,
    dirty,
    checking,
    errors,
    hasErrors,
    warnings: validation.warnings,
    conflict,
    notice,
    pickError,
    picking,
    setNotice,
    patch,
    revert,
    reload: load,
    saveForm,
    saveText,
    reset,
    pickFolder,
    checkText,
  }
}
