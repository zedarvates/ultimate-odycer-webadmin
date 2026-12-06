import type { ItemSnapshot, ItemReceipt, ItemCapabilities } from '../types/itemEditor'
export const itemRaw = '{"id":"herb","name":"Herbe","extra":18446744073709551615}'
export const itemSnapshot: ItemSnapshot = {
  schema_version: 1, resource_id: 'templates:item', catalog_key: 'herb_item', runtime_id: 'herb',
  document_json: itemRaw, live_revision: { kind: 'sha256', value: 'a'.repeat(64) }, warnings: [],
  fields: [{ path: ['name'], label: 'Nom', type: 'text', optional: true, nullable: false, unit: null, min: null, max: null, choices: [], effective_value: 'Herbe' }],
}
export const itemCapabilities: ItemCapabilities = { schema_version: 1, resource_id: 'templates:item', available: true,
  commands: ['save_draft', 'discard_draft', 'publish', 'duplicate', 'restore', 'validate', 'history', 'legacy-draft'], hot_reload: false, max_document_bytes: 65536, max_depth: 64 }
export const itemReceipt: ItemReceipt = {
  operation_id: '1'.repeat(32), sequence: '9007199254740993', committed_at_ms: '1792080000000', actor_id: '7',
  action: 'replace', catalog_key: 'herb_item', request_sha256: 'f'.repeat(64), before: { kind: 'absent' },
  after: { kind: 'sha256', value: 'a'.repeat(64) }, state: 'committed', draft_id: null, draft_revision: null, runtime_activation: 'not_requested',
}
