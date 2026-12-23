# Local Ops — Device Size Tester

Port of the device viewport tester built in `aem-browser-ext` into `local-ops`.
This document is both the design record and the implementation checklist; see
**Status** at the end for what shipped.

## Goal

From Local Ops, render any open page at a device viewport: pick a phone, tablet,
laptop, or desktop preset and get either an exact emulated viewport or a real
window resize. Same behavior as AEM Jump: editable JSON catalog, five groups,
search/pins/custom sizes, rotate/reset, optional mobile UA, sticky per-tab
state.

## What already exists (source of truth)

Repo: `/Users/piseth.peou/codes/i/tools/aem-browser-ext` (branch
`tool/aem-browser-ext`). Working tree contains the feature, uncommitted.

| Module | Lines | Role |
| --- | --- | --- |
| `src/lib/devices/schema.js` | 266 | normalizes `devices.json`, presets, search, custom sizes |
| `src/lib/devices/plan.js` | 263 | window chrome estimate, mode resolution, orientation, user agents |
| `src/lib/devices/client.js` | 90 | `sendMessage` with cold-worker retry, catalog fetch |
| `src/background/index.js` | 446 | debugger attach/detach, CDP emulation, window resize/restore, session state, cleanup |
| `src/components/DevicePanel.jsx` | 554 | tester UI (modes, search, groups, rotate/reset, custom sizes) |
| `src/components/DeviceGroupCard.jsx` | 94 | collapsible group |
| `src/components/DeviceRow.jsx` | 77 | one device row with pin |
| `src/hooks/useDeviceCatalog.js` | 28 | load/reload catalog |
| `public/devices.json` | 157 | 101 presets in 5 groups |
| tests | 4 files | 60 node:test cases |

Behavior highlights already proven in AEM Jump:

- **Auto / Emulate / Window** modes. Auto emulates phones and resizes the real
  window for larger presets that fit.
- Exact mode uses `chrome.debugger` + `Emulation.setDeviceMetricsOverride`
  (width, height, DPR, mobile, screen orientation, touch, optional UA override).
- Window mode uses `chrome.windows.update` with browser-chrome offsets, clamps to
  the display, and restores the original bounds on Reset.
- Sticky state per tab in `chrome.storage.session`; cleanup on tab/window close
  and `chrome.debugger.onDetach`.
- Reset clears metrics, touch, UA; reloads the tab if Chrome keeps the old
  layout width (observed on 151).
- Friendly errors for DevTools-open, `chrome://`/Web Store, missing permission;
  retry when the MV3 worker is cold.

## Fit with Local Ops

- Popup is fixed at **800×600** (`html.popup-root` in `src/styles.css`), same
  head/body/footer skeleton as the dashboard.
- Dashboard is a separate options page with hash views `#board`, `#projects`,
  `#monitor`, `#jobs`, `#settings`; every view is gated on server connection.
- Service worker `src/sw.js` only handles the badge alarm today; manifest uses
  `"type": "module"`, so importing a device manager module works.
- Vite copies `public/` to `dist/`; crx plugin builds the worker.
- Same React 19 / Mantine 9.8 / `useChromeStorage` hook as AEM Jump, so the UI
  and hooks port nearly unchanged.
- Manifest has `storage`, `alarms` and localhost host permissions only; no
  `debugger`, no `tabs`.
- The local Node server is process-only. Device testing needs **no server
  work**: it is a browser-side feature.

## Recommended approach

**Phase 1 — popup view (primary).** Add a `Devices` view inside the existing
800×600 popup, reusing the AEM Jump panel. Target is the popup's active tab,
which is exactly the page the user is on (an action popup is not a tab, so
`chrome.tabs.query({active:true,currentWindow:true})` is reliable). This needs
no `tabs` permission and works while the local server is down.

**Phase 2 — dashboard view (optional).** Add `#devices` to the dashboard with a
target-tab picker. Because the dashboard is itself a tab, it cannot use "active
tab"; it needs:

- a handoff from the popup (`ops.deviceTarget = {tabId, windowId}` plus
  `openDashboard('devices')`), and
- `chrome.tabs.query({})` to pick another tab, which requires the **`tabs`**
  permission for titles/URLs.

Dashboard must render the Devices view outside the connection gate; device
testing should not demand the server.

**Not recommended for v1:** driving a server-launched Chrome through
`--remote-debugging-port`. It would avoid the `debugger` permission, but only
works for that dedicated browser/profile, needs new server endpoints, and cannot
test the user's normal logged-in tabs. Keep it as a later "device lab" idea.

## Decisions baked into this plan

