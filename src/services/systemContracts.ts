export interface ChampionAltar {
  altar_id: number; boss_name: string; region: string; wave: number
  red_candlesticks: number; white_skulls: number; is_boss_active: boolean
}
export interface ParagonStats {
  spawn_paragon_chance_pct: number; total_paragons_mutated: number
  total_paragon_chests_dropped: number; active_paragon_mobs: number
}
export interface FactionWarInfo {
  vice_points: number; virtue_points: number
  cities: { city_name: string; controlling_side: 'Vice' | 'Virtue'; corruption_level: number }[]
}
export interface BodStats {
  total_bods_generated: number; total_bods_completed: number
  crafting_reward_points_distributed: number; active_runic_hammers_count: number
}
export interface PeerlessStats {
  max_instances: number; active_instances_count: number
  instances: { instance_id: number; boss_name: string; leader: string; hp_percent: number; time_remaining_mins: number }[]
}
export interface VirtueStats {
  knights_of_honor_count: number; knights_of_valor_count: number; total_gold_tithed: number; active_shrines_count: number
}
export interface LocalHardwareInfo {
  hostname: string; cpu_model: string; cpu_architecture: string; physical_cores: number; logical_threads: number
  numa_nodes_count: number; has_avx2: boolean; has_avx512: boolean; total_ram_gb: number
  memory_type: string; memory_channel_config: string; memory_speed_mts: number; peak_memory_bandwidth_gbs: number
  gpu_accelerator_type: string; pcie_generation: number; pcie_lanes: number; vram_capacity_gb: number; is_headless_server: boolean
  active_strategy: { memory_strategy: string; threading_strategy: string; compute_strategy: string
    cacheline_alignment_bytes: number; simd_vector_batch_size: number; gpu_compute_offload_enabled: boolean }
}
export interface HardwareClusterNode {
  node_id: number; hostname: string; is_master: boolean; cpu_model: string; ram_gb: number
  ram_channel: string; gpu_type: string; cpu_load_pct: number; ram_load_pct: number; status: string
}
export interface SystemData {
  champions: ChampionAltar[]; paragons: ParagonStats; factions: FactionWarInfo; bods: BodStats
  peerless: PeerlessStats; virtues: VirtueStats; hardware: LocalHardwareInfo; 'cluster-hardware': HardwareClusterNode[]
}
export type SystemResource = keyof SystemData
export interface SystemSnapshot<T> {
  source: 'runtime_collectors'; collector: SystemResource; measured_at_ms: number; data: T
}

type Row = Record<string, unknown>
type Check = (value: unknown) => boolean
const object = (value: unknown): value is Row => !!value && typeof value === 'object' && !Array.isArray(value)
const text: Check = value => typeof value === 'string' && value.trim().length > 0
const boolean: Check = value => typeof value === 'boolean'
const number: Check = value => typeof value === 'number' && Number.isFinite(value) && value >= 0
const integer: Check = value => number(value) && Number.isSafeInteger(value)
const positiveId: Check = value => integer(value) && (value as number) > 0
const percent: Check = value => number(value) && (value as number) <= 100
const bounded = (max: number): Check => value => integer(value) && (value as number) <= max
const shape = (rules: Record<string, Check>): Check => value => object(value) && Object.entries(rules).every(([key, check]) => check(value[key]))
const list = (check: Check): Check => value => Array.isArray(value) && value.every(check)
const counters = (...keys: string[]) => Object.fromEntries(keys.map(key => [key, integer]))
const words = (...keys: string[]) => Object.fromEntries(keys.map(key => [key, text]))

const schemas: Record<SystemResource, Check> = {
  champions: list(shape({ altar_id: positiveId, boss_name: text, region: text, wave: bounded(4), red_candlesticks: bounded(16), white_skulls: bounded(4), is_boss_active: boolean })),
  paragons: shape({ spawn_paragon_chance_pct: percent, ...counters('total_paragons_mutated', 'total_paragon_chests_dropped', 'active_paragon_mobs') }),
  factions: shape({ ...counters('vice_points', 'virtue_points'), cities: list(shape({ city_name: text, controlling_side: value => value === 'Vice' || value === 'Virtue', corruption_level: percent })) }),
  bods: shape(counters('total_bods_generated', 'total_bods_completed', 'crafting_reward_points_distributed', 'active_runic_hammers_count')),
  peerless: value => shape({ ...counters('max_instances', 'active_instances_count'), instances: list(shape({ instance_id: positiveId, boss_name: text, leader: text, hp_percent: percent, time_remaining_mins: integer })) })(value)
    && object(value) && (value.instances as unknown[]).length === value.active_instances_count && (value.active_instances_count as number) <= (value.max_instances as number),
  virtues: shape({ ...counters('knights_of_honor_count', 'knights_of_valor_count', 'total_gold_tithed'), active_shrines_count: bounded(8) }),
  hardware: shape({ ...words('hostname', 'cpu_model', 'cpu_architecture', 'memory_type', 'memory_channel_config', 'gpu_accelerator_type'),
    ...counters('physical_cores', 'logical_threads', 'numa_nodes_count', 'memory_speed_mts', 'pcie_generation', 'pcie_lanes'),
    total_ram_gb: number, peak_memory_bandwidth_gbs: number, vram_capacity_gb: number, has_avx2: boolean, has_avx512: boolean, is_headless_server: boolean,
    active_strategy: shape({ ...words('memory_strategy', 'threading_strategy', 'compute_strategy'), ...counters('cacheline_alignment_bytes', 'simd_vector_batch_size'), gpu_compute_offload_enabled: boolean }) }),
  'cluster-hardware': list(shape({ node_id: positiveId, ...words('hostname', 'cpu_model', 'ram_channel', 'gpu_type', 'status'), is_master: boolean, ram_gb: number, cpu_load_pct: percent, ram_load_pct: percent })),
}

// Successful snapshots are a contract for a future authoritative collector.
// Old unlabelled examples, HTML fallbacks and unavailable envelopes are rejected.
export function readSystemSnapshot<K extends SystemResource>(resource: K, value: unknown): SystemSnapshot<SystemData[K]> {
  if (!object(value) || value.source !== 'runtime_collectors' || value.collector !== resource
    || !positiveId(value.measured_at_ms) || !Number.isFinite(new Date(value.measured_at_ms as number).getTime())
    || !schemas[resource](value.data)) throw new Error('Contrat de mesure système invalide ou sans provenance vérifiée.')
  return { source: 'runtime_collectors', collector: resource, measured_at_ms: value.measured_at_ms as number, data: value.data as SystemData[K] }
}

export function systemReadError(error: unknown): string {
  const response = object(error) && object(error.response) ? error.response : undefined
  switch (response?.status) {
    case 401: return 'Authentification requise ou session expirée.'
    case 403: return 'Accès refusé pour cette lecture.'
    case 404: return 'Route de lecture indisponible sur cette version du serveur.'
    case 501: return 'Collecteur non raccordé ; aucune mesure disponible.'
  }
  if (typeof response?.status === 'number' && response.status >= 500) return 'Erreur du serveur ; lecture indisponible.'
  if (error instanceof Error && error.message.startsWith('Contrat de mesure')) return error.message
  return 'Service inaccessible ; aucune mesure ne peut être confirmée.'
}
