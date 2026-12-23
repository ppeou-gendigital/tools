// One namespace for every browser.
//
// Chrome exposes `chrome.*` (promises in MV3 when the callback is omitted) and
// has no `browser.*`. Firefox, Safari and newer Chromium expose `browser.*`
// returning promises, while their `chrome.*` alias is callback-only. Picking
// `browser` when the runtime is there keeps every call site promise-shaped
// without per-call branching.
export const ext = globalThis.browser?.runtime?.id
  ? globalThis.browser
  : globalThis.chrome

export const extensionContext = Boolean(ext?.runtime?.id)

// The CDP bridge behind Emulate. Only Chromium ships it, so this doubles as the
// "exact emulation is possible here" check.
export function debuggerApi() {
  return globalThis.chrome?.debugger ?? null
}

export function emulationSupported() {
  return Boolean(debuggerApi())
}
