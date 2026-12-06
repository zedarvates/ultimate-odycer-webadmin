export type Revision = { kind: 'absent' } | { kind: 'sha256'; value: string }
export type ItemAction = 'save_draft' | 'discard_draft' | 'publish' | 'duplicate' | 'replace' | 'restore' | 'curate' | 'delete'
export interface ItemIssue { path: string; code: string }
export interface ItemField {
  path: string[]; label: string; type: 'text' | 'unsigned' | 'decimal' | 'enum'
  optional: boolean; nullable: boolean; unit: string | null; min: string | null; max: string | null
  choices: string[]; effective_value: string | null
}
export interface ItemCapabilities {
  schema_version: 1; resource_id: 'templates:item'; available: boolean
  commands: string[]; hot_reload: false; max_document_bytes: 65536; max_depth: 64
}
export interface ItemSnapshot {
  schema_version: 1; resource_id: 'templates:item'; catalog_key: string; runtime_id: string
  document_json: string; live_revision: Revision; fields: ItemField[]; warnings: ItemIssue[]
}
export interface ItemDraft {
  schema_version: 1; resource_id: 'templates:item'; catalog_key: string; draft_id: string
  draft_revision: string; document_json: string; expected_live: Revision
  base_document_json: string | null; state: 'editing' | 'published' | 'discarded'
}
export interface ItemValidation { valid: boolean; document_sha256: string; errors: ItemIssue[]; warnings: ItemIssue[]; fields: ItemField[] }
export interface ItemReceipt {
  operation_id: string; sequence: string; committed_at_ms: string; actor_id: string; action: ItemAction
  catalog_key: string; request_sha256: string; before: Revision; after: Revision
  state: 'committed' | 'aborted' | 'rejected' | 'indeterminate'
  draft_id: string | null; draft_revision: string | null; runtime_activation: 'not_requested'
}
export interface ItemHistoryEntry { history_id: string; sequence: string; committed_at_ms: string; actor_id: string; before: Revision; after: Revision }
export interface ItemHistory { entries: ItemHistoryEntry[]; next_cursor: string | null }
export interface ItemHistoryDocument { catalog_key: string; history_id: string; document_json: string; revision: string }
interface BaseCommand { schema_version: 1; operation_id: string; catalog_key: string; expected_live: Revision }
export type ItemCommand = BaseCommand & (
  | { action: 'save_draft'; draft_id: string; expected_draft: Revision; document_json: string }
  | { action: 'discard_draft' | 'publish'; draft_id: string; expected_draft: Revision }
  | { action: 'duplicate'; draft_id: string; expected_draft: { kind: 'absent' }; source_key: string; expected_source: Revision; new_runtime_id: string }
  | { action: 'replace'; document_json: string }
  | { action: 'restore'; history_id: string }
  | { action: 'curate'; curated: boolean }
  | { action: 'delete' }
)
export interface ItemEditorService {
  capabilities(): Promise<ItemCapabilities>
  open(key: string): Promise<ItemSnapshot>
  readDraft(id: string, revision: string): Promise<ItemDraft>
  validate(key: string, raw: string): Promise<ItemValidation>
  command(input: ItemCommand): Promise<ItemReceipt>
  history(key: string, cursor?: string | null): Promise<ItemHistory>
  readHistory(key: string, id: string): Promise<ItemHistoryDocument>
  receipt(id: string): Promise<ItemReceipt>
  legacyDraft(key: string): Promise<{ catalog_key: string; document_json: string }>
}
