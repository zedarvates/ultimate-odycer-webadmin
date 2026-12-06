import type { DashboardWidgetData } from '../types/api'

export type DashboardWidgetId = 'process-cpu' | 'simulation-tps' | 'network-in' | 'network-out'
export interface DashboardMeasurement { timestamp: string; value: number; window_seconds: number }
export interface RuntimeDashboardWidget extends DashboardWidgetData {
  id: DashboardWidgetId
  type: 'bar'
  dataKey: 'value'
  x_axis_key: 'timestamp'
  data: [DashboardMeasurement]
}
const ids: readonly DashboardWidgetId[] = ['process-cpu', 'simulation-tps', 'network-in', 'network-out']
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || 'error' in value) {
    throw new Error('Réponse du tableau de bord incompatible.')
  }
  return value as Record<string, unknown>
}
function nonnegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}
function measurement(value: unknown, maximum = Infinity): number | null {
  if (value == null) return null
  if (!nonnegative(value) || value > maximum) throw new Error('Mesure du collecteur invalide.')
  return value
}
export function dashboardWidgetSelection(value?: readonly string[]): ReadonlySet<DashboardWidgetId> | null {
  if (value === undefined) return null
  if (!Array.isArray(value)) throw new Error('Sélection de mesures invalide.')
  const selected = new Set<DashboardWidgetId>()
  for (const id of value) {
    if (typeof id !== 'string' || !ids.includes(id as DashboardWidgetId)) {
      throw new Error('Mesure inconnue dans la sélection.')
    }
    selected.add(id as DashboardWidgetId)
  }
  return selected.size ? selected : null
}
export function readDashboardWidgets(raw: unknown): RuntimeDashboardWidget[] {
  const telemetry = record(record(record(raw).dashboard).runtime_telemetry)
  const time = telemetry.measured_at_ms
  const window = telemetry.window_seconds
  if (telemetry.source !== 'runtime_collectors' ||
      !nonnegative(time) || !Number.isSafeInteger(time) || time === 0 || !Number.isFinite(new Date(time).getTime()) ||
      !nonnegative(window) || window === 0) {
    throw new Error('Mesures horodatées du collecteur indisponibles.')
  }
  const timestamp = new Date(time).toISOString()
  const cpu = measurement(telemetry.cpu_usage_percent, 100)
  const tps = measurement(telemetry.simulation_tps)
  const inbound = measurement(telemetry.network_in_bytes_per_second)
  const outbound = measurement(telemetry.network_out_bytes_per_second)
  const processors = telemetry.logical_cpu_count
  const cpuScope = telemetry.cpu_scope === 'process_capacity' &&
    typeof processors === 'number' && Number.isSafeInteger(processors) && processors > 0 && processors <= 0xffff_ffff
  const networkScope = telemetry.network_scope === 'game_and_webadmin_application_bytes'
  const values: [DashboardWidgetId, string, number | null][] = [
    ['process-cpu', 'CPU du processus (% de capacité) — mesure courante', cpuScope ? cpu : null],
    ['simulation-tps', 'TPS de simulation — mesure courante', tps],
    ['network-in', 'Débit applicatif entrant (octets/s) — mesure courante', networkScope ? inbound : null],
    ['network-out', 'Débit applicatif sortant (octets/s) — mesure courante', networkScope ? outbound : null],
  ]
  const widgets: RuntimeDashboardWidget[] = []
  for (const [id, title, value] of values) {
    if (value === null) continue
    const index = widgets.length
    widgets.push({
      id, title, type: 'bar', dataKey: 'value', x_axis_key: 'timestamp',
      data: [{ timestamp, value, window_seconds: window }],
      size: { width: 6, height: 300 },
      position: { x: (index % 2) * 6, y: Math.floor(index / 2) * 300 },
      last_updated: timestamp,
    })
  }
  return widgets
}
