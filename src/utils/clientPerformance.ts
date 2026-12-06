import { apiService } from '../services/api';

const DATA_GRID_CHUNK_TOKEN = 'MonitoringDataGrid-';
const MAX_DURATION_MS = 120_000;
const MAX_TRANSFER_SIZE_BYTES = 10 * 1024 * 1024;

let dataGridLoadStartedAt: number | null = null;
let dataGridLoadReported = false;

const clampInteger = (value: number, minimum: number, maximum: number) =>
  Math.min(maximum, Math.max(minimum, Math.round(value)));

export const markMonitoringDataGridLoadStart = () => {
  if (!import.meta.env.PROD || typeof performance === 'undefined' || dataGridLoadStartedAt !== null) {
    return;
  }

  dataGridLoadStartedAt = performance.now();
};

export const reportMonitoringDataGridLoaded = () => {
  if (
    !import.meta.env.PROD
    || typeof performance === 'undefined'
    || dataGridLoadStartedAt === null
    || dataGridLoadReported
  ) {
    return;
  }

  dataGridLoadReported = true;
  const durationMs = clampInteger(performance.now() - dataGridLoadStartedAt, 1, MAX_DURATION_MS);
  const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
  const dataGridResource = resources.find((entry) => entry.name.includes(DATA_GRID_CHUNK_TOKEN));
  const transferSizeBytes = clampInteger(
    dataGridResource?.transferSize ?? 0,
    0,
    MAX_TRANSFER_SIZE_BYTES,
  );

  void apiService.reportClientPerformance({
    schema_version: 1,
    event: 'monitoring_data_grid_loaded',
    duration_ms: durationMs,
    transfer_size_bytes: transferSizeBytes,
  }).catch(() => undefined);
};
