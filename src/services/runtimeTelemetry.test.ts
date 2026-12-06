import { describe, expect, it } from 'vitest'
import { runtimeTelemetry } from './runtimeTelemetry'
describe('native runtime telemetry interpretation', () => {
  it('keeps measured WebAdmin CPU and host memory without converting supervision cadence into game TPS', () => {
    const value = runtimeTelemetry({ source: 'standalone_webadmin', measured_at_ms: 1234, cpu_usage_percent: 3.5, memory_usage_percent: 54, memory_used_mb: 12000, simulation_tps: 0, performance: { fps: 1 } }, 1250)
    expect(value).toEqual({ scope: 'standalone_webadmin', measuredAt: 1234, cpuPercent: 3.5, memoryPercent: 54, memoryUsedMb: 12000, tps: null })
  })
  it('never interprets legacy game supervision fields as simulation TPS', () => {
    expect(runtimeTelemetry({ server_status: { cpu_usage: .2, memory_usage: .5 }, performance: { tick_rate: 19.8 } }, 1234))
      .toEqual({ scope: 'game_runtime', measuredAt: 1234, cpuPercent: 20, memoryPercent: 50, memoryUsedMb: null, tps: null })
  })
  it('uses completed simulation ticks from the measured runtime window despite a conflicting legacy tick rate', () => {
    expect(runtimeTelemetry({ runtime_telemetry: { source: 'runtime_collectors', measured_at_ms: 1200, window_seconds: 1, simulation_tps: 19.8, cpu_usage_percent: 2 },
      server_status: { cpu_usage: .5, memory_usage: .4 }, performance: { tick_rate: 1 } }, 1234))
      .toEqual({ scope: 'game_runtime', measuredAt: 1200, cpuPercent: 2, memoryPercent: 40, memoryUsedMb: null, tps: 19.8 })
  })
  it.each([null, [], {}, { source: 'standalone_webadmin', cpu_usage_percent: NaN, memory_usage_percent: 101 }, { server_status: { cpu_usage: -1 } }])('refuses unavailable or invalid measurements: %j', value => {
    expect(runtimeTelemetry(value, 1234)).toBeNull()
  })
})
