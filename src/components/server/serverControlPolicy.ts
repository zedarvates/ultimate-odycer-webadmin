export type ServerControlAction =
  | 'restart'
  | 'shutdown'
  | 'maintenance'
  | 'reload_config'
  | 'save_state'
  | 'graceful_restart'
  | 'regional_controls'
  | 'engine_modules'

export type ServerControlBlockReason =
  | 'admin_required'
  | 'backend_contract_missing'

export interface ServerControlAccess {
  available: boolean
  reason?: ServerControlBlockReason
  message?: string
}

export interface ValidServerActionResponse {
  success: boolean
  message: string
}

export type ServerActionResponseValidation =
  | { valid: true; response: ValidServerActionResponse }
  | { valid: false; message: string }

export interface ValidMaintenanceActionResponse extends ValidServerActionResponse {
  maintenanceMode: boolean | null
  changed: boolean | null
  scope: 'cluster' | null
}

export type MaintenanceActionResponseValidation =
  | { valid: true; response: ValidMaintenanceActionResponse }
  | { valid: false; message: string }

export const ADMIN_REQUIRED_MESSAGE =
  'Mode lecture seule : le rôle administrateur est requis pour cette action.'

export const BACKEND_CONTRACT_MISSING_MESSAGE =
  'Indisponible : aucun contrat backend exécutable ne prend encore en charge ce contrôle.'

export const INVALID_ACTION_RESPONSE_MESSAGE =
  'Réponse serveur invalide : le résultat de l’action n’a pas été confirmé.'

const IMPLEMENTED_ADMIN_ACTIONS: ReadonlySet<ServerControlAction> = new Set([
  'restart',
  'shutdown',
  'maintenance',
])

export const getServerControlAccess = (
  action: ServerControlAction,
  hasAdminPermission: boolean,
): ServerControlAccess => {
  if (!IMPLEMENTED_ADMIN_ACTIONS.has(action)) {
    return {
      available: false,
      reason: 'backend_contract_missing',
      message: BACKEND_CONTRACT_MISSING_MESSAGE,
    }
  }

  if (!hasAdminPermission) {
    return {
      available: false,
      reason: 'admin_required',
      message: ADMIN_REQUIRED_MESSAGE,
    }
  }

  return { available: true }
}

export const validateServerActionResponse = (
  value: unknown,
): ServerActionResponseValidation => {
  if (!value || typeof value !== 'object') {
    return { valid: false, message: INVALID_ACTION_RESPONSE_MESSAGE }
  }

  const candidate = value as Record<string, unknown>
  if (
    typeof candidate.success !== 'boolean' ||
    typeof candidate.message !== 'string' ||
    candidate.message.trim().length === 0
  ) {
    return { valid: false, message: INVALID_ACTION_RESPONSE_MESSAGE }
  }

  return {
    valid: true,
    response: {
      success: candidate.success,
      message: candidate.message.trim(),
    },
  }
}

export const validateMaintenanceActionResponse = (
  value: unknown,
): MaintenanceActionResponseValidation => {
  const actionValidation = validateServerActionResponse(value)
  if (!actionValidation.valid) return actionValidation

  if (!actionValidation.response.success) {
    return {
      valid: true,
      response: {
        ...actionValidation.response,
        maintenanceMode: null,
        changed: null,
        scope: null,
      },
    }
  }

  const candidate = value as Record<string, unknown>
  const data = candidate.data
  if (
    !data ||
    typeof data !== 'object' ||
    typeof (data as Record<string, unknown>).maintenance_mode !== 'boolean' ||
    typeof (data as Record<string, unknown>).changed !== 'boolean' ||
    (data as Record<string, unknown>).scope !== 'cluster'
  ) {
    return { valid: false, message: INVALID_ACTION_RESPONSE_MESSAGE }
  }

  return {
    valid: true,
    response: {
      ...actionValidation.response,
      maintenanceMode: (data as Record<string, unknown>).maintenance_mode as boolean,
      changed: (data as Record<string, unknown>).changed as boolean,
      scope: 'cluster',
    },
  }
}
