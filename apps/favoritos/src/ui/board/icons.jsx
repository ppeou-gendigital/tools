// The page's glyphs, inline. Tabler-style 24px grid, currentColor, no icon
// package: this is an extension page, and the set grows one glyph at a time as
// controls arrive.

const GLYPHS = {
  bookmark: <path d="M6 4h12v17l-6-4-6 4V4z" />,
  refresh: (
    <>
      <path d="M20 11a8 8 0 10-2.3 5.7" />
      <path d="M20 5v6h-6" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4" />
    </>
  ),
  moon: <path d="M20 14A8 8 0 1110 4a7 7 0 0010 10z" />,
  sunrise: (
    <>
      <path d="M3 18h18" />
      <path d="M7.5 18a4.5 4.5 0 019 0" />
      <path d="M12 3.5v3M4.8 7.3l2.1 2.1M19.2 7.3l-2.1 2.1" />
    </>
  ),
  monitor: (
    <>
      <rect x="3" y="4" width="18" height="12" rx="1.5" />
      <path d="M8 20h8M12 16v4" />
    </>
  ),
  check: <path d="M5 12l5 5L20 7" />,
  file: (
    <>
      <path d="M13 3H7a1 1 0 00-1 1v16a1 1 0 001 1h10a1 1 0 001-1V8l-5-5z" />
      <path d="M13 3v5h5" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6L6 18" />,
  more: (
    <>
      <circle cx="5" cy="12" r="1.6" />
      <circle cx="12" cy="12" r="1.6" />
      <circle cx="19" cy="12" r="1.6" />
    </>
  ),
  tag: (
    <>
      <path d="M4 4h7.6L20 12.4 12.4 20 4 11.6V4z" />
      <circle cx="8" cy="8" r="1.3" />
    </>
  ),
  pencil: (
    <>
      <path d="M4 20h4L18.5 9.5a2.1 2.1 0 00-3-3L5 17v3z" />
      <path d="M14 8l2 2" />
    </>
  ),
  // The type marks a tag group can wear. A type stores an icon name, so these
  // are the names the picker offers and the board draws in the group head.
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M20 20l-4.2-4.2" />
    </>
  ),
  inbox: (
    <>
      <path d="M4 13l2.2-7h11.6L20 13v6H4v-6z" />
      <path d="M4 13h4.5l.8 2h5.4l.8-2H20" />
    </>
  ),
  external: (
    <>
      <path d="M14 4h6v6" />
      <path d="M20 4l-8 8" />
      <path d="M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5" />
    </>
  ),
  back: <path d="M19 12H5M11 18l-6-6 6-6" />,
  sort: (
    <>
      <path d="M8 10l4-4 4 4" />
      <path d="M8 14l4 4 4-4" />
    </>
  ),
  up: <path d="M6 15l6-6 6 6" />,
  down: <path d="M6 9l6 6 6-6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  archive: (
    <>
      <rect x="3" y="4" width="18" height="4" rx="1" />
      <path d="M5 8v11a1 1 0 001 1h12a1 1 0 001-1V8" />
      <path d="M10 12h4" />
    </>
  ),
  trash: (
    <>
      <path d="M4 7h16" />
      <path d="M9 7V5a1 1 0 011-1h4a1 1 0 011 1v2" />
      <path d="M6 7l1 12a1 1 0 001 1h8a1 1 0 001-1l1-12" />
      <path d="M10 11v6M14 11v6" />
    </>
  ),
  settings: (
    <>
      <path d="M4 7h4M12 7h8" />
      <rect x="8" y="5" width="4" height="4" rx="1" />
      <path d="M4 12h10M18 12h2" />
      <rect x="14" y="10" width="4" height="4" rx="1" />
      <path d="M4 17h6M14 17h6" />
      <rect x="10" y="15" width="4" height="4" rx="1" />
    </>
  ),
  // The jump bar's three destinations: a ticket, a pull request, and a repo.
  ticket: (
    <path d="M4 7a2 2 0 012-2h12a2 2 0 012 2v1.5a3 3 0 000 6V17a2 2 0 01-2 2H6a2 2 0 01-2-2v-2.5a3 3 0 000-6V7z" />
  ),
  pr: (
    <>
      <circle cx="6" cy="6" r="2" />
      <circle cx="6" cy="18" r="2" />
      <path d="M6 8v8" />
      <circle cx="18" cy="18" r="2" />
      <path d="M18 16V9a3 3 0 00-3-3h-4" />
    </>
  ),
  code: (
    <>
      <path d="M8 8l-4 4 4 4" />
      <path d="M16 8l4 4-4 4" />
      <path d="M13.5 5l-3 14" />
    </>
  ),
  branch: (
    <>
      <circle cx="6" cy="6" r="2" />
      <circle cx="6" cy="18" r="2" />
      <path d="M6 8v8" />
      <circle cx="18" cy="6" r="2" />
      <path d="M18 8v3a4 4 0 01-4 4h-4" />
    </>
  ),
}

export function Icon({ name, size = 16 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {GLYPHS[name] ?? GLYPHS.bookmark}
    </svg>
  )
}
