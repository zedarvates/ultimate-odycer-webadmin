import type { PackageTarget } from './pendingAddonPackage'

export type TransitionReadback = PackageTarget & { version: string; action: 'enable' | 'disable' }
export type LifecycleResult = TransitionReadback | { addonId: string; action: 'remove' }
export type LifecycleReadback = LifecycleResult & { createdAt: number; attempt: string }

const storageKey = 'webadmin.addons.pending-lifecycle.v1'
const lifetimeMs = 30 * 60 * 1000

function decodeReadback(value: unknown): LifecycleReadback | undefined {
  if (!value || typeof value !== 'object') return
  const saved = value as Partial<LifecycleReadback>
  const { addonId, action, createdAt, attempt } = saved
  const now = Date.now()
  if (typeof addonId !== 'string' || !addonId.startsWith('addon_')
      || typeof createdAt !== 'number' || !Number.isFinite(createdAt) || createdAt > now || now - createdAt >= lifetimeMs
      || typeof attempt !== 'string' || !attempt) return

  if (action === 'remove') return { addonId, action, createdAt, attempt }
  if (action !== 'enable' && action !== 'disable') return
  const { version, packageSha256 } = saved
  if (typeof version !== 'string' || !version.trim()
      || typeof packageSha256 !== 'string'
      || (packageSha256 !== '—' && packageSha256 !== '' && !/^[0-9a-f]{64}$/i.test(packageSha256))) return
  return { addonId, action, version, packageSha256, createdAt, attempt }
}

export function readLifecycleReadbacks(scope: string | null): LifecycleReadback[] {
  if (!scope) return []
  try {
    const raw = sessionStorage.getItem(storageKey)
    if (!raw) return []
    const saved = JSON.parse(raw) as { scope?: string; readbacks?: unknown } | null
    if (saved?.scope !== scope || !Array.isArray(saved.readbacks)) return []
    return saved.readbacks.flatMap(value => {
      const readback = decodeReadback(value)
      return readback ? [readback] : []
    })
  } catch {
    return []
  }
}

export function saveLifecycleReadback(scope: string | null, result: LifecycleResult): LifecycleReadback {
  const saved = { ...result, createdAt: Date.now(), attempt: Math.random().toString(36).slice(2) }
  if (scope) writeLifecycleReadbacks(scope, [saved, ...readLifecycleReadbacks(scope).filter(entry => entry.addonId !== saved.addonId)])
  return saved
}

export function clearLifecycleReadback(scope: string | null, readback: LifecycleReadback) {
  if (!scope) return
  const previous = readLifecycleReadbacks(scope)
  const remaining = previous.filter(({ attempt }) => attempt !== readback.attempt)
  if (remaining.length !== previous.length) writeLifecycleReadbacks(scope, remaining)
}

function writeLifecycleReadbacks(scope: string, readbacks: LifecycleReadback[]) {
  try {
    if (readbacks.length) sessionStorage.setItem(storageKey, JSON.stringify({ scope, readbacks }))
    else sessionStorage.removeItem(storageKey)
  } catch {
    // The operator can still check the result while the page is open.
  }
}
