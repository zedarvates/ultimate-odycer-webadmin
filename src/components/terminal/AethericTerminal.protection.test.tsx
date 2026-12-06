import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeWebSocket } from '../../test/fakeWebSocket'

const command = vi.hoisted(() => vi.fn())
vi.mock('../../services/api', () => ({
  apiService: { executeServerCommand: command }, default: { executeServerCommand: command },
}))
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string, options?: { defaultValue?: string }) => options?.defaultValue ?? key }),
}))
import AethericTerminal from './AethericTerminal'
import PacketDiagnosticsTab from '../monitoring/PacketDiagnosticsTab'

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  FakeWebSocket.instances = []
  vi.stubGlobal('WebSocket', FakeWebSocket)
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (!url.endsWith('/ws-ticket') || new Headers(init?.headers).get('Authorization') !== 'Bearer terminal-test-token') {
      return new Response(null, { status: 403 })
    }
    return Response.json({ ticket: '42'.repeat(32), expires_in_ms: 10_000 })
  }))
  command.mockResolvedValue({ success: true, message: 'Not a real command receipt' })
  sessionStorage.setItem('auth_token', 'terminal-test-token')
})
afterEach(() => {
  cleanup()
  sessionStorage.removeItem('auth_token')
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

async function terminal() {
  const view = render(<MemoryRouter><AethericTerminal /></MemoryRouter>)
  await act(async () => { vi.advanceTimersByTime(0) })
  return { ...view, socket: FakeWebSocket.instances[0] }
}
function log(socket: FakeWebSocket, message: string, level = 'info') {
  socket.emit({ type: 'logs', payload: { message, level }, timestamp: 1792210000000 })
}

describe('terminal and packet diagnostics protections', () => {
  it('declares packet profiling unavailable without polling a missing route or inventing counters', async () => {
    render(<MemoryRouter><PacketDiagnosticsTab /></MemoryRouter>)
    await act(async () => { vi.advanceTimersByTime(10_000) })
    expect(screen.getByRole('alert')).toHaveTextContent(/profilage.*indisponible/i)
    expect(screen.getByRole('button', { name: /Actualiser les profils/i })).toBeDisabled()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.queryByText(/AccountLoginRequest|MovementRequest|0\.00 MB/)).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Consulter le monitoring/i })).toHaveAttribute('href', '/monitoring')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('suspends commands and quick actions instead of sending an unsupported request', async () => {
    await terminal()
    expect(screen.getByRole('textbox', { name: /Commande serveur/i })).toBeDisabled()
    for (const name of [/^Exécuter/i, /^Téléportation/i, /^Apparition/i, /^Expulsion/i, /^Annonce/i]) {
      expect(screen.getByRole('button', { name })).toBeDisabled()
      fireEvent.click(screen.getByRole('button', { name }))
    }
    expect(command).not.toHaveBeenCalled()
    expect(screen.getByText(/Commandes serveur indisponibles/i)).toBeInTheDocument()
  })

  it('does not announce a connection before the socket opens', async () => {
    await terminal()
    expect(screen.getByRole('status')).toHaveTextContent('Flux de logs non connecté.')
    expect(screen.queryByText('terminal.system_connected')).not.toBeInTheDocument()
    expect(screen.getByText('Aucun log reçu dans cette vue.')).toBeInTheDocument()
  })

  it('subscribes to native logs through the existing authenticated transport', async () => {
    const { socket } = await terminal()
    act(() => socket.open())
    expect(new URL(socket.url).searchParams.get('ticket')).toBe('42'.repeat(32))
    expect(socket.url).not.toContain('terminal-test-token')
    expect(socket.sent.map(value => JSON.parse(value))).toEqual([{ action: 'subscribe', topic: 'logs' }])
    expect(screen.getByRole('status')).toHaveTextContent('Connexion au flux ouverte.')
  })

  it('renders only normalized native log data and the source timestamp', async () => {
    const { socket } = await terminal()
    act(() => { socket.open(); log(socket, 'Base indisponible', 'err') })
    const region = screen.getByRole('log', { name: /Logs du serveur/i })
    expect(region).toHaveTextContent('Base indisponible')
    expect(region).toHaveTextContent('[error]')
    expect(region.querySelector('time')).toHaveAttribute('datetime', new Date(1792210000000).toISOString())
  })

  it('rejects a log without source time instead of dating it with the browser clock', async () => {
    const { socket } = await terminal()
    act(() => {
      socket.open()
      socket.emit({ type: 'logs', payload: { message: 'Sans horodatage source', level: 'info' } })
    })
    expect(screen.queryByText('Sans horodatage source')).not.toBeInTheDocument()
    expect(screen.getByText(/Une trame de log incompatible a été ignorée/i)).toBeInTheDocument()
    expect(screen.getByText('Aucun log reçu dans cette vue.')).toBeInTheDocument()
  })

  it('keeps received history separate from a lost connection and allows reconnecting', async () => {
    const { socket } = await terminal()
    act(() => { socket.open(); log(socket, 'Avant déconnexion') })
    act(() => socket.close())
    expect(screen.getByRole('status')).toHaveTextContent('Connexion au flux interrompue.')
    expect(screen.getByRole('log')).toHaveTextContent('Avant déconnexion')
    fireEvent.click(screen.getByRole('button', { name: /Reconnecter le flux/i }))
    await act(async () => { await vi.advanceTimersByTimeAsync(0) })
    const next = FakeWebSocket.instances[1]
    act(() => next.open())
    expect(screen.getByRole('status')).toHaveTextContent('Connexion au flux ouverte.')
    act(() => log(next, 'Après reconnexion'))
    expect(screen.getByRole('log')).toHaveTextContent('Après reconnexion')
  })

  it('retains only the last 200 received log lines', async () => {
    const { socket } = await terminal()
    act(() => {
      socket.open()
      for (let index = 0; index <= 200; index++) log(socket, 'ligne-' + index)
    })
    const region = within(screen.getByRole('log'))
    expect(region.queryByText('ligne-0')).not.toBeInTheDocument()
    expect(region.getByText('ligne-1')).toBeInTheDocument()
    expect(region.getByText('ligne-200')).toBeInTheDocument()
    expect(screen.getByText('200 lignes affichées')).toBeInTheDocument()
  })

  it('clears the local view without closing the socket or clearing server history', async () => {
    const { socket } = await terminal()
    act(() => { socket.open(); log(socket, 'Ancienne ligne') })
    fireEvent.click(screen.getByRole('button', { name: /Vider la vue/i }))
    expect(screen.queryByText('Ancienne ligne')).not.toBeInTheDocument()
    expect(socket.readyState).toBe(FakeWebSocket.OPEN)
    expect(socket.sent).toHaveLength(1)
    act(() => log(socket, 'Nouvelle ligne'))
    expect(screen.getByRole('log')).toHaveTextContent('Nouvelle ligne')
    expect(command).not.toHaveBeenCalled()
  })

  it('reports a server-side stream error even while the socket remains open', async () => {
    const { socket } = await terminal()
    act(() => {
      socket.open()
      socket.emit({ type: 'error', payload: 'Subscription refused', timestamp: 1792210000000 })
    })
    expect(screen.getByRole('status')).toHaveTextContent('Le serveur a signalé une erreur du flux.')
    expect(screen.getByRole('button', { name: /Reconnecter le flux/i })).toBeEnabled()
    expect(screen.getByText('Aucun log reçu dans cette vue.')).toBeInTheDocument()
  })
})
