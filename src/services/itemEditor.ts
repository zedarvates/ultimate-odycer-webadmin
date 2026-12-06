import axios from 'axios'
import api from './api'
import { parseContentJson } from '../lib/contentJson'
import type { ContentJson } from '../lib/contentJson'
import type { ItemAction, ItemCapabilities, ItemCommand, ItemDraft, ItemEditorService, ItemField, ItemHistory, ItemHistoryDocument, ItemIssue, ItemReceipt, ItemSnapshot, ItemValidation, Revision } from '../types/itemEditor'
type Obj = Record<string, unknown>
const actions: ItemAction[] = ['save_draft', 'discard_draft', 'publish', 'duplicate', 'replace', 'restore', 'curate', 'delete']
const prefix = '/admin/data-studio/content/item/'
const size = (s: string) => new TextEncoder().encode(s).length
function invalid(): never { throw new Error('Réponse de l’éditeur d’objets invalide') }
function object(v: unknown, required: string[], optional: string[] = []): Obj {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return invalid()
  const o = v as Obj
  if (required.some(k => !Object.hasOwn(o, k)) || Object.keys(o).some(k => !required.includes(k) && !optional.includes(k))) return invalid()
  return o
}
function text(v: unknown, max = 192, empty = false): string {
  if (typeof v !== 'string' || (!empty && !v.length) || size(v) > max || v.includes('\0')) return invalid()
  return v
}
function bool(v: unknown): boolean { return typeof v === 'boolean' ? v : invalid() }
function list(v: unknown, max: number): unknown[] { return Array.isArray(v) && v.length <= max ? v : invalid() }
function choice<T extends string>(v: unknown, values: readonly T[]): T { return typeof v === 'string' && values.includes(v as T) ? v as T : invalid() }
function hash(v: unknown): string { return typeof v === 'string' && /^[a-f0-9]{64}$/.test(v) ? v : invalid() }
function id(v: unknown): string { return typeof v === 'string' && /^[a-f0-9]{32}$/.test(v) ? v : invalid() }
function key(v: unknown): string {
  const s = text(v)
  if (!/^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/.test(s)) return invalid()
  return s
}
function nullable(v: unknown, parser: (value: unknown) => string): string | null { return v === null ? null : parser(v) }
function integer(v: unknown, signed = false): string {
  const s = text(v, 20)
  if (!/^(0|[1-9][0-9]*|-[1-9][0-9]*)$/.test(s)) return invalid()
  const n = BigInt(s)
  if (signed ? n < -9223372036854775808n || n > 9223372036854775807n : n < 0n || n > 18446744073709551615n) return invalid()
  return s
}
export function parseRevision(value: unknown): Revision {
  const o = object(value, ['kind'], ['value'])
  if (o.kind === 'absent') { if (Object.hasOwn(o, 'value')) return invalid(); return { kind: 'absent' } }
  if (o.kind !== 'sha256') return invalid()
  return { kind: 'sha256', value: hash(o.value) }
}
export function sameRevision(x: Revision, y: Revision): boolean { return x.kind === y.kind && (x.kind === 'absent' || (y.kind === 'sha256' && x.value === y.value)) }
function rawJson(value: unknown): string { const raw = text(value, 65536); parseContentJson(raw); return raw }
function base(o: Obj): void { if (o.schema_version !== 1 || o.resource_id !== 'templates:item') invalid() }
function issue(value: unknown): ItemIssue { const o = object(value, ['path', 'code']); return { path: text(o.path, 512, true), code: text(o.code) } }
function field(value: unknown): ItemField {
  const o = object(value, ['path', 'label', 'type', 'optional', 'nullable', 'unit', 'min', 'max', 'choices', 'effective_value'])
  const path = list(o.path, 8).map(v => text(v, 64))
  if (!path.length) return invalid()
  return { path, label: text(o.label), type: choice(o.type, ['text', 'unsigned', 'decimal', 'enum'] as const),
    optional: bool(o.optional), nullable: bool(o.nullable), unit: nullable(o.unit, v => text(v, 32)),
    min: nullable(o.min, v => text(v, 64)), max: nullable(o.max, v => text(v, 64)),
    choices: list(o.choices, 128).map(v => text(v, 192, true)), effective_value: nullable(o.effective_value, v => text(v, 65536, true)) }
}
function rawIdentity(raw: string): string {
  const node = parseContentJson(raw)
  if (node === null || typeof node !== 'object' || node.kind !== 'object') return invalid()
  const get = (name: string): ContentJson | undefined => node.entries.find(([k]) => k === name)?.[1]
  const a = get('id'), b = get('item_id')
  if (a !== undefined && b !== undefined && a !== b) return invalid()
  return text(a ?? b)
}
export function parseItemSnapshot(value: unknown): ItemSnapshot {
  const o = object(value, ['schema_version', 'resource_id', 'catalog_key', 'runtime_id', 'document_json', 'live_revision', 'fields', 'warnings']); base(o)
  const raw = rawJson(o.document_json), runtime = text(o.runtime_id)
  if (rawIdentity(raw) !== runtime) return invalid()
  return { schema_version: 1, resource_id: 'templates:item', catalog_key: key(o.catalog_key), runtime_id: runtime, document_json: raw,
    live_revision: parseRevision(o.live_revision), fields: list(o.fields, 128).map(field), warnings: list(o.warnings, 128).map(issue) }
}
export function parseItemReceipt(value: unknown): ItemReceipt {
  const o = object(value, ['operation_id', 'sequence', 'committed_at_ms', 'actor_id', 'action', 'catalog_key', 'request_sha256', 'before', 'after', 'state', 'draft_id', 'draft_revision', 'runtime_activation'])
  if (o.runtime_activation !== 'not_requested') return invalid()
  return { operation_id: id(o.operation_id), sequence: integer(o.sequence), committed_at_ms: integer(o.committed_at_ms, true), actor_id: integer(o.actor_id),
    action: choice(o.action, actions), catalog_key: key(o.catalog_key), request_sha256: hash(o.request_sha256), before: parseRevision(o.before), after: parseRevision(o.after),
    state: choice(o.state, ['committed', 'aborted', 'rejected', 'indeterminate'] as const), draft_id: nullable(o.draft_id, id), draft_revision: nullable(o.draft_revision, hash), runtime_activation: 'not_requested' }
}
function parseDraft(value: unknown): ItemDraft {
  const o = object(value, ['schema_version', 'resource_id', 'catalog_key', 'draft_id', 'draft_revision', 'document_json', 'expected_live', 'base_document_json', 'state']); base(o)
  return { schema_version: 1, resource_id: 'templates:item', catalog_key: key(o.catalog_key), draft_id: id(o.draft_id), draft_revision: hash(o.draft_revision), document_json: rawJson(o.document_json),
    expected_live: parseRevision(o.expected_live), base_document_json: nullable(o.base_document_json, rawJson), state: choice(o.state, ['editing', 'published', 'discarded'] as const) }
}
export function validateItemCommand(value: unknown): ItemCommand {
  if (value === null || typeof value !== 'object') return invalid()
  const action = choice((value as Obj).action, actions)
  const extra: Record<ItemAction, string[]> = { save_draft: ['draft_id', 'expected_draft', 'document_json'], discard_draft: ['draft_id', 'expected_draft'], publish: ['draft_id', 'expected_draft'],
    duplicate: ['draft_id', 'expected_draft', 'source_key', 'expected_source', 'new_runtime_id'], replace: ['document_json'], restore: ['history_id'], curate: ['curated'], delete: [] }
  const o = object(value, ['schema_version', 'operation_id', 'action', 'catalog_key', 'expected_live', ...extra[action]])
  if (o.schema_version !== 1) return invalid()
  id(o.operation_id); key(o.catalog_key); const expected = parseRevision(o.expected_live)
  if (Object.hasOwn(o, 'document_json')) rawJson(o.document_json)
  if (Object.hasOwn(o, 'draft_id')) id(o.draft_id)
  const draft = Object.hasOwn(o, 'expected_draft') ? parseRevision(o.expected_draft) : null
  if ((action === 'publish' || action === 'discard_draft') && draft?.kind !== 'sha256') return invalid()
  if (action === 'duplicate') { key(o.source_key); text(o.new_runtime_id); if (expected.kind !== 'absent' || draft?.kind !== 'absent' || parseRevision(o.expected_source).kind !== 'sha256') return invalid() }
  if (action === 'delete' && expected.kind !== 'sha256') return invalid()
  if (Object.hasOwn(o, 'history_id')) id(o.history_id)
  if (Object.hasOwn(o, 'curated')) bool(o.curated)
  if (size(JSON.stringify(o)) > 524288) return invalid()
  return o as unknown as ItemCommand
}
export class ItemEditorError extends Error {
  readonly status?: number
  readonly code?: string
  constructor(message: string, status?: number, code?: string) { super(message); this.name = 'ItemEditorError'; this.status = status; this.code = code }
}
function networkError(error: unknown): never {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as Obj | undefined
    throw new ItemEditorError(typeof data?.error === 'string' ? data.error : 'Le serveur de contenu est indisponible.', error.response?.status, typeof data?.code === 'string' ? data.code : undefined)
  }
  throw error
}
async function post(name: string, body: unknown): Promise<unknown> {
  try { return (await api.post<unknown>(prefix + name, body)).data } catch (e) { return networkError(e) }
}
export const itemEditorService: ItemEditorService = {
  async capabilities(): Promise<ItemCapabilities> {
    let data: unknown
    try { data = (await api.get<unknown>(prefix + 'capabilities')).data } catch (e) { return networkError(e) }
    const o = object(data, ['schema_version', 'resource_id', 'available', 'commands', 'hot_reload', 'max_document_bytes', 'max_depth']); base(o)
    if (o.hot_reload !== false || o.max_document_bytes !== 65536 || o.max_depth !== 64) return invalid()
    return { schema_version: 1, resource_id: 'templates:item', available: bool(o.available), commands: list(o.commands, 32).map(v => choice(v, [...actions, 'validate', 'history', 'legacy-draft'])), hot_reload: false, max_document_bytes: 65536, max_depth: 64 }
  },
  async open(catalog_key) {
    const result = parseItemSnapshot(await post('open', { schema_version: 1, catalog_key: key(catalog_key) }))
    if (result.catalog_key !== catalog_key) return invalid()
    return result
  },
  async readDraft(draft_id, draft_revision) {
    const result = parseDraft(await post('draft-read', { schema_version: 1, draft_id: id(draft_id), draft_revision: hash(draft_revision) }))
    if (result.draft_id !== draft_id || result.draft_revision !== draft_revision) return invalid()
    return result
  },
  async validate(catalog_key, document_json): Promise<ItemValidation> {
    const o = object(await post('validate', { schema_version: 1, catalog_key: key(catalog_key), document_json: text(document_json, 65536) }), ['valid', 'document_sha256', 'errors', 'warnings', 'fields'])
    const result = { valid: bool(o.valid), document_sha256: hash(o.document_sha256), errors: list(o.errors, 128).map(issue), warnings: list(o.warnings, 128).map(issue), fields: list(o.fields, 128).map(field) }
    if (result.valid !== (result.errors.length === 0)) return invalid()
    return result
  },
  async command(input) {
    const payload = validateItemCommand(input)
    let data: unknown
    try { data = (await api.post<unknown>(prefix + 'command', payload)).data } catch (e) {
      if (axios.isAxiosError(e) && e.response?.data && typeof e.response.data === 'object' && 'state' in e.response.data) data = e.response.data
      else return networkError(e)
    }
    const result = parseItemReceipt(data)
    if (result.operation_id !== payload.operation_id || result.catalog_key !== payload.catalog_key || result.action !== payload.action) return invalid()
    return result
  },
  async history(catalog_key, cursor = null): Promise<ItemHistory> {
    const o = object(await post('history', { schema_version: 1, catalog_key: key(catalog_key), limit: 20, cursor }), ['entries', 'next_cursor'])
    return { entries: list(o.entries, 20).map(v => {
      const e = object(v, ['history_id', 'sequence', 'committed_at_ms', 'actor_id', 'before', 'after'])
      return { history_id: id(e.history_id), sequence: integer(e.sequence), committed_at_ms: integer(e.committed_at_ms, true), actor_id: integer(e.actor_id), before: parseRevision(e.before), after: parseRevision(e.after) }
    }), next_cursor: nullable(o.next_cursor, v => text(v, 4096)) }
  },
  async readHistory(catalog_key, history_id): Promise<ItemHistoryDocument> {
    const o = object(await post('history-read', { schema_version: 1, catalog_key: key(catalog_key), history_id: id(history_id) }), ['catalog_key', 'history_id', 'document_json', 'revision'])
    if (o.catalog_key !== catalog_key || o.history_id !== history_id) return invalid()
    return { catalog_key, history_id, document_json: rawJson(o.document_json), revision: hash(o.revision) }
  },
  async receipt(operation_id) { const result = parseItemReceipt(await post('receipt', { schema_version: 1, operation_id: id(operation_id) })); if (result.operation_id !== operation_id) return invalid(); return result },
  async legacyDraft(catalog_key) {
    const o = object(await post('legacy-draft', { schema_version: 1, catalog_key: key(catalog_key) }), ['catalog_key', 'document_json'])
    if (o.catalog_key !== catalog_key) return invalid()
    return { catalog_key, document_json: rawJson(o.document_json) }
  },
}
