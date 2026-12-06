import type { AuditLogEntry, Player } from '../types/api'

type Row = Record<string, unknown>
function object(value: unknown): Row {
  if (!value || typeof value !== 'object' || Array.isArray(value) || 'error' in value) throw new Error('Réponse du serveur incompatible.')
  return value as Row
}
const text = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0
const integer = (value: unknown, min = 0): value is number => Number.isSafeInteger(value) && (value as number) >= min
const stamp = (value: unknown): value is string => text(value) && Number.isFinite(Date.parse(value))

export function requireAccountId(id: number): void {
  if (!integer(id, 1)) throw new Error('ID de joueur valide requis.')
}

export function readAccount(value: unknown, expectedId: number): Player {
  requireAccountId(expectedId)
  const row = object(value), username = text(row.username) ? row.username : row.name
  if (row.id !== expectedId || !text(username) || !integer(row.level)) throw new Error('Identité du compte incompatible avec la sélection.')
  const player = { ...row, id: expectedId, username, level: row.level } as Player
  delete player.is_online
  if (typeof row.is_online === 'boolean') player.is_online = row.is_online
  else if (typeof row.online === 'boolean') player.is_online = row.online
  else if (row.status === 'online' || row.status === 'offline') player.is_online = row.status === 'online'
  return player
}

export interface Sanction { id: number; timestamp: string; action: string; details: string }
export function readSanctionHistory(value: unknown): { sanctions: Sanction[] } {
  const data = object(value)
  if (!Array.isArray(data.sanctions)) throw new Error('Historique des sanctions incompatible.')
  return { sanctions: data.sanctions.map(value => {
    const row = object(value)
    if (!integer(row.id, 1) || !stamp(row.timestamp) || !text(row.action) || !['ban', 'unban', 'mute', 'unmute', 'kick'].includes(row.action) || typeof row.details !== 'string') throw new Error('Sanction incompatible avec ce module.')
    return { id: row.id, timestamp: row.timestamp, action: row.action, details: row.details }
  }) }
}

export function readDeletionState(value: unknown, accountId: number) {
  requireAccountId(accountId)
  const data = object(value)
  if (data.user_id !== accountId || typeof data.deletion_status !== 'string' || !['none', 'pending', 'completed', 'cancelled'].includes(data.deletion_status)) throw new Error('Statut RGPD incompatible avec ce compte.')
  if (data.deletion_status === 'none') return { user_id: accountId, deletion_status: 'none' }
  if (!text(data.request_id) || !integer(data.grace_period_ends, 1) || !Number.isFinite(new Date(data.grace_period_ends * 1000).getTime())) throw new Error('Demande RGPD incomplète.')
  return { user_id: accountId, deletion_status: data.deletion_status, request_id: data.request_id, grace_period_ends: data.grace_period_ends }
}

export function readAuditPage(value: unknown, actorId?: string, startDate?: string, endDate?: string): { logs: AuditLogEntry[]; total: number } {
  const data = object(value)
  if (!Array.isArray(data.logs) || !integer(data.total) || data.total < data.logs.length) throw new Error('Historique d’audit incompatible.')
  const start = startDate ? Date.parse(startDate) : -Infinity, end = endDate ? Date.parse(endDate) : Infinity
  if (Number.isNaN(start) || Number.isNaN(end) || start > end) throw new Error('Période d’audit invalide.')
  const logs = data.logs.map(value => {
    const row = object(value)
    if (!integer(row.id, 1) || !stamp(row.timestamp) || !text(row.event_type) || !text(row.user_id) || typeof row.description !== 'string' || (actorId && row.user_id !== actorId)) throw new Error('Événement d’audit incompatible avec le compte demandé.')
    const entry: AuditLogEntry = { id: row.id, timestamp: row.timestamp, event_type: row.event_type, user_id: row.user_id, description: row.description }
    for (const key of ['ip_address', 'user_agent', 'resource_type', 'resource_id'] as const) {
      if (row[key] != null && typeof row[key] !== 'string') throw new Error('Métadonnées d’audit incompatibles.')
      if (typeof row[key] === 'string') entry[key] = row[key]
    }
    return entry
  }).filter(entry => Date.parse(entry.timestamp) >= start && Date.parse(entry.timestamp) <= end)
  return { logs, total: startDate || endDate ? logs.length : data.total }
}
