import { useEffect, useRef, useState } from 'react'
import DOMPurify from 'dompurify'
import { marked } from 'marked'
import { dirname, joinPath, normalizePath } from '../../../lib/paths.js'
import { getHandleByPath, readHandleBytes } from '../../../platform/fsa.js'

export function MarkdownPreview({ text, doc, workspace, onOpenPath }) {
  const [html, setHtml] = useState('')
  const rootRef = useRef(null)

  useEffect(() => {
    let cancelled = false
    const timer = setTimeout(() => {
      try {
        const rendered = marked.parse(text, { gfm: true, breaks: false })
        const clean = DOMPurify.sanitize(rendered, {
          USE_PROFILES: { html: true },
          ADD_ATTR: ['target'],
          FORBID_ATTR: ['style'],
        })
        if (!cancelled) setHtml(clean)
      } catch (error) {
        if (!cancelled) setHtml(`<p class="preview-error">${String(error.message)}</p>`)
      }
    }, 160)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [text])

  useEffect(() => {
    const root = rootRef.current
    if (!root) return undefined
    let cancelled = false
    let observer = null

    import('highlight.js/lib/common')
      .then(({ default: hljs }) => {
        if (cancelled) return
        for (const block of root.querySelectorAll('pre code')) {
          try {
            hljs.highlightElement(block)
          } catch {
            // An unknown language is not an error worth surfacing.
          }
        }
      })
      .catch(() => {})

    observer = new MutationObserver(() => {
      for (const anchor of root.querySelectorAll('a[href]')) {
        if (!anchor.target && /^https?:/i.test(anchor.getAttribute('href') ?? '')) anchor.target = '_blank'
      }
    })
    observer.observe(root, { childList: true, subtree: true })

    return () => {
      cancelled = true
      observer?.disconnect()
    }
  }, [html])

  useEffect(() => {
    const root = rootRef.current
    if (!root || !workspace?.handle || !doc?.path) return undefined
    let cancelled = false
    const urls = []
    const base = dirname(doc.path)

    for (const image of root.querySelectorAll('img[src]')) {
      const src = image.getAttribute('src') ?? ''
      if (/^(https?:|data:|blob:|chrome-extension:)/i.test(src)) continue
      const relative = src.startsWith('/') ? normalizePath(src) : joinPath(base, src.replace(/^\.\//, ''))
      void (async () => {
        try {
          const handle = await getHandleByPath(workspace.handle, relative)
          if (!handle || handle.kind !== 'file') return
          const { bytes } = await readHandleBytes(handle)
          if (cancelled) return
          const url = URL.createObjectURL(new Blob([bytes]))
          urls.push(url)
          image.src = url
        } catch {
          // A missing image is shown as-is.
        }
      })()
    }

    return () => {
      cancelled = true
      for (const url of urls) URL.revokeObjectURL(url)
    }
  }, [html, workspace, doc?.path])

  const onClick = (event) => {
    const anchor = event.target.closest?.('a[href]')
    if (!anchor) return
    const href = anchor.getAttribute('href') ?? ''
    if (href.startsWith('#')) return
    if (/^(https?:|mailto:)/i.test(href)) {
      event.preventDefault()
      window.open(href, '_blank', 'noopener')
      return
    }
    event.preventDefault()
    const path = joinPath(dirname(doc?.path ?? ''), href.replace(/^\.\//, ''))
    onOpenPath?.(path)
  }

  return (
    <div className="md-preview" ref={rootRef} onClick={onClick} dangerouslySetInnerHTML={{ __html: html }} />
  )
}
