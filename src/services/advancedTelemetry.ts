import type { DashboardWidgetData } from '../types/api';
const object = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
export const measuredNumber = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
const percent = (value: unknown) => { const n = measuredNumber(value); return n !== null && n <= 100 ? n : null; };
function sourced(raw: unknown, source: string) {
  const data = object(raw);
  if (data.source !== source) throw new Error('Source de télémétrie indisponible');
  return data;
}
export function readResources(raw: unknown) {
  const data = sourced(raw, 'local_runtime');
  const total = measuredNumber(data.memory_total_bytes), used = measuredNumber(data.memory_used_bytes);
  const diskTotal = measuredNumber(data.disk_total_bytes), diskUsed = measuredNumber(data.disk_used_bytes);
  return {
    memoryTotal: total,
    memoryUsed: total !== null && used !== null && used <= total ? used : null,
    memoryPercent: percent(data.memory_usage_percent),
    diskTotal,
    diskUsed: diskTotal !== null && diskUsed !== null && diskUsed <= diskTotal ? diskUsed : null,
    cpu: percent(data.cpu_usage_percent),
  };
}
export function readPerformance(raw: unknown) {
  const data = sourced(raw, 'local_runtime'), loop = object(data.runtime_loop);
  return { supervisionHz: measuredNumber(loop.observed_update_hz), supervisionPeriodMs: measuredNumber(loop.frame_time_ms) };
}
export function readDatabase(raw: unknown) {
  const data = sourced(raw, 'database_probe');
  const latency = measuredNumber(data.average_query_time_ms);
  return { available: data.status === 'available' && latency !== null, latency: data.status === 'available' ? latency : null, players: measuredNumber(data.total_players) };
}
export function readRuntime(raw: unknown) {
  const data = object(raw), server = object(data.server_metrics);
  const timestamp = measuredNumber(server.timestamp);
  if (timestamp === null || timestamp <= 0 || timestamp > 8640000000000) throw new Error('Horodatage serveur absent');
  return { timestamp: timestamp * 1000, players: measuredNumber(server.active_players), npcs: measuredNumber(server.active_npcs), uptime: measuredNumber(server.uptime_seconds) };
}
export function readRuntimeCollectors(raw: unknown) {
  const data = object(raw), timestamp = measuredNumber(data.measured_at_ms), window = measuredNumber(data.window_seconds);
  const valid = data.source === 'runtime_collectors' && timestamp !== null && timestamp > 0 && window !== null && window > 0;
  const logicalCpus = measuredNumber(data.logical_cpu_count);
  const cpuScope = data.cpu_scope === 'process_capacity' && logicalCpus !== null && Number.isInteger(logicalCpus) && logicalCpus > 0;
  const networkScope = data.network_scope === 'game_and_webadmin_application_bytes';
  const counter = (value: unknown) => { const n = measuredNumber(value); return n !== null && Number.isSafeInteger(n) ? n : null; };
  const pressure = object(data.world_input_pressure);
  const pressureValues = {
    deferred: counter(pressure.deferred_total), resumed: counter(pressure.resumed_total),
    expired: counter(pressure.expired_total), registrationRefused: counter(pressure.registration_refused_total),
  };
  return {
    worldInputPressure: valid && pressure.scope === 'process_lifetime'
      && Object.values(pressureValues).every(value => value !== null) ? pressureValues : null,
    collectorTimestamp: valid ? timestamp : null,
    measurementWindowSeconds: valid ? window : null,
    logicalCpus: valid && cpuScope ? logicalCpus : null,
    processCpu: valid && cpuScope ? percent(data.cpu_usage_percent) : null,
    simulationTps: valid ? measuredNumber(data.simulation_tps) : null,
    simulationTicks: valid ? counter(data.simulation_ticks_total) : null,
    networkInBps: valid && networkScope ? measuredNumber(data.network_in_bytes_per_second) : null,
    networkOutBps: valid && networkScope ? measuredNumber(data.network_out_bytes_per_second) : null,
    networkInTotal: valid && networkScope ? counter(data.network_in_bytes_total) : null,
    networkOutTotal: valid && networkScope ? counter(data.network_out_bytes_total) : null,
  };
}
export function readDashboardWidgets(raw: unknown): DashboardWidgetData[] {
  const dashboard = object(object(raw).dashboard);
  const live = readAdvancedLiveMetrics(dashboard);
  if (!live || live.collectorTimestamp === null) throw new Error('Mesures horodatées du tableau de bord indisponibles dans cette version du serveur.');
  const timestamp = new Date(live.collectorTimestamp).toISOString();
  const values: [string, string, number | null][] = [
    ['process-cpu', 'CPU du processus (%) — mesure courante', live.processCpu],
    ['simulation-tps', 'TPS de simulation — mesure courante', live.simulationTps],
    ['network-in', 'Débit applicatif entrant (octets/s) — mesure courante', live.networkInBps],
    ['network-out', 'Débit applicatif sortant (octets/s) — mesure courante', live.networkOutBps],
  ];
  return values.flatMap(([id, title, value], index) => value === null ? [] : [{ id, title, type: 'bar' as const, dataKey: 'value', x_axis_key: 'timestamp', data: [{ timestamp, value }], size: { width: 6, height: 4 }, position: { x: (index % 2) * 6, y: Math.floor(index / 2) * 4 }, last_updated: timestamp }]);
}
export function readAdvancedLiveMetrics(raw: unknown) {
  const data = object(raw), server = object(data.server_status), vr = object(data.vr_status), performance = object(data.performance);
  if (!Object.keys(server).length || !Object.keys(performance).length) return null;
  const memory = measuredNumber(server.memory_usage);
  // Existing binaries serialize Zig's managed array; newer ones emit a plain array.
  const alerts = Array.isArray(data.recent_alerts) ? data.recent_alerts : object(data.recent_alerts).items;
  return {
    ...readRuntimeCollectors(data.runtime_telemetry),
    memoryPercent: memory !== null && memory <= 1 ? memory * 100 : null,
    players: measuredNumber(server.active_players),
    uptime: measuredNumber(server.uptime_seconds),
    supervisionHz: measuredNumber(performance.fps),
    vrPlayers: measuredNumber(vr.active_vr_players),
    spellCasters: measuredNumber(vr.active_spell_casters),
    vrLatency: measuredNumber(vr.avg_latency_vr_ms),
    hapticPulses: measuredNumber(vr.total_haptic_pulses_sent),
    alerts: Array.isArray(alerts) ? alerts.flatMap(value => {
      const alert = object(value);
      return typeof alert.title === 'string' && typeof alert.message === 'string' && ['info', 'warning', 'critical'].includes(String(alert.severity))
        ? [{ title: alert.title, message: alert.message, severity: String(alert.severity) }] : [];
    }) : null,
  };
}
