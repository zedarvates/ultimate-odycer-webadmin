import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ServerProvider, useServer } from '../../contexts/ServerContext'
import ServerSelector from './ServerSelector'
import i18n from '../../i18n/config'

const fixture = vi.hoisted(() => ({ getServerStatus: vi.fn(), notify: vi.fn(), useAuth: vi.fn() }))
vi.mock('../../services/api', () => ({ apiService: { getServerStatus: fixture.getServerStatus } }))
vi.mock('../../contexts/AuthContext', () => ({ useAuth: fixture.useAuth }))
vi.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: fixture.notify }) }))
beforeEach(async () => {
  await i18n.changeLanguage('fr')
  vi.resetAllMocks()
  fixture.useAuth.mockReturnValue({ isAuthenticated: false })
})
afterEach(cleanup)

function ReportedMetrics() {
  const { activeServer } = useServer()
  return <div>{activeServer.player_count ?? '—'} / {activeServer.version ?? '—'}</div>
}

describe('instance status refresh feedback', () => {
  it('shows a warning rather than a success toast after a failed read', async () => {
    fixture.getServerStatus
      .mockResolvedValueOnce({ status: 'online', player_count: 7, version: 'fixture' })
      .mockRejectedValueOnce(new Error('Unavailable'))
    render(<ServerProvider><ServerSelector /><ReportedMetrics /></ServerProvider>)

    const refresh = screen.getByRole('button', { name: /Actualiser/i })
    fireEvent.click(refresh)
    expect(await screen.findByText('7 / fixture')).toBeInTheDocument()
    await waitFor(() => expect(refresh).toBeEnabled())
    fixture.notify.mockClear()

    fireEvent.click(refresh)
    await waitFor(() => expect(fixture.notify).toHaveBeenCalledWith(expect.stringMatching(/non confirmé/), { variant: 'warning' }))
    expect(screen.getByText(/^État inconnu$/)).toBeInTheDocument()
    expect(screen.getByText('— / —')).toBeInTheDocument()
    expect(fixture.notify).not.toHaveBeenCalledWith(expect.anything(), { variant: 'success' })
  })
  it('shows the server-confirmed state after a successful read', async () => {
    fixture.getServerStatus.mockResolvedValueOnce({ status: 'offline', player_count: 0, version: 'fixture' })
    render(<ServerProvider><ServerSelector /></ServerProvider>)
    fireEvent.click(screen.getByRole('button', { name: /Actualiser/i }))
    expect(await screen.findByText(/^Hors ligne$/)).toBeInTheDocument()
    expect(fixture.notify).toHaveBeenCalledWith('État de l’instance actualisé', { variant: 'success' })
  })

  it('shares a pending automatic read and displays the confirmed transition', async () => {
    fixture.useAuth.mockReturnValue({ isAuthenticated: true })
    let finishRead!: () => void
    const pending = new Promise<void>((resolve) => { finishRead = resolve })
    fixture.getServerStatus.mockReturnValueOnce(
      pending.then(() => ({ status: 'starting', player_count: 0, version: 'fixture' })),
    )
    render(<ServerProvider><ServerSelector /></ServerProvider>)

    const refresh = screen.getByRole('button', { name: /Actualiser/i })
    fireEvent.click(refresh)
    expect(refresh).toBeDisabled()
    expect(fixture.getServerStatus).toHaveBeenCalledTimes(1)
    finishRead()

    expect(await screen.findByText(/^Démarrage$/)).toBeInTheDocument()
    expect(refresh).toBeEnabled()
    expect(fixture.notify).toHaveBeenCalledWith('État de l’instance actualisé', { variant: 'success' })
  })
})
