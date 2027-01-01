// A link row's site icon. The image is Chrome's cached favicon for the page —
// no icon bytes live in the store — so this is a thin wrapper: the same tile
// the monogram used, with the icon inside it. When the lookup is unavailable
// (the dev server has no extension runtime) or the image fails, the monogram
// comes back, which is why no row is ever empty.

import { useState } from 'react'
import { faviconFor } from '../../platform/favicon.js'

export function Favicon({ url, fallback, className, size = 22 }) {
  const [broken, setBroken] = useState(false)
  const src = broken ? null : faviconFor(url)

  if (!src) {
    return (
      <span className={className} aria-hidden="true">
        {fallback}
      </span>
    )
  }

  return (
    <img
      className={`${className} favicon`}
      src={src}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      onError={() => setBroken(true)}
    />
  )
}
