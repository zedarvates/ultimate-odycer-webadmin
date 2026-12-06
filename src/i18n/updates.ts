import i18n, { languages } from './config'
import updateText from './updates.txt?raw'

const rows = updateText.trim().split(/\r?\n/)
  .filter(row => row && !row.startsWith('#'))
  .map(row => row.split('|'))

function registerUpdateTranslations() {
  languages.forEach(([locale], index) => {
    const update = Object.fromEntries(rows.map(([key, ...messages]) => [key, messages[index]]))
    i18n.addResourceBundle(locale, 'translation', { update })
  })
}

// This module is imported by the lazy update route.
if (i18n.isInitialized) registerUpdateTranslations()
else i18n.once('initialized', registerUpdateTranslations)
