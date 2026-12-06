export interface TemplateListResult {
  ids: string[]
  unavailable: boolean
}

export function resolveTemplateList(response: { templates?: unknown } | null | undefined): TemplateListResult {
  if (!response || !Array.isArray(response.templates)) {
    return { ids: [], unavailable: true }
  }
  const ids = response.templates.filter((id): id is string => typeof id === 'string' && id.length > 0)
  return { ids, unavailable: false }
}
