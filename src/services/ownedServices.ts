import { apiService } from './api'

export const SERVICE_IDS = ['game', 'login', 'webadmin'] as const
export type ServiceId = typeof SERVICE_IDS[number]
export type ServiceAction = 'start' | 'stop' | 'restart'
export type JobStatus = 'queued' | 'draining' | 'starting' | 'completed' | 'blocked_shutdown' | 'failed'
export interface ServiceState { id: ServiceId; state: 'running' | 'stopped'; generation: number }
export interface ServiceJob { request_id: string; service: ServiceId; action: ServiceAction; actor_id: number; status: JobStatus }
export interface OwnedState { available: true; instance: string; closing: boolean; services: ServiceState[]; jobs: ServiceJob[] }
export type ServiceSnapshot = OwnedState | { available: false; reason: string }
export interface ServiceIntent { instance: string; service: ServiceId; action: ServiceAction; request_id: string; confirmed: true; staff_id: number }
export const INTENT_KEY = 'uo-owned-services-intent-v1'
const identifier = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value)
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const service = (value: unknown): value is ServiceId => SERVICE_IDS.includes(value as ServiceId)
const action = (value: unknown): value is ServiceAction => ['start', 'stop', 'restart'].includes(value as string)
const positiveId = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0

export function parseJob(value: unknown): ServiceJob {
  if (!object(value) || !identifier(value.request_id) || !service(value.service) || !action(value.action)
    || !positiveId(value.actor_id) || !['queued', 'draining', 'starting', 'completed', 'blocked_shutdown', 'failed'].includes(value.status as string)) {
    throw new Error('Reçu de commande de service invalide.')
  }
  return value as unknown as ServiceJob
}

export function parseServices(value: unknown): ServiceSnapshot {
  if (object(value) && value.available === false) return { available: false, reason: typeof value.reason === 'string' ? value.reason : 'Lanceur non connecté.' }
  if (!object(value) || value.available !== true || !identifier(value.instance) || typeof value.closing !== 'boolean'
    || !Array.isArray(value.services) || value.services.length !== 3 || !Array.isArray(value.jobs)) throw new Error('État des services invalide.')
  const ids = new Set<ServiceId>()
  for (const item of value.services) {
    if (!object(item) || !service(item.id) || ids.has(item.id) || !['running', 'stopped'].includes(item.state as string)
      || !Number.isSafeInteger(item.generation) || (item.generation as number) < 0) throw new Error('État des services invalide.')
    ids.add(item.id)
  }
  value.jobs.forEach(parseJob)
  return value as unknown as OwnedState
}

export function savedIntent(): ServiceIntent | null {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(INTENT_KEY) ?? 'null')
    if (!object(value) || !identifier(value.instance) || !identifier(value.request_id) || !service(value.service)
      || !action(value.action) || value.confirmed !== true || !positiveId(value.staff_id)) return null
    return { instance: value.instance, request_id: value.request_id, service: value.service, action: value.action, confirmed: true, staff_id: value.staff_id }
  } catch { return null }
}

export async function getOwnedServices(): Promise<ServiceSnapshot> {
  return parseServices((await apiService.get<unknown>('/server/services')).data)
}

export async function submitOwnedService(intent: ServiceIntent): Promise<ServiceJob> {
  const { instance, request_id, service, action } = intent
  const result = (await apiService.post<unknown>('/server/service-action', { instance, request_id, service, action, confirmed: true })).data
  if (!object(result) || result.success !== true) throw new Error('Commande non confirmée par le lanceur.')
  const job = parseJob(result.job)
  if (job.request_id !== request_id || job.service !== service || job.action !== action || job.actor_id !== intent.staff_id) {
    throw new Error('Le reçu ne correspond pas à la demande de cette session.')
  }
  return job
}
