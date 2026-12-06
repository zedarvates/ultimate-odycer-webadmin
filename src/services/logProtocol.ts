import type { LogEntry } from '../types/api'

// Native logs carry their own time. Never substitute the browser clock.
export function normalizeLogEntry(raw: unknown, sourceTimestamp?: number): LogEntry | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const entry = raw as Record<string, unknown>
  const message = typeof entry.message === 'string' ? entry.message : entry.text
  const levels: Record<string, LogEntry['level']> = {
    debug: 'debug', info: 'info', warn: 'warning', warning: 'warning', err: 'error', error: 'error', critical: 'critical',
  }
  const name = typeof entry.level === 'string' ? entry.level.toLowerCase() : ''
  const level = Object.prototype.hasOwnProperty.call(levels, name) ? levels[name] : undefined
  const time = entry.timestamp ?? sourceTimestamp
  const ms = typeof time === 'number' ? (time < 1e11 ? time * 1000 : time) : typeof time === 'string' ? Date.parse(time) : NaN
  if (typeof message !== 'string' || !level || !Number.isFinite(ms) || ms <= 0 || !Number.isFinite(new Date(ms).getTime())) return null
  return { timestamp: new Date(ms).toISOString(), level, message, source: typeof entry.source === 'string' ? entry.source : 'server' }
}

export interface LogPageFilters {
  limit?: number; offset?: number; level?: string; source?: string; startDate?: string; endDate?: string; search?: string
}

export function readLogPage(raw: unknown, filters: LogPageFilters = {}): { logs: LogEntry[]; total: number } {
  if (!raw || typeof raw !== 'object' || !Array.isArray((raw as { logs?: unknown }).logs)) throw new Error('Les logs du serveur sont indisponibles.')
  const entries = (raw as { logs: unknown[] }).logs.map(value => normalizeLogEntry(value))
  if (entries.some(entry => entry === null)) throw new Error('Le format des logs du serveur est invalide.')
  const offset = filters.offset ?? 0, limit = filters.limit ?? 50
  const start = filters.startDate ? Date.parse(filters.startDate) : -Infinity
  const end = filters.endDate ? Date.parse(filters.endDate) : Infinity
  if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 1000 || Number.isNaN(start) || Number.isNaN(end) || start > end) throw new Error('Filtres de logs invalides.')
  const logs = entries.filter((entry): entry is LogEntry => entry !== null).filter(entry =>
    (!filters.level || entry.level === filters.level) && (!filters.source || entry.source === filters.source) &&
    (!filters.search || entry.message.toLowerCase().includes(filters.search.toLowerCase())) &&
    Date.parse(entry.timestamp) >= start && Date.parse(entry.timestamp) <= end,
  ).sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
    .map((entry, index) => ({ ...entry, id: `history-${entry.timestamp}-${index}` }))
  return { logs: logs.slice(offset, offset + limit), total: logs.length }
}

export function summarizeObservedLogs(logs: readonly LogEntry[]) {
  const minutes = new Map<number, { name: string; errors: number; warnings: number }>()
  const sources = new Map<string, number>(), errors = new Map<string, number>()
  let warnings = 0, errorCount = 0
  for (const log of logs) {
    const bucket = Math.floor(Date.parse(log.timestamp) / 60000) * 60000
    if (!Number.isFinite(bucket)) continue
    const point = minutes.get(bucket) ?? { name: new Date(bucket).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), errors: 0, warnings: 0 }
    if (log.level === 'error' || log.level === 'critical') { point.errors++; errorCount++; errors.set(log.message, (errors.get(log.message) ?? 0) + 1) }
    if (log.level === 'warning') { point.warnings++; warnings++ }
    minutes.set(bucket, point)
    const source = log.source || 'server'; sources.set(source, (sources.get(source) ?? 0) + 1)
  }
  return {
    total: logs.length, warnings, errors: errorCount,
    byMinute: [...minutes].sort(([a], [b]) => a - b).map(([, value]) => value),
    bySource: [...sources].map(([name, value]) => ({ name, value })),
    recurring: [...errors].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([msg, count]) => ({ msg, count })),
  }
}
