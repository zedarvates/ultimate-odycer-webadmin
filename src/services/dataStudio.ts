import api from './api'
import type { Authority, Catalog, Cell, DataStudioService, Field, Page, Pane, ReadRequest, Resource } from '../types/dataStudio'

type Obj = Record<string, unknown>
const byteLength = (s: string) => new TextEncoder().encode(s).length
function fail(): never { throw new Error('Données de l’atelier invalides') }
function object(v: unknown, required: string[], optional: string[] = []): Obj {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return fail()
  const o = v as Obj
  if (required.some(k => !Object.hasOwn(o, k)) || Object.keys(o).some(k => !required.includes(k) && !optional.includes(k))) return fail()
  return o
}
function text(v: unknown, max = 192, empty = false): string {
  if (typeof v !== 'string' || (!empty && !v.length) || byteLength(v) > max || v.includes('\0')) return fail()
  return v
}
function bool(v: unknown): boolean { return typeof v === 'boolean' ? v : fail() }
function uint(v: unknown, max: number): number { return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max ? v : fail() }
function list(v: unknown, max: number): unknown[] { return Array.isArray(v) && v.length <= max ? v : fail() }
function choice<T extends string>(v: unknown, choices: readonly T[]): T { return typeof v === 'string' && choices.includes(v as T) ? v as T : fail() }
function hash(v: unknown): string { return typeof v === 'string' && /^[a-f0-9]{64}$/.test(v) ? v : fail() }
function nullableText(v: unknown, max: number) { return v === null ? null : text(v, max) }
const authorities = ['canonical_file', 'persisted_snapshot', 'owner_snapshot'] as const
const cellTypes = ['text', 'int64', 'uint64', 'decimal', 'timestamp', 'json', 'bool', 'null', 'unsupported'] as const

export function parseCell(value: unknown): Cell {
  const raw = object(value, ['type', 'value'], ['reason'])
  const type = choice(raw.type, cellTypes)
  if (type === 'unsupported') {
    if (raw.value !== null) return fail()
    return { type, value: null, reason: text(raw.reason, 192) }
  }
  if (Object.hasOwn(raw, 'reason')) return fail()
  if (type === 'null') { if (raw.value !== null) return fail(); return { type, value: null } }
  if (type === 'bool') return { type, value: bool(raw.value) }
  const s = text(raw.value, 65536, true)
  if (type === 'uint64' || type === 'int64') {
    if (!/^(0|[1-9][0-9]*|-[1-9][0-9]*)$/.test(s) || s.length > 20) return fail()
    const n = BigInt(s)
    if (type === 'uint64' ? n < 0n || n > 18446744073709551615n : n < -9223372036854775808n || n > 9223372036854775807n) return fail()
  }
  if (type === 'decimal' && !/^-?(0|[1-9][0-9]*)(\.[0-9]+)?$/.test(s)) return fail()
  return { type, value: s }
}
function field(value: unknown): Field {
  const o = object(value, ['id', 'label', 'type', 'nullable', 'key_order'])
  return { id: text(o.id), label: text(o.label), type: choice(o.type, cellTypes), nullable: bool(o.nullable), key_order: o.key_order === null ? null : uint(o.key_order, 127) }
}
function resource(value: unknown): Resource {
  const o = object(value, ['id', 'pane', 'label', 'available', 'unavailable_reason', 'authority', 'schema_hash', 'writable', 'pageable', 'fields'])
  if (o.writable !== false) return fail()
  const fields = list(o.fields, 128).map(field)
  if (new Set(fields.map(f => f.id)).size !== fields.length) return fail()
  const available = bool(o.available)
  const unavailable_reason = nullableText(o.unavailable_reason, 192)
  if (available ? unavailable_reason !== null : unavailable_reason === null) return fail()
  return { id: text(o.id), pane: choice<Pane>(o.pane, ['content', 'players', 'database']), label: text(o.label), available, unavailable_reason,
    authority: choice<Authority>(o.authority, authorities), schema_hash: hash(o.schema_hash), writable: false, pageable: bool(o.pageable), fields }
}
export function parseCatalog(value: unknown): Catalog {
  const o = object(value, ['schema_version', 'resources'])
  if (o.schema_version !== 1) return fail()
  const resources = list(o.resources, 256).map(resource)
  if (new Set(resources.map(r => r.id)).size !== resources.length) return fail()
  return { schema_version: 1, resources }
}
export function validateReadRequest(value: unknown): ReadRequest {
  const o = object(value, ['schema_version', 'resource_id', 'limit', 'cursor', 'filters'])
  if (o.schema_version !== 1 || o.limit === 0) return fail()
  const result: ReadRequest = { schema_version: 1, resource_id: text(o.resource_id), limit: uint(o.limit, 100), cursor: nullableText(o.cursor, 4096),
    filters: list(o.filters, 16).map(v => {
      const f = object(v, ['field', 'op', 'value'])
      const op = choice<'eq' | 'is_null'>(f.op, ['eq', 'is_null'])
      const cell = parseCell(f.value)
      if (cell.type === 'unsupported' || (op === 'is_null' ? cell.type !== 'null' : cell.type === 'null')) return fail()
      return { field: text(f.field), op, value: cell }
    }) }
  if (byteLength(JSON.stringify(result)) > 16384) return fail()
  return result
}
export function parsePage(value: unknown): Page {
  const o = object(value, ['schema_version', 'resource_id', 'schema_hash', 'authority', 'rows', 'next_cursor', 'truncated'])
  if (o.schema_version !== 1 || byteLength(JSON.stringify(value)) > 524288) return fail()
  const rows = list(o.rows, 100).map(v => {
    const r = object(v, ['key', 'revision', 'cells'])
    const cells = r.cells
    if (!cells || typeof cells !== 'object' || Array.isArray(cells) || Object.keys(cells).length > 128) return fail()
    const key = r.key
    if (key !== null && (typeof key !== 'object' || Array.isArray(key) || Object.keys(key).length > 128)) return fail()
    return { key: key === null ? null : Object.fromEntries(Object.entries(key as Obj).map(([k, val]) => [text(k), text(val, 65536)])),
      revision: nullableText(r.revision, 128), cells: Object.fromEntries(Object.entries(cells).map(([k, cell]) => [text(k), parseCell(cell)])) }
  })
  return { schema_version: 1, resource_id: text(o.resource_id), schema_hash: hash(o.schema_hash), authority: choice(o.authority, authorities), rows,
    next_cursor: nullableText(o.next_cursor, 4096), truncated: bool(o.truncated) }
}
export const dataStudioService: DataStudioService = {
  async catalog() { return parseCatalog((await api.get<unknown>('/admin/data-studio/catalog')).data) },
  async read(request) {
    const payload = validateReadRequest(request)
    const page = parsePage((await api.post<unknown>('/admin/data-studio/read', payload)).data)
    if (page.resource_id !== payload.resource_id) throw new Error('Ressource incohérente')
    return page
  },
}
