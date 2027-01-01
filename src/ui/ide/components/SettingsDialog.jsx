import { useState } from 'react'
import { Modal } from './Dialog.jsx'
import { pingLocalOps } from '../../../platform/local-ops.js'
import { hasLocation, resolveTheme } from '../../../lib/theme.js'
import { sunTimes } from '../../../lib/sun.js'

export function SettingsDialog({ prefs, onSave, onClose }) {
  const [draft, setDraft] = useState(prefs)
  const [tab, setTab] = useState('editor')
  const [localOpsStatus, setLocalOpsStatus] = useState('')
  const [locationStatus, setLocationStatus] = useState('')

  const set = (patch) => setDraft((current) => ({ ...current, ...patch }))
  const setPrettier = (patch) => setDraft((current) => ({ ...current, prettier: { ...current.prettier, ...patch } }))
  const setSearch = (patch) => setDraft((current) => ({ ...current, search: { ...current.search, ...patch } }))

  const setLocation = (patch) => {
    const current = draft.sunriseLocation ?? {}
    set({ sunriseLocation: { ...current, ...patch } })
  }

  const locate = () => {
    if (!navigator.geolocation) {
      setLocationStatus('Geolocation is not available here; enter coordinates instead.')
      return
    }
    setLocationStatus('Locating…')
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocation({
          lat: Number(position.coords.latitude.toFixed(4)),
          lon: Number(position.coords.longitude.toFixed(4)),
        })
        setLocationStatus('')
      },
      () => setLocationStatus('Location permission was denied; enter coordinates instead.'),
      { timeout: 8000, maximumAge: 600000 },
    )
  }

  const sunriseNote = (() => {
    if (draft.theme !== 'sunrise') return ''
    const location = draft.sunriseLocation
    if (!hasLocation(location)) {
      return 'Set coordinates, or use your location. Until then the system theme applies.'
    }
    const times = sunTimes({ date: new Date(), lat: location.lat, lon: location.lon })
    if (times.polar === 'day') return 'The sun stays up all day at this latitude.'
    if (times.polar === 'night') return 'The sun stays down all day at this latitude.'
    const format = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' })
    const resolved = resolveTheme({ pref: 'sunrise', systemDark: false, location })
    return resolved === 'light'
      ? `Light now; sunset at ${format.format(times.sunset)}.`
      : `Dark now; sunrise at ${format.format(times.sunrise)}.`
  })()

  return (
    <Modal
      title="Settings"
      onClose={onClose}
      width={720}
      className="settings-modal"
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn primary"
            onClick={() => {
              onSave(draft)
              onClose()
            }}
          >
            Save settings
          </button>
        </>
      }
    >
      <div className="settings-layout">
        <nav className="settings-nav">
          {[
            ['editor', 'Editor'],
            ['appearance', 'Appearance'],
            ['files', 'Files & search'],
            ['formatter', 'Formatting'],
            ['connections', 'Connections'],
          ].map(([id, label]) => (
            <button key={id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </nav>

        <div className="settings-body">
          {tab === 'editor' ? (
            <div className="settings-group">
              <label className="settings-row">
                <span>Tab size</span>
                <input
                  type="number"
                  min="1"
                  max="12"
                  value={draft.tabSize}
                  onChange={(event) => set({ tabSize: Number(event.target.value) })}
                />
              </label>
              <label className="settings-row">
                <span>Insert spaces</span>
                <input
                  type="checkbox"
                  checked={draft.insertSpaces}
                  onChange={(event) => set({ insertSpaces: event.target.checked })}
                />
              </label>
              <label className="settings-row">
                <span>Word wrap</span>
                <input
                  type="checkbox"
                  checked={draft.wordWrap}
                  onChange={(event) => set({ wordWrap: event.target.checked })}
                />
              </label>
              <label className="settings-row">
                <span>Autosave to disk</span>
                <select
                  name="autosave"
                  value={draft.autosave}
                  onChange={(event) => set({ autosave: event.target.value })}
                >
                  <option value="off">Off</option>
                  <option value="idle">After idle</option>
                  <option value="blur">On focus loss</option>
                </select>
              </label>
              {draft.autosave === 'idle' ? (
                <label className="settings-row">
                  <span>Autosave delay (ms)</span>
                  <input
                    type="number"
                    name="autosave-delay"
                    min="500"
                    max="10000"
                    step="250"
                    value={draft.autosaveDelay}
                    onChange={(event) => set({ autosaveDelay: Number(event.target.value) })}
                  />
                </label>
              ) : null}
              <label className="settings-row">
                <span>Restore session on start</span>
                <input
                  type="checkbox"
                  checked={draft.restoreSession}
                  onChange={(event) => set({ restoreSession: event.target.checked })}
                />
              </label>
              <label className="settings-row">
                <span>Keep buffers after restart</span>
                <input
                  type="checkbox"
                  checked={draft.autosaveBuffer}
                  onChange={(event) => set({ autosaveBuffer: event.target.checked })}
                />
              </label>
              <label className="settings-row">
                <span>Large file warning (MB)</span>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={Math.round(draft.largeFileLimit / (1024 * 1024))}
                  onChange={(event) => set({ largeFileLimit: Number(event.target.value) * 1024 * 1024 })}
                />
              </label>
              <label className="settings-row">
                <span>Format/minify limit (MB)</span>
                <input
                  type="number"
                  min="1"
                  max="20"
                  value={Math.round(draft.formatLimit / (1024 * 1024))}
                  onChange={(event) => set({ formatLimit: Number(event.target.value) * 1024 * 1024 })}
                />
              </label>
              <p className="form-hint">
                Autosave writes only files opened with write access. Untitled and URL buffers are
                restored from IndexedDB instead.
              </p>
            </div>
          ) : null}

          {tab === 'appearance' ? (
            <div className="settings-group">
              <label className="settings-row">
                <span>Theme</span>
                <select value={draft.theme} onChange={(event) => set({ theme: event.target.value })}>
                  <option value="system">System</option>
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                  <option value="sunrise">Sunrise / sunset</option>
                </select>
              </label>
              {draft.theme === 'sunrise' ? (
                <div className="settings-subgroup">
                  <div className="settings-row">
                    <span>Location</span>
                    <div className="settings-inline">
                      <input
                        type="number"
                        step="0.0001"
                        min="-90"
                        max="90"
                        placeholder="Latitude"
                        aria-label="Latitude"
                        value={draft.sunriseLocation?.lat ?? ''}
                        onChange={(event) =>
                          setLocation({
                            lat: event.target.value === '' ? undefined : Number(event.target.value),
                          })
                        }
                      />
                      <input
                        type="number"
                        step="0.0001"
                        min="-180"
                        max="180"
                        placeholder="Longitude"
                        aria-label="Longitude"
                        value={draft.sunriseLocation?.lon ?? ''}
                        onChange={(event) =>
                          setLocation({
                            lon: event.target.value === '' ? undefined : Number(event.target.value),
                          })
                        }
                      />
                      <button className="btn ghost" type="button" onClick={locate}>
                        Use my location
                      </button>
                      <button
                        className="btn ghost"
                        type="button"
                        onClick={() => set({ sunriseLocation: null })}
                        title="Forget the stored location"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                  <p className="form-hint">{locationStatus || sunriseNote}</p>
                </div>
              ) : null}
              <label className="settings-row">
                <span>Editor font size</span>
                <input
                  type="number"
                  min="10"
                  max="28"
                  value={draft.fontSize}
                  onChange={(event) => set({ fontSize: Number(event.target.value) })}
                />
              </label>
              <label className="settings-row">
                <span>Editor font family</span>
                <input
                  value={draft.fontFamily}
                  placeholder="System monospace"
                  onChange={(event) => set({ fontFamily: event.target.value })}
                />
              </label>
              <label className="settings-row">
                <span>Line height</span>
                <input
                  type="number"
                  min="1"
                  max="2.4"
                  step="0.05"
                  value={draft.lineHeight}
                  onChange={(event) => set({ lineHeight: Number(event.target.value) })}
                />
              </label>
              <label className="settings-row">
                <span>Markdown preview by default</span>
                <input
                  type="checkbox"
                  checked={draft.previewOpen}
                  onChange={(event) => set({ previewOpen: event.target.checked })}
                />
              </label>
            </div>
          ) : null}

          {tab === 'files' ? (
            <div className="settings-group">
              <label className="settings-row">
                <span>Show dotfiles</span>
                <input
                  type="checkbox"
                  checked={draft.showHidden}
                  onChange={(event) => set({ showHidden: event.target.checked })}
                />
              </label>
              <label className="settings-row column">
                <span>Ignore patterns</span>
                <textarea
                  rows={7}
                  value={(draft.ignores ?? []).join('\n')}
                  onChange={(event) => set({ ignores: event.target.value.split(/\r?\n/).filter(Boolean) })}
                />
              </label>
              <label className="settings-row">
                <span>Search skips files larger than (MB)</span>
                <input
                  type="number"
                  min="1"
                  max="20"
                  value={Math.round(draft.search.maxFileSize / (1024 * 1024))}
                  onChange={(event) => setSearch({ maxFileSize: Number(event.target.value) * 1024 * 1024 })}
                />
              </label>
              <label className="settings-row">
                <span>Search result cap</span>
                <input
                  type="number"
                  min="100"
                  max="10000"
                  step="100"
                  value={draft.search.maxResults}
                  onChange={(event) => setSearch({ maxResults: Number(event.target.value) })}
                />
              </label>
            </div>
          ) : null}

          {tab === 'connections' ? (
            <div className="settings-group">
              <label className="settings-row column">
                <span>Local Ops server</span>
                <input
                  type="text"
                  name="local-ops-url"
                  value={draft.localOpsUrl}
                  placeholder="http://127.0.0.1:23001"
                  onChange={(event) => set({ localOpsUrl: event.target.value })}
                />
              </label>
              <label className="settings-row column">
                <span>Token</span>
                <input
                  type="password"
                  name="local-ops-token"
                  value={draft.localOpsToken}
                  placeholder="Optional pairing token"
                  autoComplete="off"
                  onChange={(event) => set({ localOpsToken: event.target.value })}
                />
              </label>
              <div className="settings-row">
                <span>Check the companion server</span>
                <button
                  type="button"
                  className="btn small"
                  onClick={async () => {
                    try {
                      const result = await pingLocalOps(draft.localOpsUrl)
                      setLocalOpsStatus(`Connected to ${result.app} ${result.version}`)
                    } catch (error) {
                      setLocalOpsStatus(error.message)
                    }
                  }}
                >
                  Test connection
                </button>
              </div>
              {localOpsStatus ? <p className="form-hint">{localOpsStatus}</p> : null}
              <p className="form-hint">
                Local Ops is only used for sources explicitly set to "Local Ops proxy". The
                extension asks for access to the server origin when you first use it. The proxy can
                reach internal hosts that Chrome itself cannot resolve.
              </p>
            </div>
          ) : null}

          {tab === 'formatter' ? (
            <div className="settings-group">
              <label className="settings-row">
                <span>Print width</span>
                <input
                  type="number"
                  min="40"
                  max="200"
                  value={draft.prettier.printWidth}
                  onChange={(event) => setPrettier({ printWidth: Number(event.target.value) })}
                />
              </label>
              <label className="settings-row">
                <span>Use tabs</span>
                <input
                  type="checkbox"
                  checked={draft.prettier.useTabs}
                  onChange={(event) => setPrettier({ useTabs: event.target.checked })}
                />
              </label>
              <label className="settings-row">
                <span>Semicolons</span>
                <input
                  type="checkbox"
                  checked={draft.prettier.semi}
                  onChange={(event) => setPrettier({ semi: event.target.checked })}
                />
              </label>
              <label className="settings-row">
                <span>Single quotes</span>
                <input
                  type="checkbox"
                  checked={draft.prettier.singleQuote}
                  onChange={(event) => setPrettier({ singleQuote: event.target.checked })}
                />
              </label>
              <label className="settings-row">
                <span>Trailing commas</span>
                <select
                  value={draft.prettier.trailingComma}
                  onChange={(event) => setPrettier({ trailingComma: event.target.value })}
                >
                  <option value="all">All</option>
                  <option value="es5">ES5</option>
                  <option value="none">None</option>
                </select>
              </label>
              <p className="form-hint">
                Prettier reads .prettierrc (JSON/YAML) and .editorconfig from the workspace when one is open.
                JavaScript configs are listed but not executed.
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </Modal>
  )
}
