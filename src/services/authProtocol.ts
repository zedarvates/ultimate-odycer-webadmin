import type { LoginResponse, User, UserRole } from '../types/api'
import { USER_ROLES } from '../types/api'
import { decodeJWT } from '../utils/jwt'

export const AUTH_SESSION_EXPIRED_EVENT = 'uo:auth-session-expired'
export const MFA_MAX_AGE_MS = 5 * 60 * 1000
export const AUTH_FLOW_CANCELLED = 'AUTH_FLOW_CANCELLED'
export interface MfaChallenge { token: string; expiresAt: number; id: number; username: string }
type Identity = Pick<User, 'id' | 'username'>
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const role = (value: unknown): value is UserRole => typeof value === 'string' && Object.values(USER_ROLES).includes(value as UserRole)

function tokenIdentity(token: unknown) {
  if (typeof token !== 'string' || !token) return null
  const payload = decodeJWT(token)
  if (!payload || !Number.isSafeInteger(payload.exp) || payload.exp <= Date.now() / 1000
    || !payload.username.trim() || !Number.isSafeInteger(Number(payload.sub)) || Number(payload.sub) <= 0) return null
  return { id: Number(payload.sub), username: payload.username, role: payload.role, expiresAt: payload.exp * 1000 }
}

// Parsing claims is not signature verification. These readers only accept a
// server response or prepare the real server-side refresh gate on startup.
export function readTokenUser(token: unknown): User | null {
  const user = tokenIdentity(token)
  if (!user) return null
  if (user.role === 'password_change_required') {
    return {
      id: user.id,
      username: user.username,
      role: USER_ROLES.ADMIN,
      password_change_required: true,
    }
  }
  return role(user.role) ? { id: user.id, username: user.username, role: user.role } : null
}

export function requirePendingMfaToken(token: unknown): void {
  const identity = tokenIdentity(token)
  if (!identity || identity.role !== 'mfa_pending') throw new Error('Autorisation temporaire de double authentification invalide.')
}

export function readMfaChallenge(value: unknown): MfaChallenge {
  if (!record(value) || value.mfa_required !== true || !record(value.user)
    || (value.success !== undefined && value.success !== true)) throw new Error('Challenge de double authentification invalide.')
  const identity = tokenIdentity(value.token)
  if (!identity || identity.role !== 'mfa_pending' || value.user.role !== 'mfa_pending'
    || value.user.id !== identity.id || value.user.username !== identity.username) throw new Error('Challenge de double authentification invalide.')
  return { token: value.token as string, id: identity.id, username: identity.username,
    expiresAt: Math.min(identity.expiresAt, Date.now() + MFA_MAX_AGE_MS) }
}

export function readSessionResponse(value: unknown, requireUser = false, expected?: Identity): LoginResponse & { user: User } {
  if (!record(value) || (value.mfa_required !== undefined && value.mfa_required !== false)
    || (value.success !== undefined && value.success !== true)) throw new Error('Réponse d’authentification incomplète.')
  const user = readTokenUser(value.token)
  if (!user || (expected && (user.id !== expected.id || user.username !== expected.username))) throw new Error('Identité de session invalide.')
  if (value.password_change_required !== undefined && typeof value.password_change_required !== 'boolean') {
    throw new Error('Réponse de changement de mot de passe invalide.')
  }
  if (Boolean(value.password_change_required) !== Boolean(user.password_change_required)) {
    throw new Error('Réponse de changement de mot de passe incohérente.')
  }
  if (value.user !== undefined) {
    if (!record(value.user) || value.user.id !== user.id || value.user.username !== user.username || value.user.role !== user.role) throw new Error('Identité de session incohérente.')
  } else if (requireUser) throw new Error('Identité serveur absente.')
  if (value.refresh_token !== undefined && (typeof value.refresh_token !== 'string' || !value.refresh_token)) throw new Error('Réponse d’authentification invalide.')
  return {
    token: value.token as string,
    user,
    ...(typeof value.refresh_token === 'string' ? { refresh_token: value.refresh_token } : {}),
    ...(value.password_change_required === true ? { password_change_required: true } : {}),
  }
}

export function normalizedSecondFactor(code: string): string {
  const normalized = code.trim().toUpperCase()
  if (!/^\d{6}$/.test(normalized) && !/^OD-[0-9A-F]{4}-[0-9A-F]{4}$/.test(normalized)) throw new Error('Saisissez un code à six chiffres ou un code de secours OD-XXXX-XXXX.')
  return normalized
}

export function requestBearer(headers: unknown): string | null {
  if (!record(headers)) return null
  const value = typeof headers.get === 'function'
    ? (headers.get as (name: string) => unknown).call(headers, 'Authorization')
    : headers.Authorization ?? headers.authorization
  return typeof value === 'string' ? /^Bearer\s+(.+)$/i.exec(value)?.[1] ?? null : null
}
