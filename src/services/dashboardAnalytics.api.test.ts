import { beforeEach, describe, expect, it, vi } from 'vitest'
import apiService from './api'

const transport = vi.hoisted(() => ({
  get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(),
  interceptors: { request: { use: vi.fn() }, response: { use: vi.fn() } },
}))
vi.mock('axios', () => ({ default: { create: () => transport } }))
beforeEach(() => { vi.resetAllMocks() })

const measuredAt = Date.UTC(2026, 9, 18, 12)
function response(overrides: Record<string, unknown> = {}) {
  return { dashboard: {
    runtime_telemetry: {
      source: 'runtime_collectors', measured_at_ms: measuredAt, window_seconds: 2,
      cpu_scope: 'process_capacity', logical_cpu_count: 8, cpu_usage_percent: 12.5,
      simulation_tps: 25, network_scope: 'game_and_webadmin_application_bytes',
      network_in_bytes_per_second: 0, network_out_bytes_per_second: 42,
      ...overrides,
    },
    server_status: { cpu_usage: 99 }, performance: { fps: 60, tick_rate: 60 },
  }, filters: {} }
}

describe('native dashboard analytics contract', () => {
  it('projects only timestamped collector measurements without inventing a history or using supervision Hz as TPS', async () => {
    transport.get.mockResolvedValueOnce({ data: response() })
    const widgets = await apiService.getDashboardAnalytics()
    expect(transport.get).toHaveBeenCalledWith('/analytics/dashboard')
    expect(widgets.map(widget => widget.id)).toEqual(['process-cpu', 'simulation-tps', 'network-in', 'network-out'])
    expect(widgets.map(widget => widget.data)).toEqual([12.5, 25, 0, 42].map(value => [
      { timestamp: new Date(measuredAt).toISOString(), value, window_seconds: 2 },
    ]))
    expect(widgets.every(widget => widget.last_updated === new Date(measuredAt).toISOString())).toBe(true)
  })

  it('applies the widget selection locally instead of sending an ignored native filter', async () => {
    transport.get.mockResolvedValueOnce({ data: response() })
    const widgets = await apiService.getDashboardAnalytics(['network-in', 'process-cpu', 'process-cpu'])
    expect(widgets.map(widget => widget.id)).toEqual(['process-cpu', 'network-in'])
    expect(transport.get).toHaveBeenCalledWith('/analytics/dashboard')
  })

  it('rejects an unknown widget before issuing a request', async () => {
    await expect(apiService.getDashboardAnalytics(['made-up-gpu'])).rejects.toThrow()
    expect(transport.get).not.toHaveBeenCalled()
  })

  it('propagates a transport failure instead of generating widget data', async () => {
    const failure = new Error('HTTP 503')
    transport.get.mockRejectedValueOnce(failure)
    await expect(apiService.getDashboardAnalytics()).rejects.toBe(failure)
  })

  it.each([
    { name: 'HTML', data: '<html>application shell</html>' },
    { name: 'legacy widgets', data: [] },
    { name: 'missing native envelope', data: {} },
    { name: 'inactive collectors', data: response({ source: 'unavailable' }) },
    { name: 'no source clock', data: response({ measured_at_ms: 0 }) },
    { name: 'an invalid clock', data: response({ measured_at_ms: Number.POSITIVE_INFINITY }) },
    { name: 'no measurement window', data: response({ window_seconds: null }) },
    { name: 'an empty measurement window', data: response({ window_seconds: 0 }) },
  ])('rejects $name rather than displaying an empty or healthy dashboard', async ({ data }) => {
    transport.get.mockResolvedValueOnce({ data })
    await expect(apiService.getDashboardAnalytics()).rejects.toThrow()
  })

  it.each([
    { cpu_usage_percent: 101 },
    { cpu_usage_percent: '12.5' },
    { simulation_tps: -1 },
    { network_in_bytes_per_second: Number.NaN },
  ])('rejects incompatible measured values: %j', async overrides => {
    transport.get.mockResolvedValueOnce({ data: response(overrides) })
    await expect(apiService.getDashboardAnalytics()).rejects.toThrow()
  })

  it('omits unsupported CPU and network scopes while retaining the independent simulation measurement', async () => {
    transport.get.mockResolvedValueOnce({ data: response({ cpu_scope: 'whole_machine', network_scope: 'host_interfaces' }) })
    expect((await apiService.getDashboardAnalytics()).map(widget => widget.id)).toEqual(['simulation-tps'])
  })

  it('does not infer CPU capacity when the logical processor count is missing', async () => {
    transport.get.mockResolvedValueOnce({ data: response({ logical_cpu_count: null }) })
    expect((await apiService.getDashboardAnalytics()).some(widget => widget.id === 'process-cpu')).toBe(false)
  })

  it('keeps null measurements absent without replacing them by zero', async () => {
    transport.get.mockResolvedValueOnce({ data: response({
      cpu_usage_percent: null, simulation_tps: null,
      network_in_bytes_per_second: null, network_out_bytes_per_second: null,
    }) })
    await expect(apiService.getDashboardAnalytics()).resolves.toEqual([])
  })
})