| Decision | Choice | Why / override |
| --- | --- | --- |
| Placement | Popup view first; dashboard view second | Active-tab targeting is trivial from the popup; 800×600 fits the panel |
| Emulation | `chrome.debugger` (CDP), ported from AEM Jump | Works on any tab, proven; adds `debugger` permission + infobar |
| Target selection | Popup active tab; dashboard picker in phase 2 | No `tabs` permission in phase 1 |
| Modes | Auto (default), Emulate, Window | Same as AEM Jump; window mode is approximate by design |
| Catalog | Static `public/devices.json`, fetched at runtime | Editable without rebuild; server endpoint can come later |
| Storage prefix | `ops.device*` | Matches `ops.connection`, `ops.categories`, `ops.openTab` |
| UI | Two-pane inside 800×600; left catalog, right active controls | Uses the width; single-column port is the smaller first cut |
| Popup view choice | Persisted in `localStorage['ops.deviceView']` | Synchronous read, no flash of the board |
| Window mode from dashboard | Allowed, with a warning when the target shares the dashboard window | Phase 2 only |

## File plan

### New — device domain

| Local Ops path | Ported from | Changes |
| --- | --- | --- |
| `src/lib/devices/schema.js` | same | unchanged |
| `src/lib/devices/plan.js` | same | unchanged |
| `src/lib/devices/client.js` | same | reuse `extensionAvailable` from `src/lib/extension.js`; keys stay message-based |
| `src/devices/background.js` | `src/background/index.js` | rename state key to `ops.deviceState`; export `registerDeviceWorker()` instead of top-level side effects; keep `handleMessage` exported for tests |
| `src/hooks/useDeviceCatalog.js` | same | unchanged |
| `src/components/devices/DevicePanel.jsx` | `DevicePanel.jsx` | two-pane layout, Local Ops tokens, rename CSS classes (see below) |
| `src/components/devices/DeviceGroupCard.jsx` | same | Mantine 9 `expanded` prop (already correct) |
| `src/components/devices/DeviceRow.jsx` | same | unchanged except class prefix |
| `public/devices.json` | same | copy as-is (101 presets, 5 groups) |

**CSS naming**: do not reuse `.group-head` / `.group-title` — Local Ops already
owns those (`src/styles.css`) for board fragments. Use `.device-group`,
`.device-group-head`, `.device-group-title`, `.device-chevron`, or wrap the
whole view in `.devices-view` and scope rules under it.

### Modified

- **`manifest.json`** — add `"debugger"` to `permissions`; bump `version` to
  `0.2.0`; extend `description` with device viewport testing. Add `"tabs"` only
  in phase 2.
- **`src/sw.js`** — at module top level:
  ```js
  import { registerDeviceWorker } from './devices/background.js'
  registerDeviceWorker()
  ```
  Listeners must register synchronously so a cold worker wakes for
  `device:*` messages.
- **`src/Popup.jsx`** — add `view` state (`board` | `devices`), read it from
  `localStorage` before first paint (`?view=` query param may override for
  previews); resolve `tabId` when entering the view; render the tester in
  `popup-body` **before** the connection/error gates; add a footer button
  (“Device sizes”, `IconDevices`) next to “Open dashboard”.
- **`src/styles.css`** — device view styles, two-pane grid, rows, groups, star,
  active check; keep to existing Mantine tokens (`--mantine-color-*`), orange
  accent for active state like the rest of Local Ops.
- **`package.json`** — extend the test script to include
  `src/lib/devices/*.test.mjs` and `src/devices/*.test.mjs`.
- **`README.md`** — new “Device sizes” section: usage, modes, permission
  warning, catalog editing, caveats; update the popup description and layout
  tree.
- **Phase 2 only, `src/Dashboard.jsx`** — add `devices` to `VIEWS`, a nav
  button, `LEGACY_TAB.devices = 'devices'`, and render `<DevicesView>` outside
  the connection gate. New `src/views/DevicesView.jsx` with the tab picker.

## Background protocol

Reuse the AEM Jump API verbatim:

| Message | Purpose |
| --- | --- |
| `device:apply` | `{tabId, preset, mode, orientation, applyMobileUA, reload, platform, availWidth, availHeight}` → applied state |
| `device:reset` | `{tabId}` → clears emulation/window bounds |
| `device:state` | `{tabId}` → active state for the popup (LIVE badge, active row) |
| `device:platform` | `{os}` for UA building |

State shape (per tab):

