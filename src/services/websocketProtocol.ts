export interface WebSocketMessage {
  type: string;
  data: unknown;
  timestamp: number;
}

export function normalizeWebSocketMessage(raw: unknown): WebSocketMessage | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const message = raw as Record<string, unknown>;
  if (typeof message.type !== 'string') return null;
  return {
    type: message.type,
    data: message.data === undefined ? message.payload : message.data,
    timestamp: typeof message.timestamp === 'number' && Number.isFinite(message.timestamp) ? message.timestamp : 0,
  };
}

export function subscriptionMessages(topics: readonly string[]) {
  return [...new Set(topics)].filter(Boolean).map(topic => ({ action: 'subscribe', topic }));
}

const numeric = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;

export function readLiveMetrics(data: unknown) {
  const object = (value: unknown): Record<string, unknown> =>
    value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
  const payload = object(data), performance = object(payload.performance), status = object(payload.server_status);
  const cpu = numeric(status.cpu_usage), memory = numeric(status.memory_usage);
  // Zig's advanced monitor is updated once per second; its fps is the
  // supervision frequency, not a measured game simulation tick rate.
  return {
    supervisionHz: numeric(performance.fps),
    cpu: cpu === null ? null : cpu * 100,
    memory: memory === null ? null : memory * 100,
    uptime: numeric(status.uptime_seconds),
    players: numeric(status.active_players),
  };
}
