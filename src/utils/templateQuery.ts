export function templateTypeFromSearch(
  search: string,
  allowedTypes: readonly string[],
  fallback: string,
): string {
  const requested = new URLSearchParams(search).get('type')
  return requested && allowedTypes.includes(requested) ? requested : fallback
}

const COSMIC_TEMPLATE_TYPES: Record<string, string> = {
  Planet: 'planets',
  'Mega Planet': 'mega_planets',
  Satellite: 'satellites',
  'Solar System': 'solar_systems',
}

export function cosmicTemplateType(cosmicType: string): string {
  return COSMIC_TEMPLATE_TYPES[cosmicType] ?? 'planets'
}

const REGISTRY_FAMILIES: Record<string, string> = {
  ability: 'abilities',
  class: 'classes',
  god: 'gods',
  item: 'items',
  quest: 'quests',
  race: 'races',
  recipe: 'recipes',
  spell: 'spells',
}

export function registryFamilyForLocalType(templateType: string): string {
  return REGISTRY_FAMILIES[templateType] ?? templateType
}
