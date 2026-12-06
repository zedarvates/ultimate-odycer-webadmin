import i18n from './config'
import zipText from './addonZip.txt?raw'

const [header, ...lines] = zipText.trim().split(/\r?\n/)
const locales = header.split('|').slice(1)
const rows = lines.filter(Boolean).map(row => row.split('|'))

function registerZipTranslations() {
  locales.forEach((locale, index) => {
    const addonZip = Object.fromEntries(rows.map(([key, ...messages]) => [key, messages[index]]))
    i18n.addResourceBundle(locale, 'translation', { addonZip })
  })
}

if (i18n.isInitialized) registerZipTranslations()
else i18n.once('initialized', registerZipTranslations)
