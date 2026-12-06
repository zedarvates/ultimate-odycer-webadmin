export interface PackageTarget {
  addonId: string
  packageSha256: string
}

export interface PackageAttempt extends PackageTarget {
  createdAt: number
  attempt: string
}

const storageKey = 'webadmin.addons.pending-package.v1'
const lifetimeMs = 30 * 60 * 1000

function isPackageAttempt(value: unknown): value is PackageAttempt {
  if (!value || typeof value !== 'object') return false
  const { addonId, packageSha256, createdAt, attempt } = value as Partial<PackageAttempt>
  const now = Date.now()
  return typeof addonId === 'string' && addonId.startsWith('addon_')
    && typeof packageSha256 === 'string' && /^[0-9a-f]{64}$/i.test(packageSha256)
    && typeof createdAt === 'number' && Number.isFinite(createdAt) && createdAt <= now && now - createdAt < lifetimeMs
    && typeof attempt === 'string' && attempt.length > 0
}

export function readPackageAttempts(scope: string | null): PackageAttempt[] {
  if (!scope) return []
  try {
    const raw = sessionStorage.getItem(storageKey)
    const saved = raw ? JSON.parse(raw) as { scope?: string; attempts?: unknown } : undefined
    return saved?.scope === scope && Array.isArray(saved.attempts) ? saved.attempts.filter(isPackageAttempt) : []
  } catch {
    return []
  }
}

export function savePackageAttempt(scope: string | null, { addonId, packageSha256 }: PackageTarget): PackageAttempt {
  const saved = { addonId, packageSha256, createdAt: Date.now(), attempt: Math.random().toString(36).slice(2) }
  if (scope) writePackageAttempts(scope, [saved, ...readPackageAttempts(scope).filter((entry) => entry.addonId !== addonId)])
  return saved
}

export function clearPackageAttempt(scope: string | null, { attempt }: PackageAttempt) {
  if (!scope) return
  const previous = readPackageAttempts(scope)
  const remaining = previous.filter((entry) => entry.attempt !== attempt)
  if (remaining.length !== previous.length) writePackageAttempts(scope, remaining)
}

function writePackageAttempts(scope: string, attempts: PackageAttempt[]) {
  try {
    if (attempts.length) sessionStorage.setItem(storageKey, JSON.stringify({ scope, attempts }))
    else sessionStorage.removeItem(storageKey)
  } catch {
    // Admission verification remains available on the live screen.
  }
}
