// The tab the popup was opened from, as one button in the head: the site's
// favicon while the page is not saved, a check once it is. Clicking saves the
// tab; clicking the check takes it out again. A page Chrome will not let us
// save keeps the button, disabled, with the reason in the tooltip.

import { useState } from 'react'
import { savableUrl } from '../../platform/active-tab.js'
import { Icon } from './icons.jsx'

export function TabSave({ tab, saved, busy, error, onSave, onRemove }) {
  const [brokenIcon, setBrokenIcon] = useState(false)
  const loading = !tab
  const canSave = tab ? savableUrl(tab.url) : false
  const page = tab ? tab.title || tab.url : ''
  const action = loading
    ? 'Reading this tab…'
    : saved
      ? `Remove ${page} from Favoritos`
      : canSave
        ? `Save ${page} to Favoritos`
        : 'This page cannot be saved to Favoritos'
  const hint =
    error ??
    (loading
      ? 'Reading this tab…'
      : !canSave
        ? 'Only http(s) pages can be saved'
        : saved
          ? 'Saved · click to remove'
          : 'Save this tab')

  return (
    <button
      type="button"
      className="icon-btn tab-save-btn"
      data-saved={saved ? '' : undefined}
      disabled={loading || busy || (!saved && !canSave)}
      aria-label={action}
      title={hint}
      onClick={saved ? onRemove : onSave}
    >
      {saved ? (
        <Icon name="check" size={15} />
      ) : tab?.icon && !brokenIcon ? (
        <img
          className="tab-save-favicon"
          src={tab.icon}
          alt=""
          width="16"
          height="16"
          onError={() => setBrokenIcon(true)}
        />
      ) : (
        <Icon name="bookmark" size={15} />
      )}
    </button>
  )
}
