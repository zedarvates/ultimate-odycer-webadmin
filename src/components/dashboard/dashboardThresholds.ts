export const thresholdMin = 1
export const thresholdMax = 99
export const defaultThresholds = { cpu: 85, memory: 90 }

export function thresholdStorageKey(accountId: string | number) {
  return `webadmin.dashboard.thresholds.v1.${accountId}`
}

function validThreshold(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) &&
    value >= thresholdMin && value <= thresholdMax
}

export function readThresholds(key: string): typeof defaultThresholds {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<Record<keyof typeof defaultThresholds, unknown>> | null
    return {
      cpu: validThreshold(saved?.cpu) ? saved.cpu : defaultThresholds.cpu,
      memory: validThreshold(saved?.memory) ? saved.memory : defaultThresholds.memory,
    }
  } catch {
    return defaultThresholds
  }
}
