// The popup's pinned set for this first pass. The Settings picker will edit a
// stored list against the same catalog, so ids stay stable and descriptive.

// The folder the board opens in Paseo. The shape matches the server's project
// tile descriptor, so the same ProjectTile draws it here and on the dashboard.
// The popup keeps the dashboard's 2×2 footprint: at 80px the name and opener
// need the room a 1×1 cannot give them.
export const PASEO_PROJECT = {
  id: 'prj_4Io3Lb2HIL3K4ixrbOfHBl',
  path: '/Users/piseth.peou/codes/nc-ew/nc-ew-active',
  label: 'nc-ew-active',
  opener: 'paseo',
  openerLabel: 'Paseo',
  category: 'Projects',
  size: '2x2',
}

// Order is part of the layout: the packer places tiles in this order, so the
// 2×2 project leads and takes the top-left corner, leaving the 1×1s to fill the
// top row and the cell below it — a two-row block with one empty corner rather
// than a three-row hole.
export const QUICK_TILES = [
  {
    id: 'project:nc-ew-active',
    kind: 'project',
    project: PASEO_PROJECT,
  },
  {
    id: 'service:aem-author:restart',
    kind: 'service',
    serviceId: 'aem-author',
    verb: 'restart',
    label: 'Restart AEM',
  },
  {
    id: 'launcher:chrome-dev',
    kind: 'launcher',
    launcherId: 'chrome-dev',
  },
  {
    id: 'launcher:opera',
    kind: 'launcher',
    launcherId: 'opera',
  },
]
