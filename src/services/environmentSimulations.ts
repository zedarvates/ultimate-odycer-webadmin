import api from './api'

// Client contract only: no endpoint or runtime readiness is manufactured here.
export interface EnvironmentOptions {
  visual_enabled: boolean
  ttl_seconds: number
  max_changed_objects: number
  max_simulations: number
  max_checkpoints: number
  max_participants: number
}
export interface EnvironmentScope { world: number; zone: number; partition: string }
export interface EnvironmentZone extends EnvironmentScope { label: string; content_hash: string }
export interface EnvironmentPlayer extends EnvironmentScope { id: string; label: string }
export interface EnvironmentGroup extends EnvironmentScope { id: number; label: string }
export interface EnvironmentCatalog {
  schema_version: 1; boot_id: string; visual_ready: boolean; physical_ready: false; reason: string | null
  zones: EnvironmentZone[]; players: EnvironmentPlayer[]; groups: EnvironmentGroup[]
}
export interface EnvironmentConfig {
  schema_version: 1; revision: string; applied_revision: string
  options: EnvironmentOptions; active_options: EnvironmentOptions
}
export interface EnvironmentSimulation extends EnvironmentScope {
  id: string; content_hash: string; generation: string; revision: string
  status: 'running' | 'paused' | 'closing' | 'ended'
  participants: number; changed_objects: number; checkpoints: string[]
}
export interface EnvironmentPage { schema_version: 1; entries: EnvironmentSimulation[]; next_after_id: string | null }
export interface EnvironmentLoaded { catalog: EnvironmentCatalog; config: EnvironmentConfig; page: EnvironmentPage }
export type EnvironmentAudience = { kind: 'zone' | 'layer' | 'cohort' } |
  { kind: 'player'; character_id: string } | { kind: 'group'; group_id: number }
export type EnvironmentAdmission = 'live' | 'frozen_at_t' | 'explicit_only'
export interface EnvironmentStart extends EnvironmentScope {
  request_id: string; expected_revision: string; boot_id: string; content_hash: string
  mode: 'visual'; audience: EnvironmentAudience; admission: EnvironmentAdmission
  ttl_seconds: number; priority: number
}
export interface EnvironmentChange { request_id: string; expected_revision: string; options: EnvironmentOptions }
export type EnvironmentAction = 'pause' | 'resume' | 'checkpoint' | 'restore' | 'end'
export interface EnvironmentCommand {
  request_id: string; boot_id: string; simulation_id: string; expected_generation: string
  expected_revision: string; action: EnvironmentAction; checkpoint_id?: string
}
export type EnvironmentReceipt = { state: 'queued'; request_id: string } |
  { state: 'applied'; request_id: string; generation: string; revision: string } |
  { state: 'refused'; request_id: string; code: string }

