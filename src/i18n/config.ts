import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

import en from './locales/en.json';
import fr from './locales/fr.json';
import interfaceText from './interface.txt?raw';

export const languages = [
  ['en', 'English'], ['fr', 'Français'], ['es', 'Español'], ['it', 'Italiano'],
  ['ko', '한국어'], ['ja', '日本語'], ['zh', '简体中文'], ['ar', 'العربية'],
  ['ru', 'Русский'], ['pt', 'Português'],
] as const;

const labels = Object.fromEntries(languages.map(([code]) => [
  code, { interface: {} as Record<string, string>, terminal: {} as Record<string, string> },
]));
for (const row of interfaceText.trim().split(/\r?\n/)) {
  if (!row || row.startsWith('#')) continue;
  const [path, ...values] = row.split('|');
  const [namespace, key] = path.startsWith('terminal.') ? ['terminal' as const, path.slice(9)] : ['interface' as const, path];
  languages.forEach(([code], index) => { labels[code][namespace][key] = values[index]; });
}
const resources = Object.fromEntries(languages.map(([code]) => {
  const base = code === 'fr' ? fr : en;
  return [code, { translation: { ...base, ...labels[code], terminal: { ...base.terminal, ...labels[code].terminal } } }];
}));

function syncDocumentLanguage() {
  if (typeof document === 'undefined') return;
  const language = i18n.resolvedLanguage ?? 'fr';
  document.documentElement.lang = language;
  document.documentElement.dir = i18n.dir(language);
}
i18n.on('languageChanged', syncDocumentLanguage);

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    supportedLngs: languages.map(([code]) => code),
    load: 'languageOnly',
    fallbackLng: 'fr',
    interpolation: {
      escapeValue: false,
    },
    detection: {
      order: ['localStorage', 'navigator'],
      caches: ['localStorage'],
    },
  });

export default i18n;
