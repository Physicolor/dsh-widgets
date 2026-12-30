/**
 * dsh-widgets — the settings-nav glyph adapter for our section.
 *
 * Used by the rail's settings shortcut and the pre-icon-slot fallback.
 * On DSH 0.3 the icon itself comes from settings.section.icon.
 */

import { onLocaleChange, t } from '../i18n'

export function installSettingsNavGlyph(): () => void {
  const ATTR = 'data-dsx-nav'
  const mark = (): void => {
    const label = t('ui.section.label')
    for (const list of document.querySelectorAll('[class$="_navList"]')) {
      for (const row of list.querySelectorAll(':scope > button')) {
        if ((row.textContent ?? '').trim() === label) row.setAttribute(ATTR, 'widgets')
        else row.removeAttribute(ATTR)
      }
    }
  }
  // Only the settings panel ever inserts a `_navList`, and the row must be
  // marked the moment that panel opens (before the user could pick our cell),
  // so watch for that one node instead of re-scanning on every transcript
  // mutation.
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (!(node instanceof Element)) continue
        if (node.matches('[class$="_navList"]') || node.querySelector('[class$="_navList"]') !== null) {
          mark()
          return
        }
      }
    }
  })
  observer.observe(document.body, { childList: true, subtree: true })
  // The label is localized, so a language switch re-renders the row's text and
  // the match has to run again.
  const offLocale = onLocaleChange(mark)
  mark()
  return () => {
    observer.disconnect()
    offLocale()
    for (const row of document.querySelectorAll(`[${ATTR}]`)) row.removeAttribute(ATTR)
  }
}
