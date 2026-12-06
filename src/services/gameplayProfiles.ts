import apiService from './api'

export interface GameplayOptions {
  profile: 'custom' | 'classic_mmorpg' | 'arpg'
  player_damage: 'existing_rules' | 'disabled'
  loot_distribution: 'group_preferences' | 'killer_only'
  group_kill_credit: boolean
  dungeon_player_limit: number
  spawn_protection_seconds: number
  vr_simulation: boolean
  private_dungeons?: boolean
}
export interface GameplaySnapshot {
  schema_version: number
  revision: number
  applied_revision: number
  updated_by: number | null
  options: GameplayOptions
  active_options: GameplayOptions
  restart_required: boolean
}
export interface GameplaySchema {
  schema_version: number
  fields: Array<{
    key: Exclude<keyof GameplayOptions, 'profile'>
    label: string
    kind: 'select' | 'boolean' | 'number'
    choices: Array<{ value: string; label: string }>
    min: number | null
    max: number | null
    application: string
  }>
  presets: Array<{ id: GameplayOptions['profile']; label: string; options: GameplayOptions }>
  unavailable: Array<{ id: string; label: string; reason: string }>
}
export interface GameplayValidation {
  valid: boolean
  revision_matches: boolean
  restart_required: boolean
  options: GameplayOptions
}
const prefix = '/admin/gameplay'
export const gameplayProfiles = {
  async load() {
    const [schema, snapshot] = await Promise.all([
      apiService.get<GameplaySchema>(`${prefix}/schema`),
      apiService.get<GameplaySnapshot>(`${prefix}/config`),
    ])
    if (schema.data.schema_version !== 1 || snapshot.data.schema_version !== 1)
      throw new Error('Version de configuration incompatible')
    return { schema: schema.data, snapshot: snapshot.data }
  },
  async validate(expected_revision: number, options: unknown) {
    return (await apiService.post<GameplayValidation>(`${prefix}/validate`, { expected_revision, options })).data
  },
  async save(expected_revision: number, options: unknown) {
    return (await apiService.post<GameplaySnapshot>(`${prefix}/config`, { expected_revision, options })).data
  },
}
