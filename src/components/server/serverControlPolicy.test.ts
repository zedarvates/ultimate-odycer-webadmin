import { describe, expect, it } from 'vitest'
import {
  ADMIN_REQUIRED_MESSAGE,
  BACKEND_CONTRACT_MISSING_MESSAGE,
  getServerControlAccess,
  INVALID_ACTION_RESPONSE_MESSAGE,
  validateMaintenanceActionResponse,
  validateServerActionResponse,
  type ServerControlAction,
} from './serverControlPolicy'

describe('server control policy', () => {
  it.each<ServerControlAction>(['restart', 'shutdown', 'maintenance'])(
    'allows implemented action %s to admins',
    (action) => {
      expect(getServerControlAccess(action, true)).toEqual({ available: true })
    },
  )

  it.each<ServerControlAction>(['restart', 'shutdown', 'maintenance'])(
    'keeps implemented action %s read-only for non-admins',
    (action) => {
      expect(getServerControlAccess(action, false)).toEqual({
        available: false,
        reason: 'admin_required',
        message: ADMIN_REQUIRED_MESSAGE,
      })
    },
  )

  it.each<ServerControlAction>([
    'reload_config',
    'save_state',
    'graceful_restart',
    'regional_controls',
    'engine_modules',
  ])('fails closed for action %s without a backend contract', (action) => {
    expect(getServerControlAccess(action, true)).toEqual({
      available: false,
      reason: 'backend_contract_missing',
      message: BACKEND_CONTRACT_MISSING_MESSAGE,
    })
  })

  it.each([
    { success: true, message: 'Server restart initiated' },
    { success: false, message: 'Restart refused' },
  ])('accepts a complete action response', (response) => {
    expect(validateServerActionResponse(response)).toEqual({
      valid: true,
      response,
    })
  })

  it.each([
    null,
    'restart_initiated',
    { status: 'restart_initiated' },
    { success: 'true', message: 'Restart initiated' },
    { success: true, message: '   ' },
  ])('rejects incomplete or malformed action response %#', (response) => {
    expect(validateServerActionResponse(response)).toEqual({
      valid: false,
      message: INVALID_ACTION_RESPONSE_MESSAGE,
    })
  })

  it('accepts an authoritative maintenance result', () => {
    expect(validateMaintenanceActionResponse({
      success: true,
      message: 'Cluster maintenance enabled',
      data: { maintenance_mode: true, changed: true, scope: 'cluster' },
    })).toEqual({
      valid: true,
      response: {
        success: true,
        message: 'Cluster maintenance enabled',
        maintenanceMode: true,
        changed: true,
        scope: 'cluster',
      },
    })
  })

  it('rejects a successful maintenance response without authoritative state', () => {
    expect(validateMaintenanceActionResponse({
      success: true,
      message: 'Maintenance mode enabled',
    })).toEqual({
      valid: false,
      message: INVALID_ACTION_RESPONSE_MESSAGE,
    })
  })

  it('preserves an explicit maintenance refusal without inventing state', () => {
    expect(validateMaintenanceActionResponse({
      success: false,
      message: 'Maintenance change refused',
    })).toEqual({
      valid: true,
      response: {
        success: false,
        message: 'Maintenance change refused',
        maintenanceMode: null,
        changed: null,
        scope: null,
      },
    })
  })

  it('rejects a maintenance response without the shared cluster scope', () => {
    expect(validateMaintenanceActionResponse({
      success: true,
      message: 'Maintenance enabled',
      data: { maintenance_mode: true, changed: true, scope: 'local' },
    })).toEqual({
      valid: false,
      message: INVALID_ACTION_RESPONSE_MESSAGE,
    })
  })
})