const prefix = '/admin/environment-simulations'
const optionsKeys = ['visual_enabled', 'ttl_seconds', 'max_changed_objects', 'max_simulations', 'max_checkpoints', 'max_participants']
const scopeKeys = ['world', 'zone', 'partition']
type Obj = Record<string, unknown>
function object(value: unknown, required: string[], optional: string[] = []): Obj {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid environment object')
  const result = value as Obj
  if (required.some(key => !Object.hasOwn(result, key)) || Object.keys(result).some(key => !required.includes(key) && !optional.includes(key)))
    throw new Error('Invalid environment fields')
  return result
}
function text(value: unknown, max = 96): string {
  if (typeof value !== 'string' || !value.length || value.length > max) throw new Error('Invalid environment text')
  return value
}
function u64(value: unknown, positive = false): string {
  const result = text(value, 20)
  if (!/^(0|[1-9][0-9]*)$/.test(result) || BigInt(result) > 18446744073709551615n || (positive && result === '0'))
    throw new Error('Invalid uint64 identity')
  return result
}
function uint(value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) throw new Error('Invalid environment number')
  return value
}
function bool(value: unknown): boolean {
  if (typeof value !== 'boolean') throw new Error('Invalid environment boolean')
  return value
}
function values(value: unknown, max: number): unknown[] {
  if (!Array.isArray(value) || value.length > max) throw new Error('Invalid environment array')
  return value
}
function choice<T extends string>(value: unknown, allowed: readonly T[]): T {
  if (typeof value !== 'string' || !allowed.includes(value as T)) throw new Error('Invalid environment choice')
  return value as T
}
function hash(value: unknown): string {
  const result = text(value, 64)
  if (!/^[a-f0-9]{64}$/.test(result)) throw new Error('Invalid content hash')
  return result
}
function requestId(value: unknown): string {
  const result = text(value, 32)
  if (!/^[a-f0-9]{32}$/.test(result) || /^0+$/.test(result)) throw new Error('Invalid request identity')
  return result
}
function scope(raw: Obj): EnvironmentScope {
  return { world: uint(raw.world, 0, 9), zone: uint(raw.zone, 1, 4294967295), partition: u64(raw.partition) }
}
function schema(raw: Obj) { if (raw.schema_version !== 1) throw new Error('Unsupported environment schema') }
function unique<T>(items: T[], key: (item: T) => string): T[] {
  if (new Set(items.map(key)).size !== items.length) throw new Error('Duplicate environment identity')
  return items
}
export function parseEnvironmentOptions(value: unknown): EnvironmentOptions {
  const raw = object(value, optionsKeys)
  return { visual_enabled: bool(raw.visual_enabled), ttl_seconds: uint(raw.ttl_seconds, 1, 3600),
    max_changed_objects: uint(raw.max_changed_objects, 1, 256), max_simulations: uint(raw.max_simulations, 1, 16),
    max_checkpoints: uint(raw.max_checkpoints, 1, 4), max_participants: uint(raw.max_participants, 1, 64) }
}
export function parseEnvironmentCatalog(value: unknown): EnvironmentCatalog {
  const raw = object(value, ['schema_version', 'boot_id', 'visual_ready', 'physical_ready', 'reason', 'zones', 'players', 'groups'])
  schema(raw)
  if (raw.physical_ready !== false) throw new Error('Physical environment simulation is unsupported')
  const zones = values(raw.zones, 256).map(item => {
    const zone = object(item, [...scopeKeys, 'label', 'content_hash'])
    return { ...scope(zone), label: text(zone.label, 80), content_hash: hash(zone.content_hash) }
  })
  const players = values(raw.players, 256).map(item => {
    const player = object(item, [...scopeKeys, 'id', 'label'])
    return { ...scope(player), id: u64(player.id, true), label: text(player.label, 80) }
  })
  const groups = values(raw.groups, 128).map(item => {
    const group = object(item, [...scopeKeys, 'id', 'label'])
    return { ...scope(group), id: uint(group.id, 1, 4294967294), label: text(group.label, 80) }
  })
  return { schema_version: 1, boot_id: u64(raw.boot_id, true), visual_ready: bool(raw.visual_ready), physical_ready: false,
    reason: raw.reason === null ? null : text(raw.reason, 240),
    zones: unique(zones, zone => `${zone.world}:${zone.zone}:${zone.partition}`),
    players: unique(players, player => player.id), groups: unique(groups, group => String(group.id)) }
}
export function parseEnvironmentConfig(value: unknown): EnvironmentConfig {
  const raw = object(value, ['schema_version', 'revision', 'applied_revision', 'options', 'active_options'])
  schema(raw)
  const revision = u64(raw.revision), applied = u64(raw.applied_revision)
  if (BigInt(applied) > BigInt(revision)) throw new Error('Inconsistent environment revision')
  return { schema_version: 1, revision, applied_revision: applied, options: parseEnvironmentOptions(raw.options), active_options: parseEnvironmentOptions(raw.active_options) }
}
export function parseEnvironmentList(value: unknown): EnvironmentPage {
  const raw = object(value, ['schema_version', 'entries', 'next_after_id'])
  schema(raw)
  const entries = values(raw.entries, 32).map(item => {
    const entry = object(item, [...scopeKeys, 'id', 'content_hash', 'generation', 'revision', 'status', 'participants', 'changed_objects', 'checkpoints'])
    return { ...scope(entry), id: u64(entry.id, true), content_hash: hash(entry.content_hash), generation: u64(entry.generation, true), revision: u64(entry.revision),
      status: choice(entry.status, ['running', 'paused', 'closing', 'ended'] as const), participants: uint(entry.participants, 0, 64),
      changed_objects: uint(entry.changed_objects, 0, 256), checkpoints: unique(values(entry.checkpoints, 4).map(id => u64(id)), id => id) }
  })
  return { schema_version: 1, entries: unique(entries, entry => entry.id), next_after_id: raw.next_after_id === null ? null : u64(raw.next_after_id, true) }
}
function receipt(value: unknown, expected: string): EnvironmentReceipt {
  const state = (value as Obj | null)?.state
  const fields = state === 'queued' ? ['state', 'request_id'] : state === 'applied'
    ? ['state', 'request_id', 'generation', 'revision'] : ['state', 'request_id', 'code']
  const raw = object(value, fields)
  if (requestId(raw.request_id) !== expected) throw new Error('Environment request identity mismatch')
  if (raw.state === 'queued') return { state: 'queued', request_id: expected }
  if (raw.state === 'applied') return { state: 'applied', request_id: expected, generation: u64(raw.generation), revision: u64(raw.revision) }
  if (raw.state === 'refused') return { state: 'refused', request_id: expected, code: text(raw.code, 96) }
  throw new Error('Invalid environment command status')
}
function change(value: EnvironmentChange): EnvironmentChange {
  const raw = object(value, ['request_id', 'expected_revision', 'options'])
  return { request_id: requestId(raw.request_id), expected_revision: u64(raw.expected_revision), options: parseEnvironmentOptions(raw.options) }
}
function start(value: EnvironmentStart): EnvironmentStart {
  const raw = object(value, [...scopeKeys, 'request_id', 'expected_revision', 'boot_id', 'content_hash', 'mode', 'audience', 'admission', 'ttl_seconds', 'priority'])
  if (raw.mode !== 'visual') throw new Error('Only visual environment simulation is supported')
  const kind = (raw.audience as Obj | null)?.kind
  const audienceRaw = object(raw.audience, kind === 'player' ? ['kind', 'character_id'] : kind === 'group' ? ['kind', 'group_id'] : ['kind'])
  let audience: EnvironmentAudience
  if (kind === 'player') audience = { kind: 'player', character_id: u64(audienceRaw.character_id, true) }
  else if (kind === 'group') audience = { kind: 'group', group_id: uint(audienceRaw.group_id, 1, 4294967294) }
  else audience = { kind: choice(kind, ['zone', 'layer', 'cohort'] as const) }
  const admission = choice(raw.admission, ['live', 'frozen_at_t', 'explicit_only'] as const)
  if (audience.kind === 'cohort' && admission === 'live') throw new Error('A frozen cohort cannot admit automatic arrivals')
  return { ...scope(raw), request_id: requestId(raw.request_id), expected_revision: u64(raw.expected_revision), boot_id: u64(raw.boot_id, true),
    content_hash: hash(raw.content_hash), mode: 'visual', audience, admission, ttl_seconds: uint(raw.ttl_seconds, 1, 3600), priority: uint(raw.priority, 0, 65535) }
}
function command(value: EnvironmentCommand): EnvironmentCommand {
  const raw = object(value, ['request_id', 'boot_id', 'simulation_id', 'expected_generation', 'expected_revision', 'action'], ['checkpoint_id'])
  const action = choice(raw.action, ['pause', 'resume', 'checkpoint', 'restore', 'end'] as const)
  if ((action === 'restore') !== Object.hasOwn(raw, 'checkpoint_id')) throw new Error('Invalid checkpoint command')
  return { request_id: requestId(raw.request_id), boot_id: u64(raw.boot_id, true), simulation_id: u64(raw.simulation_id, true),
    expected_generation: u64(raw.expected_generation, true), expected_revision: u64(raw.expected_revision), action,
    ...(action === 'restore' ? { checkpoint_id: u64(raw.checkpoint_id) } : {}) }
}
export const environmentSimulations = {
  async load(): Promise<EnvironmentLoaded> {
    const [catalog, config, page] = await Promise.all([api.get<unknown>(`${prefix}/catalog`), api.get<unknown>(`${prefix}/config`), this.list()])
    return { catalog: parseEnvironmentCatalog(catalog.data), config: parseEnvironmentConfig(config.data), page }
  },
  async list(after?: string): Promise<EnvironmentPage> {
    const cursor = after === undefined ? '' : `after_id=${u64(after, true)}&`
    return parseEnvironmentList((await api.get<unknown>(`${prefix}/list?${cursor}limit=32`)).data)
  },
  async validate(expected_revision: string, options: EnvironmentOptions) {
    const data = (await api.post<unknown>(`${prefix}/validate`, { expected_revision: u64(expected_revision), options: parseEnvironmentOptions(options) })).data
    const raw = object(data, ['valid', 'revision_matches'])
    return { valid: bool(raw.valid), revision_matches: bool(raw.revision_matches) }
  },
  // Existing transport flag prevents automatic auth-refresh replay of mutations.
  async save(value: EnvironmentChange) { const payload = change(value); return receipt((await api.post<unknown>(`${prefix}/config`, payload, { _retry: true })).data, payload.request_id) },
  async start(value: EnvironmentStart) { const payload = start(value); return receipt((await api.post<unknown>(`${prefix}/start`, payload, { _retry: true })).data, payload.request_id) },
  async command(value: EnvironmentCommand) { const payload = command(value); return receipt((await api.post<unknown>(`${prefix}/command`, payload, { _retry: true })).data, payload.request_id) },
  async status(id: string) { const expected = requestId(id); return receipt((await api.get<unknown>(`${prefix}/requests/${expected}`)).data, expected) },
}
