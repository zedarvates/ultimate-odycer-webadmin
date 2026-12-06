import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Monitoring from './Monitoring'
import { FakeWebSocket } from '../../test/fakeWebSocket'

const api = vi.hoisted(() => ({ getLogs: vi.fn(), getAuditLogs: vi.fn(), exportLogs: vi.fn() }))
vi.mock('../../services/api', () => ({ apiService: api }))
const clients: QueryClient[] = []
const logs = [
  { id: 'a', timestamp: '2026-10-11T00:00:00Z', level: 'error', source: 'database', message: 'Observed database refusal' },
  { id: 'b', timestamp: '2026-10-11T00:01:00Z', level: 'warning', source: 'server', message: 'Observed queue warning' },
  { id: 'c', timestamp: '2026-10-11T00:02:00Z', level: 'info', source: 'server', message: 'Observed connection' },
]
function provider() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  clients.push(client)
  return <QueryClientProvider client={client}><Monitoring /></QueryClientProvider>
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv('VITE_ENABLE_MOCK_API', 'false')
  api.getLogs.mockResolvedValue({ logs, total: 3 })
  api.getAuditLogs.mockResolvedValue({ logs: [], total: 0 })
  FakeWebSocket.instances = []
  vi.stubGlobal('WebSocket', FakeWebSocket)
  vi.stubGlobal('ResizeObserver', class {
    callback: ResizeObserverCallback
    constructor(callback: ResizeObserverCallback) { this.callback = callback }
    observe(target: Element) { this.callback([{ target, contentRect: { width: 1024, height: 600 } } as ResizeObserverEntry], this as unknown as ResizeObserver) }
    unobserve() {}
    disconnect() {}
  })
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 1024, height: 600, x: 0, y: 0, left: 0, right: 1024, top: 0, bottom: 600, toJSON: () => ({}) })
})
afterEach(() => { cleanup(); sessionStorage.removeItem('auth_token'); clients.splice(0).forEach(client => client.clear()); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs() })

describe('monitoring demo exposure', () => {
  it.each([
    { dev: false, flag: 'false', visible: false },
    { dev: false, flag: 'true', visible: false },
    { dev: true, flag: 'false', visible: false },
    { dev: true, flag: 'true', visible: true },
  ])('exposes simulated panels only for DEV=$dev and explicit flag=$flag', ({ dev, flag, visible }) => {
    vi.stubEnv('DEV', dev)
    vi.stubEnv('VITE_ENABLE_MOCK_API', flag)
    const html = renderToStaticMarkup(provider())
    // These labels come from the real simulated children, never from a mock component.
    expect(html.includes('Topologie du cluster et trafic IPC')).toBe(visible)
    if (visible) expect(html.includes('données de démonstration')).toBe(true)
  })
})

describe('monitoring observed data', () => {
  it('summarizes actual received records instead of a fixed 24-hour error chart', async () => {
    render(provider())
    fireEvent.click(screen.getByRole('tab', { name: 'Error Monitoring' }))
    expect(await screen.findByTestId('observed-log-summary')).toHaveTextContent(/3 logs reçus, 1 erreurs et 1 avertissements/)
    expect(screen.getByText('Observed database refusal')).toBeInTheDocument()
    expect(screen.queryByText('NullPointerException in AethericGenerator')).not.toBeInTheDocument()
    expect(screen.queryByText('Évolution des Erreurs (24h)')).not.toBeInTheDocument()
  })

  it('does not publish an empty error summary when log history cannot be read', async () => {
    api.getLogs.mockRejectedValue(new Error('HTTP 503'))
    render(provider())
    fireEvent.click(screen.getByRole('tab', { name: 'Error Monitoring' }))
    expect(await screen.findByText(/Historique des logs indisponible/)).toBeInTheDocument()
    expect(screen.queryByTestId('observed-log-summary')).not.toBeInTheDocument()
    expect(screen.queryByText('Aucune erreur dans les logs reçus.')).not.toBeInTheDocument()
  })

  it('collects native frames while viewing history and shows them when switching to direct logs', async () => {
    sessionStorage.setItem('auth_token', 'monitoring-test-token')
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      if (!url.endsWith('/ws-ticket') || new Headers(init?.headers).get('Authorization') !== 'Bearer monitoring-test-token') {
        return new Response(null, { status: 403 })
      }
      return Response.json({ ticket: '24'.repeat(32), expires_in_ms: 10_000 })
    }))
    render(provider())
    // The production grid is lazy-loaded; its cold import is not a network failure.
    await screen.findByRole('grid', {}, { timeout: 15_000 })
    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(1))
    const socket = FakeWebSocket.instances[0]
    act(() => {
      socket.open()
      socket.emit({ type: 'logs', timestamp: 1791676800000, payload: { level: 'warn', message: 'Native direct warning' } })
      socket.emit({ type: 'logs', timestamp: 1791676801000, payload: { level: 'info', message: 'Native direct information' } })
      socket.emit({ type: 'logs', timestamp: 0, payload: { level: 'info', message: 'No source timestamp' } })
    })
    expect(screen.getByTestId('live-log-count')).toHaveTextContent('2 logs reçus en direct')
    fireEvent.click(screen.getByTitle('Afficher les logs en direct'))
    expect(await screen.findByText('Native direct warning')).toBeInTheDocument()
    expect(screen.getByText('Native direct information')).toBeInTheDocument()
  }, 20_000)

  it('marks audit failures as unavailable instead of a measured empty action distribution', async () => {
    api.getAuditLogs.mockRejectedValue(new Error('HTTP 503'))
    render(provider())
    fireEvent.click(screen.getByRole('tab', { name: 'Audit Logs' }))
    expect(await screen.findByText(/Historique d’audit indisponible/)).toBeInTheDocument()
    expect(screen.queryByText('Actions d’audit reçues')).not.toBeInTheDocument()
  })
})
