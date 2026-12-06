import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeWebSocket } from '../../test/fakeWebSocket'
import type { DashboardWidgetData } from '../../types/api'

const api = vi.hoisted(() => ({ getDashboardAnalytics: vi.fn() }))
const exportData = vi.hoisted(() => vi.fn())
vi.mock('../../services/api', () => ({ apiService: api }))
vi.mock('../../utils/export', () => ({ exportChartData: exportData }))
import CustomDashboards from './CustomDashboards'

class ChartResizeObserver {
  callback: ResizeObserverCallback
  constructor(callback: ResizeObserverCallback) { this.callback = callback }
  observe(target: Element) {
    this.callback([{ target, contentRect: { width: 640, height: 240 } } as ResizeObserverEntry], this as unknown as ResizeObserver)
  }
  unobserve() {}
  disconnect() {}
}

const clients: QueryClient[] = []
function widget(value = 12.5): DashboardWidgetData {
  return {
    id: 'process-cpu', type: 'bar', title: 'CPU du processus (%) — mesure courante',
    dataKey: 'value', x_axis_key: 'timestamp',
    data: [{ timestamp: '2026-10-18T12:00:00.000Z', value, window_seconds: 2 }],
    size: { width: 6, height: 300 }, position: { x: 0, y: 0 },
    last_updated: '2026-10-18T12:00:00.000Z',
  }
}
function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  clients.push(client)
  return render(<QueryClientProvider client={client}><CustomDashboards /></QueryClientProvider>)
}
beforeEach(() => {
  vi.resetAllMocks()
  api.getDashboardAnalytics.mockResolvedValue([widget()])
  vi.stubGlobal('ResizeObserver', ChartResizeObserver)
  FakeWebSocket.instances = []
  vi.stubGlobal('WebSocket', FakeWebSocket)
})
afterEach(() => {
  cleanup()
  clients.splice(0).forEach(client => client.clear())
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('custom dashboard source and local composition', () => {
  it.each([false, true])('does not replace a failure with random widgets when DEV=%s and the mock flag is set', async development => {
    vi.stubEnv('DEV', development)
    vi.stubEnv('VITE_ENABLE_MOCK_API', 'true')
    api.getDashboardAnalytics.mockRejectedValue(new Error('HTTP 503'))
    const { container } = show()
    expect(await screen.findByText(/Lecture des mesures indisponible/i)).toBeInTheDocument()
    expect(screen.queryByText('Performance Serveur')).not.toBeInTheDocument()
    expect(container.querySelector('svg.recharts-surface')).not.toBeInTheDocument()
    expect(screen.queryByText(/Aucune mesure exploitable/)).not.toBeInTheDocument()
  })

  it('distinguishes a pending read from an absence of usable measurements', () => {
    api.getDashboardAnalytics.mockReturnValue(new Promise(() => {}))
    show()
    expect(screen.getByRole('status')).toHaveTextContent(/Chargement des mesures/i)
    expect(screen.queryByText(/Aucune mesure exploitable/)).not.toBeInTheDocument()
  })

  it('renders the confirmed current point with its source clock and window', async () => {
    const { container } = show()
    expect(await screen.findByText('12,5')).toBeInTheDocument()
    expect(screen.getByText(/Fenêtre de collecte : 2 s/)).toBeInTheDocument()
    expect(container.querySelector('time')).toHaveAttribute('datetime', '2026-10-18T12:00:00.000Z')
    await waitFor(() => expect(container.querySelector('svg.recharts-surface')).toBeInTheDocument())
    expect(screen.queryByText(/^Live$/)).not.toBeInTheDocument()
  })

  it('updates a selected composition from the new source instead of freezing the first copied dataset', async () => {
    show()
    await screen.findByText('12,5')
    api.getDashboardAnalytics.mockResolvedValueOnce([widget(77)])
    fireEvent.click(screen.getByRole('button', { name: /Actualiser les mesures/i }))
    expect(await screen.findByText('77')).toBeInTheDocument()
    expect(screen.queryByText('12,5')).not.toBeInTheDocument()
  })

  it('hides a previously displayed graph after failed revalidation and permits retry', async () => {
    const { container } = show()
    await screen.findByText('12,5')
    api.getDashboardAnalytics.mockRejectedValueOnce(new Error('HTTP 503'))
    fireEvent.click(screen.getByRole('button', { name: /Actualiser les mesures/i }))
    expect(await screen.findByText(/Lecture des mesures indisponible/i)).toBeInTheDocument()
    expect(screen.queryByText('12,5')).not.toBeInTheDocument()
    expect(container.querySelector('svg.recharts-surface')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Réessayer la lecture/i }))
    expect(await screen.findByText('12,5')).toBeInTheDocument()
  })

  it('reports absent collector values without presenting a healthy zero or a fabricated empty history', async () => {
    api.getDashboardAnalytics.mockResolvedValueOnce([])
    const { container } = show()
    expect(await screen.findByText(/Aucune mesure exploitable n’est fournie par le collecteur/i)).toBeInTheDocument()
    expect(screen.queryByText('0')).not.toBeInTheDocument()
    expect(container.querySelector('svg.recharts-surface')).not.toBeInTheDocument()
  })

  it('labels ephemeral compositions, prevents duplicate widgets and keeps the source separate from local removal', async () => {
    show()
    await screen.findByText('12,5')
    expect(screen.getByText(/Compositions locales à cette vue/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Nouveau tableau local/i }))
    fireEvent.change(screen.getByLabelText('Nom du tableau'), { target: { value: 'Contrôle local' } })
    fireEvent.click(screen.getByRole('button', { name: 'Créer localement' }))
    expect(await screen.findByRole('heading', { name: 'Contrôle local' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Personnaliser' }))
    const add = screen.getByRole('button', { name: /Ajouter CPU du processus/i })
    fireEvent.click(add)
    expect(add).toBeDisabled()
    expect(await screen.findByText('12,5')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Retirer CPU du processus/i }))
    expect(screen.queryByText('12,5')).not.toBeInTheDocument()
    api.getDashboardAnalytics.mockResolvedValueOnce([widget(77)])
    fireEvent.click(screen.getByRole('button', { name: /Actualiser les mesures/i }))
    await waitFor(() => expect(api.getDashboardAnalytics).toHaveBeenCalledTimes(2))
    expect(await screen.findByText(/Aucune mesure choisie dans cette composition/i)).toBeInTheDocument()
    expect(screen.queryByText('77')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Tableau principal' }))
    expect(await screen.findByText('77')).toBeInTheDocument()
  })

  it('leaves unverified exports unavailable', async () => {
    show()
    await screen.findByText('12,5')
    const button = screen.getByRole('button', { name: /Exporter les données/i })
    expect(button).toBeDisabled()
    fireEvent.click(button)
    expect(exportData).not.toHaveBeenCalled()
  })

  it('does not open an unsupported dashboard-update socket', async () => {
    show()
    await screen.findByText('12,5')
    await act(async () => {})
    expect(FakeWebSocket.instances).toHaveLength(0)
  })
})
