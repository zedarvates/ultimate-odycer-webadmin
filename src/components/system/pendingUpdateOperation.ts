import { webAdminSessionScope } from '../../utils/webAdminSessionScope'

export interface TrackedOperation {
  action: 'install' | 'rollback'
  previousActivation: string | null
  attempt: string
  createdAt: number
  verification?: { reason: 'response_lost' | 'server_busy'; until: number }
}

interface StoredOperation {
  scope: string
  operation: TrackedOperation
  acknowledged: boolean
}

export const unconfirmedRequestWindow = 15_000
const lifetime = 30 * 60 * 1000
const storageKey = 'webadmin.update.pending-operation.v1'

function readStored(scope: string): StoredOperation | undefined {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null') as StoredOperation | null
    const op = saved?.operation
    const now = Date.now()
    if (saved?.scope !== scope || !op || typeof saved.acknowledged !== 'boolean'
        || (op.action !== 'install' && op.action !== 'rollback')
        || typeof op.attempt !== 'string' || !op.attempt
        || !Number.isFinite(op.createdAt) || op.createdAt > now || now - op.createdAt >= lifetime
        || (op.previousActivation !== null && typeof op.previousActivation !== 'string')
        || (op.verification && (
          (op.verification.reason !== 'response_lost' && op.verification.reason !== 'server_busy')
          || !Number.isFinite(op.verification.until) || op.verification.until < op.createdAt
          || op.verification.until > op.createdAt + lifetime
        ))) return
    return saved
  } catch {
    return
  }
}

function writeStored(saved: StoredOperation) {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(saved))
  } catch {
    // The current page still tracks the request when browser storage is unavailable.
  }
}

export function readPendingUpdate(): TrackedOperation | null {
  const scope = webAdminSessionScope()
  const saved = scope ? readStored(scope) : undefined
  if (!saved) return null
  const { operation, acknowledged } = saved
  return acknowledged || operation.verification ? operation : {
    ...operation,
    verification: { reason: 'response_lost', until: operation.createdAt + unconfirmedRequestWindow },
  }
}

export function beginPendingUpdate(scope: string | null, action: TrackedOperation['action'], previousActivation: string | null) {
  const operation = { action, previousActivation, createdAt: Date.now(), attempt: Math.random().toString(36).slice(2) }
  if (scope) writeStored({ scope, operation, acknowledged: false })
  return operation
}

export function updatePendingUpdate(scope: string | null, operation: TrackedOperation, acknowledged: boolean | null) {
  if (!scope || readStored(scope)?.operation.attempt !== operation.attempt) return
  if (acknowledged !== null) {
    writeStored({ scope, operation, acknowledged })
    return
  }
  try {
    sessionStorage.removeItem(storageKey)
  } catch {
    // Storage is optional.
  }
}
