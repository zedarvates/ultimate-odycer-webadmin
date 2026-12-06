import type { Catalog, Page, Resource } from '../types/dataStudio'
const base = { available: true, unavailable_reason: null, authority: 'persisted_snapshot' as const, schema_hash: 'a'.repeat(64), writable: false as const, pageable: true }
export const studioResources: Resource[] = [
  { ...base, id: 'templates:item', pane: 'content', label: 'Objets', authority: 'canonical_file', fields: [{ id: 'id', label: 'ID', type: 'text', nullable: false, key_order: 0 }, { id: 'document', label: 'JSON', type: 'json', nullable: false, key_order: null }] },
  { ...base, id: 'players:accounts', pane: 'players', label: 'Comptes', fields: [{ id: 'id', label: 'ID', type: 'int64', nullable: false, key_order: 0 }] },
  { ...base, id: 'players:characters', pane: 'players', label: 'Personnages', fields: [{ id: 'id', label: 'ID', type: 'int64', nullable: false, key_order: 0 }, { id: 'name', label: 'Nom', type: 'text', nullable: false, key_order: null }] },
  { ...base, id: 'players:inventory', pane: 'players', label: 'Inventaire', fields: [{ id: 'id', label: 'ID', type: 'int64', nullable: false, key_order: 0 }] },
  { ...base, id: 'pg:public:community_announcements', pane: 'database', label: 'Annonces SQL', fields: [{ id: 'id', label: 'ID', type: 'int64', nullable: false, key_order: 0 }] },
]
export const studioCatalog: Catalog = { schema_version: 1, resources: studioResources }
export function studioPage(resource: string, rows: Page['rows'] = []): Page {
  const r = studioResources.find(x => x.id === resource)!
  return { schema_version: 1, resource_id: resource, schema_hash: r.schema_hash, authority: r.authority, rows, next_cursor: null, truncated: false }
}