```js
{
  tabId, windowId,
  mode: 'emulate' | 'window',
  requestedMode: 'auto' | 'emulate' | 'window',
  presetId, label, orientation,
  plan,            // window mode: size + chrome offsets + clamp flags
  originalBounds,  // window mode restore
  originalUserAgent,
  uaApplied
}
```

Lifecycle:

- On apply: detach/restore whatever the tab had, resolve the effective mode,
  attach and set metrics or resize the window, save to
  `chrome.storage.session['ops.deviceState']`.
- On reset: clear metrics (`width/height/dpr = 0` then
  `clearDeviceMetricsOverride`), disable touch, restore UA, restore window
  bounds, verify the viewport after clearing and reload the tab if Chrome keeps
  the emulated width.
- Tab/window removal, `onDetach` (guard with `debugger.getTargets`), and failed
  attach all drop the state.
- `public/devices.json` is fetched with `cache: 'no-store'` from
  `chrome.runtime.getURL('devices.json')`; the panel's refresh button rereads it.

Error mapping to keep:

| Chrome error | Message shown |
| --- | --- |
| `Another debugger is already attached…` | “DevTools is open for this tab. Close DevTools, then try again.” |
| `Cannot attach/access…` | “Chrome does not allow resizing this page. Open a normal website tab and try again.” |
| missing permission | “Reload Local Ops on chrome://extensions…” |
| cold worker (`Receiving end does not exist`) | retried twice, then the Reload hint + Retry banner |

## UI spec (popup, 800×600)

```
popup-head          (existing: brand, status, refresh, theme)
  device view adds: back arrow “Board” · “Device sizes” · LIVE badge
                    · reload devices.json icon
popup-body.devices-body
  left pane (≈60%)
    SegmentedControl  Auto | Emulate | Window
    mode hint + “Mobile UA” switch
    filter input ( / focuses, Esc clears )
    Pinned group (if any)
    Six collapsible groups: Device sizes 4, Phones 51, Tablets 17, Laptops 10,
      Small desktop 9, Large desktop 14
    Custom size: width, height (optional), Apply
  right pane (≈40%)
    active device card: label, W×H @ DPR, exact/approx, platform
    orientation toggle, Reset
    catalog warnings (skipped entries)
    favorites/pins explanation + count
popup-foot         (existing; add “Device sizes” toggle)
```

- One click applies a preset; the popup stays open for comparisons.
- Active row shows a check and the panel shows `LIVE` when the tab has state.
- Groups and view choice persist across popup opens; search temporarily expands.
- Empty/error states: no target tab, restricted page, DevTools open, worker
  down (Retry), catalog unreadable.
- Keyboard: `/` filter, `Esc` clear, arrows move through rows, Enter applies,
  `F` pins (match AEM Jump).
- If the smallest first cut is preferred, drop the right pane and center the
  panel at ~520px; everything else is identical.

## Popup board lane

