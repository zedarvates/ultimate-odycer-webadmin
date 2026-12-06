// Synthetic API fixtures, never a server/runtime readiness proof.
export const environmentCatalogFixture = {
  schema_version: 1,
  boot_id: '10',
  visual_ready: true,
  physical_ready: false,
  reason: null,
  zones: [{ world: 0, zone: 7, partition: '0', label: 'Foret de test', content_hash: 'a'.repeat(64) }],
  players: [{ id: '9007199254740993', label: 'Personnage de test', world: 0, zone: 7, partition: '0' }],
  groups: [{ id: 5, label: 'Groupe de test', world: 0, zone: 7, partition: '0' }],
}
export const environmentOptionsFixture = { visual_enabled: false, ttl_seconds: 300,
  max_changed_objects: 256, max_simulations: 16, max_checkpoints: 4, max_participants: 64 }
export const environmentConfigFixture = { schema_version: 1, revision: '7', applied_revision: '7',
  options: environmentOptionsFixture, active_options: environmentOptionsFixture }
export const environmentSimulationFixture = { id: '9007199254740993', world: 0, zone: 7, partition: '0',
  content_hash: 'a'.repeat(64), generation: '2', revision: '4', status: 'running', participants: 2,
  changed_objects: 12, checkpoints: ['3'] }
export const environmentListFixture = { schema_version: 1, entries: [environmentSimulationFixture], next_after_id: null }
