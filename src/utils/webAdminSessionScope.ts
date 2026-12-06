import { API_CONFIG } from '../config/api.config'
import { serverHeaders } from '../config/serverConnection'
import { decodeJWT } from './jwt'

export function webAdminSessionScope(): string | null {
  try {
    const token = sessionStorage.getItem('auth_token')
    const user = token && decodeJWT(token)
    if (!user) return null
    // The scope distinguishes accounts and server targets, including the relay target.
    return JSON.stringify([API_CONFIG.BASE_URL, serverHeaders()['X-WebAdmin-Target'], user.sub, user.username])
  } catch {
    return null
  }
}
