import { isAxiosError } from 'axios'

// Reuse the key previously used by the update screen.
const storageKey = (area: 'update' | 'addons') => 'webadmin.' + area + '.rate-limit.v1'
const fallbackDelay = 60_000
const minimumDelay = 1_000

export function webAdminRetryDeadline(error: unknown): number | undefined {
  if (!isAxiosError(error) || error.response?.status !== 429) return
  const now = Date.now()
  const header = error.response.headers?.['retry-after']
  if (typeof header === 'string') {
    const value = header.trim()
    const deadline = /^\d+$/.test(value) ? now + Number(value) * 1_000 : Date.parse(value)
    if (Number.isSafeInteger(deadline)) return Math.max(now + minimumDelay, deadline)
  }
  return now + fallbackDelay
}

export function readWebAdminRateLimit(scope: string | null, area: 'update' | 'addons' = 'update'): number | null {
  if (!scope) return null
  try {
    const saved: { scope?: unknown; until?: unknown } | null = JSON.parse(sessionStorage.getItem(storageKey(area)) ?? 'null')
    return saved?.scope === scope && typeof saved.until === 'number' && Number.isSafeInteger(saved.until)
      ? saved.until
      : null
  } catch {
    return null
  }
}

export function saveWebAdminRateLimit(scope: string | null, until: number | null, area: 'update' | 'addons' = 'update') {
  if (!scope) return
  try {
    if (until !== null) {
      sessionStorage.setItem(storageKey(area), JSON.stringify({ scope, until }))
    } else if (readWebAdminRateLimit(scope, area) !== null) {
      sessionStorage.removeItem(storageKey(area))
    }
  } catch {
    // The current page still respects the deadline without browser storage.
  }
}