The board view (the popup's default) carries a second lane, **Device sizes**,
built from the same `device-sizes` group as the tester catalog:

- Four 1×1 tiles, one row: 375, 768, 1024 and 1440. The width is the name; the
  full W × H stays in the tooltip and the group head carries the count.
- A tile applies in Window mode: `chrome.windows.update` with the platform's
  chrome estimate, no mobile UA and no reload. The viewport is approximate, the
  popup normally closes on the resize, and Chrome's minimum window width turns
  375 into roughly 400. A live tile turns green and a second click restores the
  original window bounds.
- State is read from `device:state` on open and after returning from the tester;
  failures use the same red notice line as the board's actions.
- Both lanes fit at 800px (350px + 40px gap + 350px). The lane rides on the
  board, so it needs the server connection; the tester remains the offline path.

## Catalog

Copy `public/devices.json` unchanged:

- `version: 1`, groups with `id`, `label`, `icon`, `collapsed`, `defaults`
  (`mobile`, `dpr`, `platform`), `description`.
- Presets: `id`, `label`, `width`, `height?` (omit = keep current height),
  `dpr`, `platform`, `mobile`, `aliases`, `hidden`, `estimated`.
- Width/height are CSS pixels, not physical.
- Custom sizes are saved in `ops.deviceCustomSizes`; invalid entries are skipped
  and reported in the panel rather than failing the whole catalog.
- Later option: serve the catalog from the local server (`/api/devices`) so
  every browser shares edits; not needed for v1.

## Permissions and packaging

- Phase 1: add `"debugger"`. Chrome shows a permission warning and an
  “Local Ops started debugging this browser” infobar while attached; this is
  expected and must be documented.
- Phase 2: add `"tabs"` for the picker. In phase 1 no new tab-read permission is
  required.
- `chrome.storage.session` needs no permission.
- Build with the existing `npm run build`; load `dist/` unpacked and click
  Reload after pulling the change so Chrome grants `debugger`.

## Tests

Port the four suites to Local Ops conventions (`node:test`, `.test.mjs`), and
update `package.json`:

```json
"test": "node --test server/*.test.mjs src/lib/*.test.mjs src/lib/devices/*.test.mjs src/devices/*.test.mjs"
```

- `src/lib/devices/schema.test.mjs` — normalization, duplicates, hidden,
  filtering, custom presets.
- `src/lib/devices/plan.test.mjs` — chrome estimate, minimum window width, mode
  resolution, orientation, user agents.
- `src/lib/devices/client.test.mjs` — cold-worker retry, missing extension,
  pass-through errors, catalog fetch.
- `src/devices/background.test.mjs` — mocked `chrome.*`: exact metrics, touch,
  landscape, auto window vs emulate, reset restore, viewport-stuck reload,
  attach error mapping, state lookup, cleanup.
- Add one test that a restricted target (chrome://) surfaces the friendly
  message, and one that the state map survives a worker restart.

Target: all ported tests green (AEM Jump has 60) plus any Local Ops additions.

## Manual QA

1. Build, load `dist/` unpacked, accept `debugger`, reload.
2. Open an AEM author page (`http://localhost:4502/...`), popup → Device sizes.
3. Apply iPhone: viewport exactly 402×874 @3, touch on; rotate → 874×402.
4. Reset → original viewport and window bounds restored; navigate and confirm
   emulation sticks; close the tab and confirm state is gone.
5. Window mode with a laptop preset; confirm approximate size and restore.
6. Auto on a phone vs a 1440 preset.
7. Mobile UA on → page reloads with the device UA; off → UA restored.
8. DevTools open → friendly error; `chrome://extensions` target → friendly
   error; reload the extension and apply immediately → retry banner works.
9. Stop the local server → the Devices view still loads and applies sizes.
10. Edit `dist/devices.json` → refresh button picks up the change without
    rebuilding.
11. Long list/search/pin/group persistence across popup closes.

## Risks and limitations

- `debugger` permission is broad and shows an infobar; cannot coexist with
  DevTools on the same tab.
- `chrome://`, the Web Store, and other extension pages cannot be attached.
- Chrome clamps real windows (~400px macOS, ~500px Windows), so Auto emulates
  small presets; Window mode is labelled approximate.
- Some Chrome builds keep the emulated layout after clearing metrics; the Reset
  fallback reloads the tab (already handled in the ported worker).
- Dashboard (phase 2) window resize also resizes the dashboard when the target
  tab is in the same window; warn or prefer Emulate there.
- The device UI in the popup must stay usable while the server is down; do not
  put it behind `connection`.

## Definition of done

- Popup can be left on Device sizes and reopens there.
- Emulate/Window/Auto and Reset behave as in AEM Jump on a real page.
- `devices.json` edits are picked up without rebuilding.
- No server changes required; existing Local Ops tests and build stay green.
- README documents the feature, permission, and caveats.
- No CSS collisions with `.group-head` / `.group-title`.

## Open questions

1. Phase 2 dashboard view now or later? (Plan assumes later.)
2. Two-pane popup layout or the compact single-column port? (Plan recommends
   two-pane; single column is the smaller first cut.)
3. Keep Window mode or ship Emulate/Auto only? (Plan keeps all three.)
4. Catalog in `public/` or served by the local server for shared edits?
   (Plan keeps the file.)

## Status

Implemented in the popup (phase 1). What shipped matches the file plan above,
with these notes:

- Two-pane layout inside the 800×600 popup: catalog and search left, current
  size and custom size right.
- Only `debugger` was added; no `tabs` permission. The tester targets the tab
  behind the action popup via `chrome.tabs.query({active:true,currentWindow:true})`.
- Device groups use `.device-group-head` / `.device-group-title` so they do not
  collide with the board's `.group-head` / `.group-title`.
- Tests are `src/lib/devices/*.test.mjs` and `src/devices/*.test.mjs`; the suite
  runs with `npm test`.
- A second popup-board lane (**Device sizes**) builds from the catalog's
  `device-sizes` group: four 1×1 tiles at 375, 768, 1024 and 1440, each resizing
  the browser window towards 375 × 812, 768 × 1024, 1024 × 768 or 1440 × 900.
  Window mode is approximate (browser chrome, Chrome's minimum width); the
  live tile restores the window on a second click. The lane needs the board's
  connection.
- Phase 2 (dashboard `#devices` view with a tab picker) is still open.
