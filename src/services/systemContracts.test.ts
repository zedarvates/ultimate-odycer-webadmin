import { describe, expect, it } from 'vitest'
import { readSystemSnapshot, systemReadError } from './systemContracts'
import type { SystemResource } from './systemContracts'

const measured = (collector: SystemResource, data: unknown) => ({ source: 'runtime_collectors', collector, measured_at_ms: 1793090000000, data })
const samples = {
  champions: [],
  paragons: { spawn_paragon_chance_pct: 0, total_paragons_mutated: 0, total_paragon_chests_dropped: 0, active_paragon_mobs: 0 },
  factions: { vice_points: 0, virtue_points: 0, cities: [] },
  bods: { total_bods_generated: 0, total_bods_completed: 0, crafting_reward_points_distributed: 0, active_runic_hammers_count: 0 },
  peerless: { max_instances: 1, active_instances_count: 0, instances: [] },
  virtues: { knights_of_honor_count: 0, knights_of_valor_count: 0, total_gold_tithed: 0, active_shrines_count: 0 },
  hardware: { hostname: 'fixture-host', cpu_model: 'fixture-cpu', cpu_architecture: 'x64', physical_cores: 4, logical_threads: 8,
    numa_nodes_count: 1, has_avx2: true, has_avx512: false, total_ram_gb: 16, memory_type: 'fixture', memory_channel_config: 'fixture',
    memory_speed_mts: 0, peak_memory_bandwidth_gbs: 0, gpu_accelerator_type: 'none', pcie_generation: 0, pcie_lanes: 0, vram_capacity_gb: 0, is_headless_server: true,
    active_strategy: { memory_strategy: 'fixture', threading_strategy: 'fixture', compute_strategy: 'fixture', cacheline_alignment_bytes: 64, simd_vector_batch_size: 1, gpu_compute_offload_enabled: false } },
  'cluster-hardware': [],
}
describe('measured system contracts', () => {
  it.each(Object.keys(samples) as SystemResource[])('preserves measured zero and empty results for %s', resource => {
    const value = measured(resource, samples[resource])
    expect(readSystemSnapshot(resource, value)).toEqual(value)
  })
  it.each([null, [], {}, '<html>SPA</html>', { source: 'unavailable', code: 501 }, { ...measured('champions', []), measured_at_ms: NaN }, { ...measured('champions', []), measured_at_ms: -1 }, { ...measured('champions', []), source: 'demo' }])('rejects unconfirmed envelope %j', value => {
    expect(() => readSystemSnapshot('champions', value)).toThrow(/Contrat de mesure/)
  })
  it.each([
    ['paragons', { ...samples.paragons, spawn_paragon_chance_pct: 101 }],
    ['bods', { ...samples.bods, total_bods_completed: -1 }],
    ['peerless', { ...samples.peerless, active_instances_count: 1 }],
    ['virtues', { ...samples.virtues, active_shrines_count: 9 }],
    ['hardware', { ...samples.hardware, active_strategy: null }],
    ['cluster-hardware', [{ node_id: 1, hostname: 'fixture', is_master: true, cpu_model: 'fixture', ram_gb: 16, ram_channel: 'fixture', gpu_type: 'none', cpu_load_pct: NaN, ram_load_pct: 0, status: 'unknown' }]],
    ['champions', [{ altar_id: 1, boss_name: 'fixture', region: 'Nord', wave: 99, red_candlesticks: 0, white_skulls: 0, is_boss_active: false }]],
  ] as const)('rejects malformed %s data', (resource, data) => {
    expect(() => readSystemSnapshot(resource, measured(resource, data))).toThrow()
  })
  it.each([401, 403, 404, 500, 501])('keeps error %s distinguishable', status => {
    const message = systemReadError({ response: { status } })
    const others = [401, 403, 404, 500, 501].filter(other => other !== status)
    expect(others.every(other => systemReadError({ response: { status: other } }) !== message)).toBe(true)
    expect(message).not.toMatch(/0 joueurs|aucun.*observé/i)
  })
  it('separates transport failures from contract failures', () => {
    expect(systemReadError(new Error('Network error'))).toMatch(/inaccessible/)
    expect(systemReadError(new Error('Contrat de mesure système invalide.'))).toMatch(/Contrat de mesure/)
  })
})
