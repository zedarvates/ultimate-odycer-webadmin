export interface RuntimeTelemetryPoint {
  measuredAt: number
  cpuPercent: number | null
  memoryPercent: number | null
  memoryUsedMb: number | null
  tps: number | null
  scope: 'standalone_webadmin' | 'game_runtime'
}
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
const measured = (value: unknown, max = Infinity): number | null => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max ? value : null
const fractionPercent = (value: unknown) => { const result = measured(value, 1); return result === null ? null : result * 100 }

export function runtimeTelemetry(payload: unknown, timestamp?: number): RuntimeTelemetryPoint | null {
  const data = record(payload)
  const standalone = data.source === 'standalone_webadmin'
  const status = record(data.server_status)
  const runtime = record(data.runtime_telemetry)
  const sampled = runtime.source === 'runtime_collectors' && (measured(runtime.window_seconds) ?? 0) > 0
    && (measured(runtime.measured_at_ms) ?? 0) > 0
  const point: RuntimeTelemetryPoint = {
    measuredAt: measured(data.measured_at_ms) ?? (sampled ? measured(runtime.measured_at_ms) : null) ?? measured(timestamp) ?? 0,
    cpuPercent: standalone ? measured(data.cpu_usage_percent, 100) : sampled ? measured(runtime.cpu_usage_percent, 100) : fractionPercent(status.cpu_usage),
    memoryPercent: standalone ? measured(data.memory_usage_percent, 100) : fractionPercent(status.memory_usage),
    memoryUsedMb: measured(data.memory_used_mb),
    // Legacy performance.fps/tick_rate describe supervision and are never simulation TPS.
    tps: !standalone && sampled ? measured(runtime.simulation_tps) : null,
    scope: standalone ? 'standalone_webadmin' : 'game_runtime',
  }
  return point.measuredAt > 0 && [point.cpuPercent, point.memoryPercent, point.memoryUsedMb, point.tps].some(value => value !== null) ? point : null
}

export function telemetryScope(scope: RuntimeTelemetryPoint['scope']): string {
  return scope === 'standalone_webadmin'
    ? 'Mesures locales : CPU du processus WebAdmin et mémoire physique de la machine. La cadence du jeu est indisponible sur ce flux.'
    : 'Mesures reçues du serveur de jeu.'
}
