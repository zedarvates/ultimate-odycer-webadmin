function normalizeSearchText(value: string) {
  return value.normalize('NFD').replace(/(\p{Script=Latin})\p{M}+/gu, '$1').toLocaleLowerCase('fr')
}

export function filterAddonCatalog<Entry>(
  entries: Entry[],
  search: string,
  fields: (entry: Entry) => string[],
): Entry[] {
  const query = normalizeSearchText(search.trim())
  if (!query) return entries
  const terms = query.split(/\s+/)
  return entries.filter((entry) => {
    const text = normalizeSearchText(fields(entry).join(' '))
    return terms.every((term) => text.includes(term))
  })
}
