import i18n from './config'
import registrationText from './addonRegistration.txt?raw'

const [header, ...lines] = registrationText.trim().split(/\r?\n/)
const locales = header.split('|').slice(1)
const rows = lines.filter(Boolean).map(row => row.split('|'))

function registerAddonTranslations() {
  locales.forEach((locale, index) => {
    const addonRegistration = Object.fromEntries(rows.map(([key, ...messages]) => [key, messages[index]]))
    i18n.addResourceBundle(locale, 'translation', { addonRegistration })
  })
}

if (i18n.isInitialized) registerAddonTranslations()
else i18n.once('initialized', registerAddonTranslations)
