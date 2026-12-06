import React from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { SnackbarProvider } from 'notistack'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockApiService = vi.hoisted(() => ({
  getServerStatus: vi.fn(),
  restartServer: vi.fn(),
  shutdownServer: vi.fn(),
  setServerMaintenanceMode: vi.fn(),
  reloadConfig: vi.fn(),
  gracefulRestart: vi.fn(),
  triggerManualSave: vi.fn(),
}))

const mockAuthState = vi.hoisted(() => ({ isAdmin: false }))

vi.mock('../../services/api', () => ({ apiService: mockApiService }))
vi.mock('../../hooks/useWebSocket', () => ({ useWebSocket: vi.fn() }))
vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({
    hasPermission: () => mockAuthState.isAdmin,
  }),
}))
vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  LineChart: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Line: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
  CartesianGrid: () => null,
}))

import ServerManagement from './ServerManagement'

const renderServerManagement = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <SnackbarProvider>
        <ServerManagement />
      </SnackbarProvider>
    </QueryClientProvider>,
  )
}

describe('ServerManagement control boundaries', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockAuthState.isAdmin = false
    mockApiService.getServerStatus.mockResolvedValue({
      status: 'online',
      tps: 20,
      version: 'test',
      uptime_seconds: 3600,
      cpu_usage_percent: 12,
      maintenance_mode: false,
      maintenance_scope: 'cluster',
    })
    mockApiService.restartServer.mockResolvedValue({ success: true, message: 'Restart accepted' })
    mockApiService.shutdownServer.mockResolvedValue({ success: true, message: 'Shutdown accepted' })
    mockApiService.setServerMaintenanceMode.mockResolvedValue({
      success: true,
      message: 'Cluster maintenance enabled',
      data: { maintenance_mode: true, changed: true, scope: 'cluster' },
    })
  })

  it('keeps telemetry visible while destructive controls are read-only for viewers', async () => {
    renderServerManagement()

    expect(await screen.findByText(/20\.0 Hz/)).toBeInTheDocument()
    expect(screen.getByText(/Mode lecture seule/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Redémarrer immédiatement' })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Urgence/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Recharger Config/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Sauvegarde Manuelle/ })).toBeDisabled()

    expect(mockApiService.restartServer).not.toHaveBeenCalled()
    expect(mockApiService.shutdownServer).not.toHaveBeenCalled()
    expect(mockApiService.reloadConfig).not.toHaveBeenCalled()
    expect(mockApiService.triggerManualSave).not.toHaveBeenCalled()
  })

  it('wires the implemented shutdown endpoint for admins and keeps missing routes disabled', async () => {
    mockAuthState.isAdmin = true
    const user = userEvent.setup()
    renderServerManagement()

    const shutdownButton = await screen.findByRole('button', { name: /Urgence/ })
    expect(shutdownButton).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Redémarrer immédiatement' })).toBeEnabled()
    expect(screen.getByRole('button', { name: /Recharger Config/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Sauvegarde Manuelle/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Redémarrage planifié/ })).toBeDisabled()

    await user.click(shutdownButton)
    expect(screen.getByText(/coupera immédiatement tous les services/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Confirmer' }))

    await waitFor(() => expect(mockApiService.shutdownServer).toHaveBeenCalledTimes(1))
    expect(mockApiService.restartServer).not.toHaveBeenCalled()
    expect(mockApiService.reloadConfig).not.toHaveBeenCalled()
    expect(mockApiService.gracefulRestart).not.toHaveBeenCalled()
    expect(mockApiService.triggerManualSave).not.toHaveBeenCalled()
  })

  it('reports a legacy status-only action response as invalid instead of successful', async () => {
    mockAuthState.isAdmin = true
    mockApiService.shutdownServer.mockResolvedValue({ status: 'shutdown_initiated' })
    const user = userEvent.setup()
    renderServerManagement()

    await user.click(await screen.findByRole('button', { name: /Urgence/ }))
    await user.click(screen.getByRole('button', { name: 'Confirmer' }))

    expect(
      await screen.findByText('Réponse serveur invalide : le résultat de l’action n’a pas été confirmé.'),
    ).toBeInTheDocument()
    expect(mockApiService.shutdownServer).toHaveBeenCalledTimes(1)
  })

  it('shows authoritative maintenance state to viewers without allowing mutation', async () => {
    mockApiService.getServerStatus.mockResolvedValue({
      status: 'online',
      tps: 20,
      version: 'test',
      uptime_seconds: 3600,
      cpu_usage_percent: 12,
      maintenance_mode: true,
      maintenance_scope: 'cluster',
    })
    const user = userEvent.setup()
    renderServerManagement()

    await user.click(await screen.findByRole('tab', { name: /Localité/ }))
    const maintenanceSwitch = screen.getByRole('checkbox', { name: 'Maintenance partagée du cluster' })
    expect(maintenanceSwitch).toBeChecked()
    expect(maintenanceSwitch).toBeDisabled()
    expect(screen.getByText(/Active — les nouvelles authentifications et handshakes/)).toBeInTheDocument()
    expect(mockApiService.setServerMaintenanceMode).not.toHaveBeenCalled()
  })

  it('requires admin confirmation before setting maintenance explicitly', async () => {
    mockAuthState.isAdmin = true
    const user = userEvent.setup()
    renderServerManagement()

    await user.click(await screen.findByRole('tab', { name: /Localité/ }))
    const maintenanceSwitch = screen.getByRole('checkbox', { name: 'Maintenance partagée du cluster' })
    expect(maintenanceSwitch).not.toBeChecked()
    expect(maintenanceSwitch).toBeEnabled()

    await user.click(maintenanceSwitch)
    expect(screen.getByText(/Activer la maintenance refusera les nouvelles authentifications et handshakes/)).toBeInTheDocument()
    expect(mockApiService.setServerMaintenanceMode).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Confirmer la maintenance' }))
    await waitFor(() => expect(mockApiService.setServerMaintenanceMode).toHaveBeenCalledWith(true))
  })

  it('fails closed for admins when maintenance state is unknown', async () => {
    mockAuthState.isAdmin = true
    mockApiService.getServerStatus.mockResolvedValue({
      status: 'online',
      tps: 20,
      version: 'test',
      uptime_seconds: 3600,
      cpu_usage_percent: 12,
      maintenance_mode: null,
      maintenance_scope: null,
    })
    const user = userEvent.setup()
    renderServerManagement()

    await user.click(await screen.findByRole('tab', { name: /Localité/ }))
    expect(screen.getByRole('checkbox', { name: 'Maintenance partagée du cluster' })).toBeDisabled()
    expect(screen.getByText(/État PostgreSQL partagé indisponible/)).toBeInTheDocument()
    expect(mockApiService.setServerMaintenanceMode).not.toHaveBeenCalled()
  })

  it('rejects a legacy local maintenance state without cluster scope', async () => {
    mockAuthState.isAdmin = true
    mockApiService.getServerStatus.mockResolvedValue({
      status: 'online',
      tps: 20,
      version: 'test',
      uptime_seconds: 3600,
      cpu_usage_percent: 12,
      maintenance_mode: false,
    })
    const user = userEvent.setup()
    renderServerManagement()

    await user.click(await screen.findByRole('tab', { name: /Localité/ }))
    expect(screen.getByRole('checkbox', { name: 'Maintenance partagée du cluster' })).toBeDisabled()
    expect(screen.getByText(/État PostgreSQL partagé indisponible/)).toBeInTheDocument()
    expect(mockApiService.setServerMaintenanceMode).not.toHaveBeenCalled()
  })
})
