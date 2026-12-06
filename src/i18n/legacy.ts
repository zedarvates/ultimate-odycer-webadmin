import i18n from './config'

const dictionaries = import.meta.glob<Record<string, string>>('./legacy/*.json', { eager: true, import: 'default' })
const slot = /\{\{(\d+)\}\}/g

export function localizeLegacy<T>(value: T, fields?: readonly unknown[]): T {
  if (typeof value !== 'string') return value
  const language = i18n.resolvedLanguage ?? 'fr'
  const entry = dictionaries[`./legacy/${language}.json`]?.[value]
  const template = typeof entry === 'string' ? entry : value
  return (fields ? template.replace(slot, (_, index: string) => String(fields[Number(index)])) : template) as T
}
