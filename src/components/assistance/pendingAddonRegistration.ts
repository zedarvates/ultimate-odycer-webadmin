export { webAdminSessionScope as registrationScope } from '../../utils/webAdminSessionScope'
import type { AddonManifestUpload } from './AddonManifestDialog'

export type ManifestIdentity = Pick<AddonManifestUpload, 'id' | 'version' | 'packageSha256'>

export interface SavedRegistration {
  manifest: ManifestIdentity
  acknowledged: boolean
  createdAt: number
  attempt: string
}

const storageKey = 'webadmin.addons.pending-registration.v1'
const lifetimeMs = 30 * 60 * 1000

export function readSavedRegistration(scope: string | null): SavedRegistration | undefined {
  if (!scope) return
  try {
    const raw = sessionStorage.getItem(storageKey)
    if (!raw) return
    const saved = JSON.parse(raw) as Partial<SavedRegistration> & { scope?: string }
    const manifest = saved?.manifest
    if (saved?.scope !== scope || typeof saved.createdAt !== 'number'
        || saved.createdAt > Date.now() || Date.now() - saved.createdAt >= lifetimeMs
        || typeof saved.attempt !== 'string' || typeof saved.acknowledged !== 'boolean'
        || typeof manifest?.id !== 'string' || !manifest.id.trim()
        || typeof manifest.version !== 'string' || !manifest.version.trim()
        || typeof manifest.packageSha256 !== 'string' || !/^[0-9a-f]{64}$/i.test(manifest.packageSha256)) return

    return { manifest, acknowledged: saved.acknowledged, createdAt: saved.createdAt, attempt: saved.attempt }
  } catch {
    return
  }
}

export function saveRegistration(scope: string | null, manifest: ManifestIdentity): SavedRegistration {
  const saved = { manifest, acknowledged: false, createdAt: Date.now(), attempt: Math.random().toString(36).slice(2) }
  if (scope) writeRegistration(scope, saved)
  return saved
}

export function updateSavedRegistration(scope: string | null, saved: SavedRegistration, acknowledged: boolean | null) {
  if (!scope || readSavedRegistration(scope)?.attempt !== saved.attempt) return
  try {
    if (acknowledged === null) sessionStorage.removeItem(storageKey)
    else writeRegistration(scope, { ...saved, acknowledged })
  } catch {
    // The live screen can still recover without browser storage.
  }
}

function writeRegistration(scope: string, saved: SavedRegistration) {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify({ ...saved, scope }))
  } catch {
    // Storage is optional.
  }
}
