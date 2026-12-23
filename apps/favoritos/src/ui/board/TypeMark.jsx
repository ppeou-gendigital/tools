// One type mark, whatever it is: a curated Tabler component when the name is in
// the fast list, otherwise a lookup in the generated catalog. The catalog is a
// lazy chunk, so a type wearing an exotic icon pays for it once.

import { useEffect, useState } from 'react'
import { loadIconCatalog } from './iconCatalog.js'
import { typeIconFor } from './typeIcons.js'

export function CatalogSvg({ markup, size = 16 }) {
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
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  )
}

export function TypeMark({ name, size = 16 }) {
  const curated = typeIconFor(name)
  const [markup, setMarkup] = useState(null)

  useEffect(() => {
    if (curated || !name) return undefined
    let alive = true
    void loadIconCatalog()
      .then((catalog) => {
        if (alive) setMarkup(catalog?.[name]?.svg ?? null)
      })
      .catch(() => {
        if (alive) setMarkup(null)
      })
    return () => {
      alive = false
    }
  }, [curated, name])

  if (curated) {
    const Mark = curated
    return <Mark size={size} stroke={1.7} />
  }
  if (!markup) return null
  return <CatalogSvg markup={markup} size={size} />
}
