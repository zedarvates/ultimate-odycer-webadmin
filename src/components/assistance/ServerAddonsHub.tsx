import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  Divider,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  IconButton,
  InputAdornment,
  LinearProgress,
  Paper,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import {
  AccountTree as LifecycleIcon,
  Apps as CatalogIcon,
  CheckCircle as CheckIcon,
  Close as ClearSearchIcon,
  CloudDone as ConnectedIcon,
  CloudOff as PreviewIcon,
  Extension as AddonIcon,
  Hub as AdapterIcon,
  Inventory2 as PackageIcon,
  Lock as LockIcon,
  Memory as RuntimeIcon,
  Policy as PolicyIcon,
  Public as CoverageIcon,
  Refresh as RefreshIcon,
  RocketLaunch as DeployIcon,
  Search as SearchIcon,
  Security as SecurityIcon,
  Speed as BudgetIcon,
  FactCheck as AuditIcon,
  DeleteForever as PurgeIcon,
  VerifiedUser as SignedIcon,
  WarningAmber as WarningIcon,
} from '@mui/icons-material'
import apiService from '../../services/api'
import { sha256 } from '../../services/sha256'
import '../../i18n/addonRegistration'
import '../../i18n/addonZip'
import AddonManifestDialog from './AddonManifestDialog'
import type { AddonManifestUpload } from './AddonManifestDialog'
import { filterAddonCatalog } from './addonCatalogSearch'
import { readWebAdminRateLimit, saveWebAdminRateLimit, webAdminRetryDeadline } from '../../utils/webAdminRateLimit'
import { readSavedRegistration, registrationScope, saveRegistration, updateSavedRegistration } from './pendingAddonRegistration'
import type { ManifestIdentity, SavedRegistration } from './pendingAddonRegistration'
import { clearPackageAttempt, readPackageAttempts, savePackageAttempt } from './pendingAddonPackage'
import type { PackageAttempt, PackageTarget } from './pendingAddonPackage'
import { clearLifecycleReadback, readLifecycleReadbacks, saveLifecycleReadback } from './pendingAddonLifecycle'
import type { LifecycleReadback, LifecycleResult, TransitionReadback } from './pendingAddonLifecycle'
const PublishedAddonCatalog = lazy(() => import('./PublicAddonCatalog'))

type AddonStatus = 'active' | 'registered' | 'disabled' | 'available' | 'maintenance' | 'blocked'
type TrustLevel = 'verified' | 'review' | 'unsigned'
type PackageStatus = 'admitted' | 'missing' | 'rejected'
type DataSource = 'server' | 'preview'

interface RemoteAddon {
  id: string
  name: string
  status: string
  version?: string
  engine_api?: string
  publisher?: string
  package_sha256?: string
  signature_status?: string
  signature_reason?: string
  signature_checked_at?: number
  package_status?: string
  package_reason?: string
  package_checked_at?: number
  package_size_bytes?: number
  package_entry_count?: number
  package_uncompressed_bytes?: number
  capabilities?: string[]
  permissions?: string[]
  cpu_budget_ms?: number
  memory_budget_mb?: number
  registered_at?: number
  updated_at?: number
}

interface AddonMutations {
  register?: boolean
  package?: boolean
  package_health?: boolean
  package_backup?: boolean
  package_history?: boolean
  package_storage?: boolean
  quarantine_overview?: boolean
  package_restore?: boolean
  package_purge?: boolean | string
  candidate?: boolean
  candidate_stage?: boolean | string
  verify?: boolean
  enable?: boolean | string
  disable?: boolean
  uninstall?: boolean
  signature_verification?: boolean | 'configured' | 'unconfigured' | 'invalid'
  package_execution?: boolean
}

interface PackageLimits {
  archive_bytes: number
  uncompressed_bytes: number
  entries: number
  compression_ratio: number
  sbom_bytes?: number
  sbom_components?: number
}

interface PackageHealthResponse {
  success: boolean
  id: string
  package_status: PackageStatus
  package_reason: string
  healthy: boolean
  archive_verified: boolean
  contents_verified: boolean
  archive_size_bytes: number
  file_count: number
  uncompressed_size_bytes: number
  orphan_entries: number
  sbom_status: 'not_verified' | 'not_present' | 'verified_structure'
  sbom_format: 'none' | 'cyclonedx_json' | 'spdx_json' | 'spdx_json_ld'
  sbom_spec_version: string
  sbom_sha256: string
  sbom_component_count: number
  sbom_ready: boolean
  package_execution: false
}

interface CandidateResponse {
  success: boolean
  id: string
  candidate_status: 'missing' | 'staged' | 'rejected' | 'blocked'
  candidate_reason: string
  healthy: boolean
  artifact_verified: boolean
  package_sha256?: string
  archive_size_bytes?: number
  inventory_sha256?: string
  sbom_sha256?: string
  sbom_format?: 'cyclonedx_json' | 'spdx_json' | 'spdx_json_ld'
  sbom_spec_version?: string
  target: 'sandbox'
  approval_status: 'not_requested' | 'awaiting_human_approval'
  execution_status: 'not_executed'
  canary_status: 'not_started'
  immutable_policy?: 'content_addressed_no_overwrite'
  artifact_name?: string
  staged_at?: number
  idempotent?: boolean
  package_execution: false
}

interface TrustStoreStatus {
  state: 'configured' | 'unconfigured' | 'invalid'
  total_publishers: number
  trusted_publishers: number
}

interface AddonsResponse {
  success: boolean
  contract_version?: string
  addons?: RemoteAddon[]
  genre_addons?: RemoteAddon[]
  mutations?: AddonMutations
  trust_store?: TrustStoreStatus
  package_limits?: PackageLimits
}

interface AddonRegistrationResponse {
  success: boolean
  status: string
  id: string
  signature_status: string
  quarantined: boolean
}

interface AddonVerificationResponse {
  success: boolean
  id: string
  signature_reason: string
  package_reason: string
  activation_ready: boolean
  auto_disabled: boolean
}

interface PackageAdmissionResponse {
  success: boolean
  id: string
  package_status: PackageStatus
  idempotent?: boolean
}

interface PackageBackup {
  success: boolean
  backup_format: 'uo-addon-backup-v1'
  id: string
  version: string
  package_sha256: string
  manifest_json: string
  archive_base64: string
}

interface PackageHistoryEntry {
  timestamp_ms: number
  collision_index: number
  history_key?: string | null
  version: string
  package_sha256: string
  archive_available: boolean
  archive_size_bytes?: number | null
}

interface PackageHistory {
  success: boolean
  id: string
  versions: PackageHistoryEntry[]
  available_archives?: number
  listed_archive_bytes?: number
}

interface VerifiedRestoreBackup {
  id: string
  version: string
  package_sha256: string
  manifest: Uint8Array<ArrayBuffer>
  archive: Uint8Array<ArrayBuffer>
}

interface RestoreSelection {
  fileName: string
  backup: VerifiedRestoreBackup
  current: { version: string; package_sha256: string } | null
}

interface PackageRestoreResponse {
  success: boolean
  id: string
  version: string
  package_sha256: string
  status: 'registered' | 'disabled'
  package_status: PackageStatus
  package_execution: boolean
}

const restoreMemberLimit = 4 * 1024 * 1024

type RestoreReadError = 'restoreBackupTooLarge' | 'restoreBackupFormat' | 'restoreBackupIdentity'
  | 'restoreBackupMemberLimit' | 'restoreBackupArchiveSize' | 'restoreBackupArchiveEncoding' | 'restoreBackupHashMismatch'
  | 'restoreBackupInvalidJson' | 'restoreBackupUnreadable'

type RestoreErrorKey = RestoreReadError | 'restoreRegistryUnconfirmed' | 'restoreTargetChanged'
  | 'restoreTargetActive' | 'restoreSignatureUntrusted' | 'restoreUnconfirmed'

const restoreErrorKeys: Readonly<Partial<Record<string, RestoreErrorKey>>> = {
  RestoreTargetChanged: 'restoreTargetChanged',
  RestoreTargetActive: 'restoreTargetActive',
  backup_signature_untrusted: 'restoreSignatureUntrusted',
}

class BackupReadError extends Error {
  readonly key: RestoreReadError

  constructor(key: RestoreReadError) {
    super(key)
    this.key = key
  }
}

async function readAddonBackup(file: File): Promise<VerifiedRestoreBackup> {
  if (file.size > 16 * 1024 * 1024) throw new BackupReadError('restoreBackupTooLarge')
  const backup = JSON.parse(await file.text()) as Partial<PackageBackup> | null
  if (backup?.success !== true || backup.backup_format !== 'uo-addon-backup-v1'
      || typeof backup.id !== 'string' || !/^addon_[a-z\d_-]{1,90}$/i.test(backup.id) || !backup.id.startsWith('addon_')
      || typeof backup.version !== 'string' || !backup.version || backup.version.length > 64
      || typeof backup.package_sha256 !== 'string' || !/^[a-f\d]{64}$/i.test(backup.package_sha256)
      || typeof backup.manifest_json !== 'string' || !backup.manifest_json
      || typeof backup.archive_base64 !== 'string' || !backup.archive_base64) {
    throw new BackupReadError('restoreBackupFormat')
  }
  const manifest = new TextEncoder().encode(backup.manifest_json)
  if (manifest.byteLength > restoreMemberLimit || backup.archive_base64.length > 4 * Math.ceil(restoreMemberLimit / 3)) {
    throw new BackupReadError('restoreBackupMemberLimit')
  }
  const identity = JSON.parse(backup.manifest_json)
  if (identity?.id !== backup.id || identity.version !== backup.version
      || typeof identity.package_sha256 !== 'string'
      || identity.package_sha256.toLowerCase() !== backup.package_sha256.toLowerCase()) {
    throw new BackupReadError('restoreBackupIdentity')
  }
  let archive: Uint8Array<ArrayBuffer>
  try {
    archive = Uint8Array.from(atob(backup.archive_base64), (byte) => byte.charCodeAt(0))
  } catch {
    throw new BackupReadError('restoreBackupArchiveEncoding')
  }
  if (!archive.byteLength || archive.byteLength > restoreMemberLimit) throw new BackupReadError('restoreBackupArchiveSize')
  if (await sha256(archive.buffer) !== backup.package_sha256.toLowerCase()) {
    throw new BackupReadError('restoreBackupHashMismatch')
  }
  return { id: backup.id, version: backup.version, package_sha256: backup.package_sha256, manifest, archive }
}

function makeRestoreBody({ backup, current }: RestoreSelection): Blob {
  const confirmation = new TextEncoder().encode(JSON.stringify(current))
  const header = new DataView(new ArrayBuffer(8))
  header.setUint32(0, confirmation.byteLength, true)
  header.setUint32(4, backup.manifest.byteLength, true)
  return new Blob([header.buffer, confirmation, backup.manifest, backup.archive], { type: 'application/octet-stream' })
}

interface AddonProfile {
  id: string
  name: string
  version: string
  category: string
  summary: string
  status: AddonStatus
  trust: TrustLevel
  runtime: string
  gameFamilies: string[]
  permissions: string[]
  capabilities: string[]
  restart: string
  cpuBudget: string
  memoryBudget: string
  trustReason: string
  packageStatus: PackageStatus
  packageReason: string
  packageSize: string
  packageEntries: string
  packageUncompressed: string
  packageSha256: string
  lastVerified: string
}

interface AddonQueryResult {
  source: DataSource
  records: RemoteAddon[]
  contractVersion?: string
  mutations?: AddonMutations
  trustStore?: TrustStoreStatus
  packageLimits?: PackageLimits
}

type RegistrationOutcome = 'registered' | 'verified' | 'quarantined' | 'readback'
type PendingRegistration = SavedRegistration & { outcome: RegistrationOutcome }
type RegistrationNotice = {
  id: string
  outcome: RegistrationOutcome | 'identityMismatch' | 'notFound' | 'restored'
  version?: string
  severity?: 'warning'
} | { pending: PendingRegistration }

function isRegisteredManifest(registry: AddonQueryResult | undefined, manifest: ManifestIdentity) {
  return registry?.source === 'server' && registry.records.some((entry) =>
    entry.id === manifest.id && entry.version === manifest.version
    && entry.package_sha256?.toLowerCase() === manifest.packageSha256.toLowerCase(),
  )
}

interface CoverageDomain {
  id: string
  label: string
  detail: string
  status: 'ready' | 'partial' | 'contract' | 'proxy'
}

const PREVIEW_PACKAGE_LIMITS: PackageLimits = {
  archive_bytes: 4 * 1024 * 1024,
  uncompressed_bytes: 64 * 1024 * 1024,
  entries: 512,
  compression_ratio: 100,
  sbom_bytes: 512 * 1024,
  sbom_components: 4096,
}

const PREVIEW_RECORDS: RemoteAddon[] = [
  { id: 'addon_mmorpg_world', name: 'Profil MMORPG — Monde persistant', status: 'active', package_sha256: '4a'.repeat(32), signature_status: 'verified', signature_reason: 'verified', signature_checked_at: 1786147200, package_status: 'admitted', package_reason: 'artifacts_verified', package_checked_at: 1786147200, package_size_bytes: 1887437, package_entry_count: 84, package_uncompressed_bytes: 11744051 },
  { id: 'addon_fps_tactical', name: 'Profil FPS tactique', status: 'available', package_sha256: '5b'.repeat(32), signature_status: 'pending', signature_reason: 'unknown_key', package_status: 'missing', package_reason: 'package_not_uploaded' },
  { id: 'addon_rpg_2d', name: 'Profil RPG 2D / Top-Down', status: 'available', package_sha256: '6c'.repeat(32), signature_status: 'verified', signature_reason: 'verified', signature_checked_at: 1786147200, package_status: 'admitted', package_reason: 'artifacts_verified', package_size_bytes: 786432, package_entry_count: 42, package_uncompressed_bytes: 4194304 },
  { id: 'addon_rpg_25d', name: 'Profil RPG 2.5D isométrique', status: 'active', package_sha256: '7d'.repeat(32), signature_status: 'verified', signature_reason: 'verified', signature_checked_at: 1786147200, package_status: 'admitted', package_reason: 'artifacts_verified', package_size_bytes: 1572864, package_entry_count: 67, package_uncompressed_bytes: 9437184 },
  { id: 'addon_platformer_mobile', name: 'Profil Plateformer & Mobile', status: 'blocked', package_sha256: '8e'.repeat(32), signature_status: 'rejected', signature_reason: 'key_expired', signature_checked_at: 1786147200, package_status: 'rejected', package_reason: 'archive_tampered', package_size_bytes: 524288, package_entry_count: 0 },
  { id: 'addon_roguelite', name: 'Profil Rogue-lite procédural', status: 'available', package_sha256: '9f'.repeat(32), signature_status: 'pending', signature_reason: 'trust_store_unavailable', package_status: 'admitted', package_reason: 'artifacts_verified', package_size_bytes: 1048576, package_entry_count: 58, package_uncompressed_bytes: 7340032 },
]

const PROFILE_METADATA: Record<string, Omit<AddonProfile, 'id' | 'name' | 'status' | 'packageStatus' | 'packageReason' | 'packageSize' | 'packageEntries' | 'packageUncompressed' | 'packageSha256'>> = {
  addon_mmorpg_world: {
    version: '2.3.1',
    category: 'Persistent world',
    summary: 'Adaptateur de référence pour shards, contenu versionné, économie et LiveOps MMORPG.',
    trust: 'verified',
    runtime: 'Zig Server V2 · API 2.3',
    gameFamilies: ['MMORPG', 'Open world', 'Social RPG'],
    permissions: ['content.read', 'content.publish', 'world.observe', 'economy.read'],
    capabilities: ['Quêtes', 'PNJ', 'Objets', 'Donjons', 'Planètes'],
    restart: 'Rolling shard',
    cpuBudget: '≤ 2.0 ms/tick',
    memoryBudget: '192 MiB',
    trustReason: 'Signature Ed25519 valide',
    lastVerified: 'Contrat aperçu · 07 août 2026',
  },
  addon_fps_tactical: {
    version: '1.8.0',
    category: 'Session server',
    summary: 'Hitscan autoritaire, compensation réseau et règles de manche pour serveurs tactiques.',
    trust: 'review',
    runtime: 'Zig Server V2 · API 2.2+',
    gameFamilies: ['FPS', 'Arena', 'Extraction'],
    permissions: ['match.read', 'match.write', 'telemetry.emit'],
    capabilities: ['Cartes', 'Objets', 'Bots', 'Matchmaking'],
    restart: 'Instance drain',
    cpuBudget: '≤ 1.2 ms/tick',
    memoryBudget: '96 MiB',
    trustReason: 'Clé éditeur à contrôler',
    lastVerified: 'Revue requise',
  },
  addon_rpg_2d: {
    version: '1.4.2',
    category: 'Content runtime',
    summary: 'Tilemaps, navigation de grille et réplication légère pour RPG 2D persistants.',
    trust: 'verified',
    runtime: 'Zig Server V2 · API 2.1+',
    gameFamilies: ['RPG 2D', 'Top-down', 'Co-op'],
    permissions: ['content.read', 'world.read', 'save.write'],
    capabilities: ['Quêtes', 'Monstres', 'PNJ', 'Objets', 'Cartes'],
    restart: 'Hot reload contenu',
    cpuBudget: '≤ 0.8 ms/tick',
    memoryBudget: '64 MiB',
    trustReason: 'Signature Ed25519 valide',
    lastVerified: 'Contrat aperçu · 07 août 2026',
  },
  addon_rpg_25d: {
    version: '2.0.0',
    category: 'Hybrid runtime',
    summary: 'Profondeur isométrique, zones instanciées et synchronisation de contenu hybride.',
    trust: 'verified',
    runtime: 'Zig Server V2 · API 2.3',
    gameFamilies: ['RPG 2.5D', 'Isométrique', 'Dungeon crawler'],
    permissions: ['content.read', 'instance.manage', 'world.observe'],
    capabilities: ['Monstres', 'Donjons', 'Villes', 'Objets'],
    restart: 'Canary puis rolling',
    cpuBudget: '≤ 1.5 ms/tick',
    memoryBudget: '128 MiB',
    trustReason: 'Signature Ed25519 valide',
    lastVerified: 'Contrat aperçu · 07 août 2026',
  },
  addon_platformer_mobile: {
    version: '0.9.0-rc',
    category: 'Edge session',
    summary: 'Entrées mobiles, sessions courtes et budgets réseau adaptés aux connexions variables.',
    trust: 'review',
    runtime: 'Zig Server V2 · API 2.3',
    gameFamilies: ['Platformer', 'Mobile', 'Party game'],
    permissions: ['session.read', 'session.write', 'telemetry.emit'],
    capabilities: ['Niveaux', 'Objets', 'Classements'],
    restart: 'Instance drain',
    cpuBudget: '≤ 0.5 ms/tick',
    memoryBudget: '48 MiB',
    trustReason: 'Clé éditeur à contrôler',
    lastVerified: 'Revue requise',
  },
  addon_roguelite: {
    version: '1.1.0',
    category: 'Procedural runtime',
    summary: 'Seeds déterministes, salles procédurales et progression de run vérifiée côté serveur.',
    trust: 'verified',
    runtime: 'Zig Server V2 · API 2.2+',
    gameFamilies: ['Rogue-lite', 'Dungeon crawler', 'Co-op'],
    permissions: ['seed.read', 'instance.manage', 'loot.generate'],
    capabilities: ['Donjons', 'Monstres', 'Objets', 'Tables de loot'],
    restart: 'Hot swap contrôlé',
    cpuBudget: '≤ 1.0 ms/tick',
    memoryBudget: '80 MiB',
    trustReason: 'Signature Ed25519 valide',
    lastVerified: 'Contrat aperçu · 07 août 2026',
  },
}

const FALLBACK_METADATA = PROFILE_METADATA.addon_mmorpg_world

const EMPTY_PROFILE: AddonProfile = {
  id: 'registry_empty',
  name: 'Aucun addon enregistré',
  version: '—',
  category: 'Registre durable',
  summary: 'Enregistrez un manifeste Addon v1 signé pour initialiser ce serveur.',
  status: 'disabled',
  trust: 'review',
  runtime: 'Zig Server V2',
  gameFamilies: [],
  permissions: [],
  capabilities: [],
  restart: 'Non applicable',
  cpuBudget: '—',
  memoryBudget: '—',
  trustReason: 'Aucun verdict disponible',
  packageStatus: 'missing',
  packageReason: 'package_not_uploaded',
  packageSize: '—',
  packageEntries: '0 entrée',
  packageUncompressed: '—',
  packageSha256: '—',
  lastVerified: 'Aucun manifeste persistant',
}

const CONTENT_COVERAGE: CoverageDomain[] = [
  { id: 'quests', label: 'Quêtes', detail: 'Schéma JSON générique; graphe métier à relier', status: 'partial' },
  { id: 'monsters', label: 'Monstres', detail: 'Templates présents; aperçu runtime à prouver', status: 'partial' },
  { id: 'npc', label: 'PNJ / NPC', detail: 'Studio visible; journaux IA encore simulés', status: 'proxy' },
  { id: 'items', label: 'Objets & loot', detail: 'Templates et stockage disponibles', status: 'ready' },
  { id: 'dungeons', label: 'Donjons', detail: 'Éditeur présent; publication non reliée', status: 'proxy' },
  { id: 'cities', label: 'Villes', detail: 'Éditeur statique; contrat de publication à faire', status: 'contract' },
  { id: 'maps', label: 'Cartes', detail: 'Éditeur externe encore dépendant de localhost', status: 'proxy' },
  { id: 'planets', label: 'Planètes', detail: 'CRUD validé via templates/planets', status: 'ready' },
  { id: 'solar', label: 'Systèmes solaires', detail: 'Lecture DB; mutations encore non persistantes', status: 'proxy' },
]

const STATUS_TONES: Record<AddonStatus, { label: string; color: string; background: string }> = {
  active: { label: 'Actif', color: '#7ee2a8', background: 'rgba(68, 194, 126, 0.12)' },
  registered: { label: 'Enregistré', color: '#79d5ff', background: 'rgba(50, 172, 224, 0.12)' },
  disabled: { label: 'Désactivé', color: '#9aa9b3', background: 'rgba(128, 145, 157, 0.12)' },
  available: { label: 'Disponible', color: '#79d5ff', background: 'rgba(50, 172, 224, 0.12)' },
  maintenance: { label: 'Maintenance', color: '#ffc36a', background: 'rgba(230, 156, 42, 0.12)' },
  blocked: { label: 'Bloqué', color: '#ff8f88', background: 'rgba(232, 79, 70, 0.12)' },
}

const COVERAGE_TONES: Record<CoverageDomain['status'], { label: string; color: string }> = {
  ready: { label: 'Branché', color: '#7ee2a8' },
  partial: { label: 'Partiel', color: '#ffc36a' },
  contract: { label: 'Contrat', color: '#79d5ff' },
  proxy: { label: 'Proxy', color: '#ff8f88' },
}

const TRUST_TONES: Record<TrustLevel, { label: string; color: string }> = {
  verified: { label: 'Vérifié', color: '#7ee2a8' },
  review: { label: 'En attente', color: '#ffc36a' },
  unsigned: { label: 'Rejeté', color: '#ff8f88' },
}

const PACKAGE_TONES: Record<PackageStatus, { label: string; color: string }> = {
  admitted: { label: 'Admis', color: '#7ee2a8' },
  missing: { label: 'Absent', color: '#ffc36a' },
  rejected: { label: 'Rejeté', color: '#ff8f88' },
}

const TRUST_REASONS: Record<string, string> = {
  verified: 'Signature Ed25519 valide',
  trust_store_unavailable: 'Registre de confiance non configuré',
  unknown_key: 'Clé éditeur inconnue',
  publisher_mismatch: 'Nom éditeur différent du registre',
  key_revoked: 'Clé éditeur révoquée',
  key_disabled: 'Clé éditeur désactivée',
  key_not_yet_valid: 'Clé pas encore valide',
  key_expired: 'Clé éditeur expirée',
  signature_invalid: 'Signature Ed25519 invalide',
  not_checked: 'Aucun contrôle effectué',
}

const SBOM_FORMATS: Record<PackageHealthResponse['sbom_format'], string> = {
  none: 'AUCUN',
  cyclonedx_json: 'CYCLONEDX JSON',
  spdx_json: 'SPDX JSON',
  spdx_json_ld: 'SPDX JSON-LD',
}

const normalizeStatus = (status: string): AddonStatus => {
  if (
    status === 'active' ||
    status === 'registered' ||
    status === 'disabled' ||
    status === 'available' ||
    status === 'maintenance' ||
    status === 'blocked'
  ) {
    return status
  }
  return 'registered'
}

const normalizeTrust = (status?: string): TrustLevel => {
  if (status === 'verified') return 'verified'
  if (status === 'rejected') return 'unsigned'
  return 'review'
}

const normalizePackageStatus = (status?: string): PackageStatus => {
  if (status === 'admitted' || status === 'rejected') return status
  return 'missing'
}

const formatBytes = (value?: number) => {
  if (value == null || value <= 0) return '—'
  return new Intl.NumberFormat('fr-FR', { style: 'unit', unit: 'megabyte', maximumFractionDigits: 1 }).format(value / (1024 * 1024))
}

function formatZipBytes(value: number) {
  return `${value.toLocaleString('fr-FR')} ${value < 2 ? 'octet' : 'octets'}`
}

interface QuarantineOverview {
  registered_bytes: number
  outside_registry_bytes: number
  unassigned_bytes: number
  skipped_entries: number
  flagged_locations: number
  locations: Array<{
    kind: 'outside_registry' | 'unassigned' | 'empty_slot'
    name: string
    slot: string | null
    bytes: number
  }>
}

const quarantineOverviewKey = ['addon-quarantine-overview']

function usePackageBackup() {
  return useMutation({
    mutationFn: async ({ addonId, version, packageSha256, snapshot }: PackageTarget & { version: string; snapshot?: PackageHistoryEntry }) => {
      const id = encodeURIComponent(addonId)
      let path = `/admin/addons/package_backup/${id}`
      if (snapshot) {
        const query = snapshot.history_key
          ? `key=${encodeURIComponent(snapshot.history_key)}`
          : `at=${snapshot.timestamp_ms}&collision=${snapshot.collision_index}`
        path = `/admin/addons/package_history_backup/${id}?${query}`
      }
      const { data } = await apiService.get<PackageBackup>(path, { timeout: 30_000 })
      if (data?.success !== true || data.backup_format !== 'uo-addon-backup-v1' || data.id !== addonId || data.version !== version
          || typeof data.package_sha256 !== 'string' || data.package_sha256.toLowerCase() !== packageSha256.toLowerCase()
          || typeof data.manifest_json !== 'string' || !data.manifest_json || typeof data.archive_base64 !== 'string' || !data.archive_base64) {
        throw new Error('La sauvegarde reçue ne correspond pas au profil affiché.')
      }
      return data
    },
    retry: false,
    onSuccess: (backup) => {
      const address = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: 'application/json' }))
      const link = document.createElement('a')
      link.href = address
      link.download = `${backup.id}-${backup.version}.addon-backup.json`
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(address), 0)
    },
  })
}

function PackageHistoryPanel({ addonId, label, version, packageSha256, operationPending = false }: {
  addonId: string
  label: string
  version?: string
  packageSha256?: string
  operationPending?: boolean
}) {
  const panelId = useId()
  const [open, setOpen] = useState(false)
  const backup = usePackageBackup()
  const history = useQuery({
    queryKey: ['addon-package-history', addonId, version, packageSha256],
    enabled: open,
    retry: false,
    queryFn: async () => {
      const { data } = await apiService.get<PackageHistory>(`/admin/addons/package_history/${encodeURIComponent(addonId)}`)
      if (data?.success !== true || data.id !== addonId || !Array.isArray(data.versions)) {
        throw new Error('Historique indisponible.')
      }
      return data
    },
  })
  const data = history.data

  return (
    <Stack gap={1} mt={1.5}>
      <Button variant="outlined" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((expanded) => !expanded)}>
        {label}
      </Button>
      {open && (
        <Stack id={panelId} gap={1}>
          {history.isFetching && <LinearProgress aria-label="Chargement des versions précédentes" />}
          {history.isError && (
            <Alert severity="error" action={<Button onClick={() => history.refetch()}>Réessayer</Button>}>
              Historique indisponible.
            </Alert>
          )}
          {history.isSuccess && data && (
            <>
              {data.versions.length === 0 && (
                <Typography variant="body2">Aucune version archivée pour ce profil.</Typography>
              )}
              {data.versions.length > 0 && typeof data.available_archives === 'number' && typeof data.listed_archive_bytes === 'number' && (
                <Box>
                  <Typography variant="body2">ZIP disponibles {data.available_archives}/{data.versions.length}</Typography>
                  <Typography variant="body2">Taille des ZIP affichés {formatZipBytes(data.listed_archive_bytes)}</Typography>
                </Box>
              )}
              {data.versions.map((entry) => (
                <Stack key={entry.history_key ?? `${entry.timestamp_ms}-${entry.collision_index}`} gap={0.5}
                  sx={{ p: 1.25, border: '1px solid #2c3941', borderRadius: 1 }}>
                  <Typography fontWeight={700}>Version {entry.version}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Manifeste archivé le {new Date(entry.timestamp_ms).toLocaleString('fr-FR')}
                  </Typography>
                  <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>SHA-256 {entry.package_sha256}</Typography>
                  {entry.archive_available && typeof entry.archive_size_bytes === 'number' && (
                    <Typography variant="body2">Taille du ZIP {formatZipBytes(entry.archive_size_bytes)}</Typography>
                  )}
                  {entry.archive_available ? (
                    <Button variant="outlined" disabled={operationPending || history.isFetching || backup.isPending}
                      onClick={() => backup.mutate({ addonId, version: entry.version, packageSha256: entry.package_sha256, snapshot: entry })}>
                      Télécharger la version {entry.version}
                    </Button>
                  ) : <Typography variant="body2" color="warning.main">Archive indisponible</Typography>}
                </Stack>
              ))}
            </>
          )}
          {backup.isError && <Alert severity="error">Le serveur n’a pas pu vérifier l’archive de cette version.</Alert>}
        </Stack>
      )}
    </Stack>
  )
}

function GlobalQuarantineStorage({ historyEnabled }: { historyEnabled: boolean }) {
  const [open, setOpen] = useState(false)
  const inventory = useQuery({
    queryKey: quarantineOverviewKey,
    enabled: open,
    retry: false,
    queryFn: async () => {
      const { data } = await apiService.get<{ success: boolean; storage?: QuarantineOverview }>('/admin/addons/quarantine_overview')
      if (data?.success !== true || !Array.isArray(data.storage?.locations)) {
        throw new Error('Inventaire global indisponible.')
      }
      return data.storage
    },
  })
  const storage = inventory.data
  const locationLabels = {
    outside_registry: 'Add-on hors du registre',
    unassigned: 'Entrée non rattachée',
    empty_slot: 'Emplacement de restauration vide',
  }

  return (
    <Stack gap={1} mb={2.5}>
      <Button variant="outlined" aria-expanded={open} aria-controls="addon-quarantine-overview"
        onClick={() => setOpen((expanded) => !expanded)} sx={{ alignSelf: 'flex-start' }}>
        Occupation globale de la quarantaine
      </Button>
      {open && (
        <Paper id="addon-quarantine-overview" sx={{ ...panelSx, p: 2 }}>
          {inventory.isFetching && <LinearProgress aria-label="Mesure globale de la quarantaine" />}
          {inventory.isError && (
            <Alert severity="error" action={<Button onClick={() => inventory.refetch()}>Réessayer</Button>}>
              Inventaire global de la quarantaine indisponible.
            </Alert>
          )}
          {inventory.isSuccess && storage && (
            <Stack gap={1}>
              <Stack direction="row" flexWrap="wrap" alignItems="center" justifyContent="space-between" gap={1}>
                <Typography fontWeight={700}>
                  Total de la quarantaine {formatZipBytes(storage.registered_bytes + storage.outside_registry_bytes + storage.unassigned_bytes)}
                </Typography>
                <Button size="small" disabled={inventory.isFetching} onClick={() => inventory.refetch()}>
                  Actualiser la quarantaine
                </Button>
              </Stack>
              <Grid container spacing={1}>
                {([
                  ['Add-ons inscrits', storage.registered_bytes],
                  ['Add-ons hors du registre', storage.outside_registry_bytes],
                  ['Entrées non rattachées', storage.unassigned_bytes],
                ] as const).map(([label, bytes]) => (
                  <Grid key={label} size={{ xs: 12, sm: 4 }}>
                    <Typography variant="body2">{label} {formatZipBytes(bytes)}</Typography>
                  </Grid>
                ))}
              </Grid>
              {storage.skipped_entries > 0 && (
                <Alert severity="warning">Liens ou entrées spéciales ignorés · {storage.skipped_entries}</Alert>
              )}
              {storage.flagged_locations > storage.locations.length && (
                <Typography variant="body2">{storage.locations.length} emplacements affichés sur {storage.flagged_locations} signalés.</Typography>
              )}
              {storage.locations.map(({ kind, name, slot, bytes }, index) => (
                <Box key={`${slot ?? ''}/${name}`} sx={{ p: 1.25, border: '1px solid #2c3941', borderRadius: 1 }}>
                  <Typography fontWeight={700} sx={{ overflowWrap: 'anywhere' }}>{slot ? `${slot}/${name}` : name}</Typography>
                  <Typography variant="body2">{locationLabels[kind]} · {formatZipBytes(bytes)}</Typography>
                  {historyEnabled && kind === 'outside_registry' &&
                    storage.locations.findIndex((entry) => entry.kind === 'outside_registry' && entry.name === name) === index && (
                      <PackageHistoryPanel addonId={name} label={`Sauvegardes de ${name}`} />
                    )}
                </Box>
              ))}
            </Stack>
          )}
        </Paper>
      )}
    </Stack>
  )
}

interface PackageStorage {
  zip_bytes: number
  extracted_bytes: number
  other_bytes: number
  unreferenced_bytes: number
  skipped_entries: number
  locations: Array<{
    slot: string | null
    has_reference: boolean
    files_bytes: number
    unreferenced_bytes: number
    unreferenced_entries: number
  }>
}

function QuarantineStorage({ addonId }: { addonId: string }) {
  const [open, setOpen] = useState(false)
  const inventory = useQuery({
    queryKey: ['addon-package-storage', addonId],
    enabled: open,
    retry: false,
    queryFn: async () => {
      const { data } = await apiService.get<{ success: boolean; id: string; storage?: PackageStorage }>(
        `/admin/addons/package_storage/${encodeURIComponent(addonId)}`,
      )
      if (data?.success !== true || data.id !== addonId || !Array.isArray(data.storage?.locations)) {
        throw new Error('Inventaire de la quarantaine indisponible.')
      }
      return data.storage
    },
  })
  const storage = inventory.data
  const unreferencedLocations = storage?.locations.filter((location) => !location.has_reference || location.unreferenced_entries > 0) ?? []

  return (
    <Stack gap={1} mt={1.5}>
      <Button variant="outlined" aria-expanded={open} aria-controls="addon-quarantine-storage"
        onClick={() => setOpen((expanded) => !expanded)}>
        Occupation de la quarantaine
      </Button>
      {open && (
        <Stack id="addon-quarantine-storage" gap={1}>
          {inventory.isFetching && <LinearProgress aria-label="Mesure de la quarantaine" />}
          {inventory.isError && (
            <Alert severity="error" action={<Button onClick={() => inventory.refetch()}>Réessayer</Button>}>
              Inventaire de la quarantaine indisponible.
            </Alert>
          )}
          {inventory.isSuccess && storage && (
            <>
              <Box>
                <Typography fontWeight={700}>Total des fichiers {formatZipBytes(storage.zip_bytes + storage.extracted_bytes + storage.other_bytes)}</Typography>
                <Typography variant="body2">ZIP {formatZipBytes(storage.zip_bytes)}</Typography>
                <Typography variant="body2">Fichiers extraits {formatZipBytes(storage.extracted_bytes)}</Typography>
                <Typography variant="body2">Autres fichiers {formatZipBytes(storage.other_bytes)}</Typography>
                <Typography variant="body2">Sans référence reconnue {formatZipBytes(storage.unreferenced_bytes)}</Typography>
              </Box>
              {storage.skipped_entries > 0 && (
                <Alert severity="warning">Liens ou entrées spéciales ignorés · {storage.skipped_entries}</Alert>
              )}
              {unreferencedLocations.map((location) => (
                <Box key={location.slot ?? 'initial'} sx={{ p: 1.25, border: '1px solid #2c3941', borderRadius: 1 }}>
                  <Typography fontWeight={700} sx={{ overflowWrap: 'anywhere' }}>
                    {location.slot ?? 'Emplacement initial'}
                  </Typography>
                  <Typography variant="body2" color="warning.main">
                    {location.has_reference
                      ? `Entrées sans référence · ${location.unreferenced_entries} · ${formatZipBytes(location.unreferenced_bytes)}`
                      : `Dossier sans manifeste associé · ${formatZipBytes(location.files_bytes)}`}
                  </Typography>
                </Box>
              ))}
            </>
          )}
        </Stack>
      )}
    </Stack>
  )
}

const formatRegistryDate = (timestamp?: number) => {
  if (!timestamp) return 'Vérification de confiance en attente'
  return `Registre mis à jour · ${new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' }).format(new Date(timestamp * 1000))}`
}

const formatTrustReason = (reason?: string) => TRUST_REASONS[reason ?? 'not_checked'] ?? `Verdict technique : ${reason}`
type ZipFeedback = {
  key: 'unconfirmed' | 'storageUnavailable' | 'refusedReason' | 'refusedDetail' | 'refused'
    | 'manifestChanged' | 'unconfirmedReason' | 'verified' | 'alreadyAdmitted' | 'admitted'
    | 'invalidExtension' | 'tooLarge' | 'emptyFile'
  reason?: string
  detail?: string
  limitBytes?: number
}

function packageAdmissionFailure(error: unknown): ZipFeedback {
  const response = (error as { response?: { status?: number; data?: {
    package_reason?: unknown; reason?: unknown; error?: unknown
  } } } | null)?.response
  if (!response) return { key: 'unconfirmed' }
  if (response.status === 503) return { key: 'storageUnavailable' }
  const reason = response.data?.package_reason ?? response.data?.reason
  if (typeof reason === 'string' && reason.trim()) return { key: 'refusedReason', reason: reason.trim() }
  const detail = response.data?.error
  if (typeof detail === 'string' && detail.trim()) return { key: 'refusedDetail', detail: detail.trim() }
  return { key: 'refused' }
}

function isPackageAdmissionAmbiguous(error: unknown): boolean {
  const response = (error as { response?: { status?: number; data?: { error?: string; package_reason?: string } } } | null)?.response
  if (response?.status && response.status < 500) return false
  return response?.status !== 503 || (response.data?.error !== 'Addon quarantine storage is unavailable'
    && !response.data?.package_reason)
}

const packageHealthKey = (addonId: string, packageSha256: string) => ['addon-package-health', addonId, packageSha256]

async function readPackageHealth(addonId: string) {
  const response = await apiService.get<PackageHealthResponse>(
    `/admin/addons/package_health/${encodeURIComponent(addonId)}`, { timeout: 15_000 },
  )
  return response.data
}

const normalizeProfile = (record: RemoteAddon): AddonProfile => {
  const known = PROFILE_METADATA[record.id]
  const metadata = known ?? {
    ...FALLBACK_METADATA,
    version: record.version ?? 'inconnue',
    category: 'Addon enregistré',
    summary: `Manifeste publié par ${record.publisher ?? 'un éditeur non renseigné'}.`,
    gameFamilies: ['Serveur personnalisé'],
    restart: 'Transition administrateur',
  }

  return {
    id: record.id,
    name: record.name,
    status: normalizeStatus(record.status),
    ...metadata,
    version: record.version ?? metadata.version,
    trust: record.signature_status ? normalizeTrust(record.signature_status) : metadata.trust,
    runtime: record.engine_api ? `Zig Server V2 · API ${record.engine_api}` : metadata.runtime,
    permissions: record.permissions ?? metadata.permissions,
    capabilities: record.capabilities ?? metadata.capabilities,
    cpuBudget: record.cpu_budget_ms != null ? `≤ ${record.cpu_budget_ms} ms/tick` : metadata.cpuBudget,
    memoryBudget: record.memory_budget_mb != null ? `${record.memory_budget_mb} MiB` : metadata.memoryBudget,
    trustReason: record.signature_reason ? formatTrustReason(record.signature_reason) : metadata.trustReason,
    packageStatus: normalizePackageStatus(record.package_status),
    packageReason: record.package_reason ?? 'package_not_uploaded',
    packageSize: formatBytes(record.package_size_bytes),
    packageEntries: `${record.package_entry_count ?? 0} entrée${record.package_entry_count === 1 ? '' : 's'}`,
    packageUncompressed: formatBytes(record.package_uncompressed_bytes),
    packageSha256: record.package_sha256 ?? '—',
    lastVerified: record.signature_checked_at
      ? formatRegistryDate(record.signature_checked_at)
      : record.updated_at
        ? formatRegistryDate(record.updated_at)
        : metadata.lastVerified,
  }
}

const panelSx = {
  bgcolor: '#0d1217',
  border: '1px solid #25313a',
  borderRadius: '3px',
  boxShadow: '0 18px 44px rgba(0, 0, 0, 0.28)',
  backgroundImage: 'none',
}

const monoSx = {
  fontFamily: "'Cascadia Mono', 'Consolas', monospace",
  letterSpacing: '0.03em',
}

const SectionLabel = ({ children }: { children: string }) => (
  <Typography
    variant="overline"
    sx={{ ...monoSx, color: '#7f94a3', fontSize: '0.66rem', fontWeight: 700 }}
  >
    {children}
  </Typography>
)

type PackageSelection = PackageTarget & {
  file: File
  verification: 'checking' | 'match' | 'mismatch' | 'server' | 'unreadable'
  fingerprint?: string
}
type RegistryTarget = PackageTarget & { version: string; from: AddonStatus }
type RegistryTransition = RegistryTarget & { action: 'enable' | 'disable' }
type ManifestRemoval = RegistryTarget
type AddonNotice = { addonId: string; severity: 'success' | 'warning' | 'error'; message: string }
type LifecycleNotice = Pick<AddonNotice, 'addonId' | 'severity'> & {
  key: 'enabled' | 'disabled' | 'transitionRejected' | 'transitionFailed'
    | 'removed' | 'removalRejected' | 'removalFailed'
  signatureReason?: string
  packageReason?: string
  autoDisabled?: boolean
}
const registryQueryKey = ['server-addons-control-center'] as const

type LifecycleReadbackIssue = 'readUnavailable' | 'manifestMissing' | 'manifestStillPresent'
  | 'versionDiffers' | 'fingerprintDiffers' | 'stateDiffers'
type LifecycleReadbackRow = LifecycleReadback & { issue?: LifecycleReadbackIssue }

function lifecycleReadbackIssue(registry: AddonQueryResult | undefined, target: LifecycleResult): LifecycleReadbackIssue | undefined {
  if (registry?.source !== 'server') return 'readUnavailable'
  const record = registry.records.find(({ id }) => id === target.addonId)
  if (target.action === 'remove') return record ? 'manifestStillPresent' : undefined
  if (!record) return 'manifestMissing'
  const profile = normalizeProfile(record)
  if (profile.version !== target.version) return 'versionDiffers'
  if (profile.packageSha256.toLowerCase() !== target.packageSha256.toLowerCase()) return 'fingerprintDiffers'
  if (profile.status !== (target.action === 'enable' ? 'active' : 'disabled')) return 'stateDiffers'
}

function mutationResponseUncertain(status?: number): boolean {
  return !status || status === 408 || status >= 500
}

function confirmedTransition({ addonId, action }: TransitionReadback): LifecycleNotice {
  return { addonId, severity: 'success', key: action === 'enable' ? 'enabled' : 'disabled' }
}

function RegistryTargetSummary({ target, versionLabel }: { target: RegistryTarget; versionLabel: string }) {
  return (
    <Stack gap={0.5} sx={{ mb: 2, overflowWrap: 'anywhere' }}>
      <Typography component="div"><bdi dir="ltr">{target.addonId}</bdi></Typography>
      <Typography component="div" variant="body2">{versionLabel} <bdi dir="ltr">{target.version}</bdi></Typography>
      <Typography component="div" variant="body2">SHA-256 <bdi dir="ltr">{target.packageSha256}</bdi></Typography>
    </Stack>
  )
}

const ServerAddonsHub = () => {
  const { t, i18n } = useTranslation()
  const displayTechnicalValue = (value: string) => i18n.dir() === 'rtl' ? '\u2066' + value + '\u2069' : value
  const admissionNumber = useMemo(() => new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 1 }), [i18n.resolvedLanguage])
  const admissionBytes = (bytes: number) => {
    const unit = bytes >= 1024 * 1024 ? 'mib' : bytes >= 1024 ? 'kib' : 'bytes'
    const size = unit === 'mib' ? bytes / (1024 * 1024) : unit === 'kib' ? bytes / 1024 : bytes
    return t('addonZip.' + unit, { size: admissionNumber.format(size) })
  }
  const formatPackageReason = (reason = 'package_not_uploaded') => {
    const explanation = /^[a-z][a-z0-9_]*$/.test(reason)
      ? t('addonZip.reason_' + reason, { defaultValue: '' })
      : ''
    return explanation || t('addonZip.diagnostic', { reason: displayTechnicalValue(reason) })
  }
  const formatZipFeedback = ({ key, detail, reason, limitBytes }: ZipFeedback) => t('addonZip.' + key, {
    reason: reason ? formatPackageReason(reason) : undefined,
    detail,
    limit: limitBytes === undefined ? undefined : admissionBytes(limitBytes),
  })

  const [registryScope] = useState(registrationScope)
  const registrationMutationKey = ['addon-register-manifest', registryScope]
  const registrationInProgress = useIsMutating({ mutationKey: registrationMutationKey, exact: true }) > 0
  const packageMutationKey = ['addon-admit-package', registryScope]
  const packageInProgress = useIsMutating({ mutationKey: packageMutationKey, exact: true }) > 0
  const [unconfirmedPackages, setUnconfirmedPackages] = useState(() => readPackageAttempts(registryScope))
  const [registrationNotice, setRegistrationNotice] = useState<RegistrationNotice | undefined>(() => {
    const saved = readSavedRegistration(registryScope)
    if (saved) return { pending: { ...saved, outcome: 'readback' } }
    return undefined
  })
  const [activeTab, setActiveTab] = useState(registrationNotice ? 1 : unconfirmedPackages.length ? 3 : 0)
  const compatibilityTab = useRef<HTMLButtonElement>(null)
  const searchInput = useRef<HTMLInputElement>(null)
  const [selectedAddonId, setSelectedAddonId] = useState(unconfirmedPackages[0]?.addonId ?? 'addon_mmorpg_world')
  const [search, setSearch] = useState('')
  const mockEnabled = import.meta.env.VITE_ENABLE_MOCK_API === 'true'
  const queryClient = useQueryClient()

  const [registryRetryAt, setRegistryRetryAt] = useState(() => {
    const saved = readWebAdminRateLimit(registryScope, 'addons') ?? 0
    return saved > Date.now() ? saved : 0
  })
  const retryDeadline = useRef(registryRetryAt)

  useEffect(() => {
    if (!registryRetryAt) return
    let timer: ReturnType<typeof setTimeout>
    const resumeRead = () => {
      if (retryDeadline.current !== registryRetryAt) return
      clearTimeout(timer)
      const remaining = registryRetryAt - Date.now()
      if (remaining > 0) {
        timer = setTimeout(resumeRead, Math.min(remaining, 2_147_483_647))
        return
      }
      retryDeadline.current = 0
      if (readWebAdminRateLimit(registryScope, 'addons') === registryRetryAt) {
        saveWebAdminRateLimit(registryScope, null, 'addons')
      }
      void queryClient.invalidateQueries({ queryKey: registryQueryKey, exact: true, refetchType: 'none' })
      setRegistryRetryAt(0)
    }
    const resumeWhenVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() >= registryRetryAt) resumeRead()
    }
    resumeRead()
    document.addEventListener('visibilitychange', resumeWhenVisible)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', resumeWhenVisible)
    }
  }, [queryClient, registryRetryAt, registryScope])

  const addonQuery = useQuery<AddonQueryResult>({
    queryKey: registryQueryKey,
    enabled: !registryRetryAt,
    retry: false,
    queryFn: async () => {
      if (retryDeadline.current > Date.now()) throw new Error('Registry read deferred during Retry-After')
      try {
        const response = await apiService.get<AddonsResponse>('/admin/addons/', { timeout: 1800 })
        const records = response.data?.addons ?? response.data?.genre_addons
        if (response.data?.success === false || !Array.isArray(records) || !records.every((record) =>
          typeof record?.id === 'string' && typeof record.name === 'string' && typeof record.status === 'string',
        )) {
          throw new Error('Réponse du registre Add-ons invalide.')
        }
        return {
          source: 'server',
          records,
          contractVersion: response.data.contract_version,
          mutations: response.data.mutations,
          trustStore: response.data.trust_store,
          packageLimits: response.data.package_limits,
        }
      } catch (error) {
        const until = webAdminRetryDeadline(error)
        if (until !== undefined) {
          retryDeadline.current = until
          saveWebAdminRateLimit(registryScope, until, 'addons')
          setRegistryRetryAt(until)
          throw error
        }
        if (!mockEnabled || queryClient.getQueryData<AddonQueryResult>(registryQueryKey)?.source === 'server') {
          throw error
        }
        return { source: 'preview', records: PREVIEW_RECORDS, packageLimits: PREVIEW_PACKAGE_LIMITS }
      }
    },
  })

  const [packageSelection, setPackageSelection] = useState<PackageSelection | null>(null)
  const [packageNotice, setPackageNotice] = useState<(Pick<AddonNotice, 'addonId' | 'severity'> & ZipFeedback) | null>(null)
  const [checkingPackage, setCheckingPackage] = useState(false)

  const refreshPackage = async (addonId: string, refreshHealth = true) => {
    const [registry] = await Promise.all([
      addonQuery.refetch(),
      refreshHealth ? queryClient.invalidateQueries({ queryKey: ['addon-package-health', addonId] }) : undefined,
      queryClient.invalidateQueries({ queryKey: ['addon-package-history', addonId] }),
      queryClient.invalidateQueries({ queryKey: ['addon-package-storage', addonId] }),
      queryClient.invalidateQueries({ queryKey: quarantineOverviewKey }),
      queryClient.invalidateQueries({ queryKey: ['addon-candidate', addonId] }),
    ])
    return registry
  }

  const resolvePackageAttempt = (attempt: PackageAttempt) => {
    clearPackageAttempt(registryScope, attempt)
    setUnconfirmedPackages((pending) => pending.filter((entry) => entry.attempt !== attempt.attempt))
  }

  const verifyPackageAdmission = async (attempt: PackageAttempt) => {
    if (retryDeadline.current) return
    const { addonId, packageSha256 } = attempt
    setCheckingPackage(true)
    try {
      const registry = await refreshPackage(addonId, false)
      if (!registry.isSuccess || registry.data?.source !== 'server') return
      const expectedHash = packageSha256.toLowerCase()
      const addon = registry.data.records.find((record) => record.id === addonId)
      let notice: Pick<AddonNotice, 'addonId' | 'severity'> & ZipFeedback
      if (addon?.package_sha256?.toLowerCase() !== expectedHash) {
        notice = { addonId, severity: 'warning', key: 'manifestChanged' }
      } else {
        const queryKey = packageHealthKey(addonId, packageSha256)
        await queryClient.cancelQueries({ queryKey, exact: true })
        const health = await queryClient.fetchQuery({
          queryKey, queryFn: () => readPackageHealth(addonId), staleTime: 0, retry: false,
        })
        if (health?.success !== true || health.id !== addonId) return
        if (health.package_status === 'missing' || health.package_status === 'rejected') {
          notice = { addonId, severity: 'warning', key: 'unconfirmedReason', reason: health.package_reason ?? 'package_not_uploaded' }
        } else {
          if (health.package_status !== 'admitted' || !health.archive_verified || !health.contents_verified) return
          const { data: report } = await apiService.get<{ addon_id?: string; package_sha256?: string; status?: string }>(
            `/admin/addons/package_report/${encodeURIComponent(addonId)}`, { timeout: 5_000 },
          )
          if (report?.addon_id !== addonId || report.status !== 'admitted'
              || report.package_sha256?.toLowerCase() !== expectedHash) return
          notice = { addonId, severity: 'success', key: 'verified' }
          setPackageSelection((selection) => selection?.addonId === addonId && selection.packageSha256 === packageSha256 ? null : selection)
        }
      }
      resolvePackageAttempt(attempt)
      setPackageNotice(notice)
    } catch {
      // Keep the recheck available when the registry or quarantine cannot answer.
    } finally {
      setCheckingPackage(false)
    }
  }

  const [registrationOpen, setRegistrationOpen] = useState(false)
  const [registrationChecking, setRegistrationChecking] = useState(false)
  const pendingRegistration = registrationNotice && 'pending' in registrationNotice ? registrationNotice.pending : undefined
  const registrationUnconfirmed = pendingRegistration?.acknowledged === false
  const showRegisteredManifest = (id: string, outcome: RegistrationOutcome) => {
    setRegistrationNotice({ id, outcome })
    setSelectedAddonId(id)
    setActiveTab(3)
  }
  const reviewRegistration = (pending: PendingRegistration, registry?: AddonQueryResult) => {
    const { manifest, acknowledged, outcome } = pending
    if (isRegisteredManifest(registry, manifest)) {
      updateSavedRegistration(registryScope, pending, null)
      showRegisteredManifest(manifest.id, outcome)
      return
    }

    setActiveTab(1)
    if (!acknowledged && registry?.source === 'server') {
      updateSavedRegistration(registryScope, pending, null)
      const exists = registry.records.some((entry) => entry.id === manifest.id)
      setRegistrationNotice({
        id: manifest.id,
        severity: 'warning',
        outcome: exists ? 'identityMismatch' : 'notFound',
      })
    } else {
      setRegistrationNotice({ pending })
    }
  }
  const recheckRegistration = async () => {
    if (!pendingRegistration || retryDeadline.current || pendingChecksDisabled) return
    setRegistrationChecking(true)
    try {
      const { data, isSuccess } = await addonQuery.refetch()
      reviewRegistration(pendingRegistration, isSuccess ? data : undefined)
    } finally {
      setRegistrationChecking(false)
    }
  }
  const registerMutation = useMutation({
    mutationKey: registrationMutationKey,
    mutationFn: async ({ id, content }: AddonManifestUpload) => {
      const { data } = await apiService.post<AddonRegistrationResponse>('/admin/addons/register', content, {
        headers: { 'Content-Type': 'application/json' },
        transformRequest: [(body: string) => body],
        timeout: 12_000,
      })
      if (data?.success !== true || data.status !== 'addon_registered' || data.id !== id) {
        throw new Error('Réponse d’enregistrement non confirmée.')
      }
      return data
    },
    retry: false,
    onMutate: ({ id, version, packageSha256 }) => saveRegistration(registryScope, { id, version, packageSha256 }),
    onSuccess: async (registration, { id }, saved) => {
      if (!saved) return
      const pending = { ...saved, acknowledged: true }
      updateSavedRegistration(registryScope, pending, true)
      const result = await refreshPackage(id)
      setRemovalNotice((notice) => notice?.addonId === id ? null : notice)
      const outcome = registration.quarantined ? 'quarantined'
        : registration.signature_status === 'verified' ? 'verified' : 'registered'
      reviewRegistration({ ...pending, outcome }, result.isSuccess ? result.data : undefined)
      setRegistrationOpen(false)
    },
    onError: async (error, { id }, saved) => {
      const response = (error as { response?: { status?: number; data?: { error?: string } } } | null)?.response
      if (!saved) return
      if ((response?.status && response.status < 500)
          || (response?.status === 503 && response.data?.error === 'Addon trust store is unavailable or invalid')) {
        updateSavedRegistration(registryScope, saved, null)
        return
      }

      const pending: PendingRegistration = { ...saved, outcome: 'readback' }
      setRegistrationNotice({ pending })
      setActiveTab(1)
      setRegistrationOpen(false)
      const result = await refreshPackage(id)
      reviewRegistration(pending, result.isSuccess ? result.data : undefined)
    },
  })

  const packageMutation = useMutation({
    mutationKey: packageMutationKey,
    mutationFn: async ({ addonId, file }: PackageSelection) => {
      const { data } = await apiService.post<PackageAdmissionResponse>(`/admin/addons/package/${encodeURIComponent(addonId)}`, file, {
        headers: { 'Content-Type': 'application/zip' },
        timeout: 30_000,
      })
      if (data?.success !== true || data.id !== addonId || data.package_status !== 'admitted') {
        throw new Error('Résultat d’admission non confirmé.')
      }
      return data
    },
    retry: false,
    onMutate: (selection) => savePackageAttempt(registryScope, selection),
    onSuccess: async (admission, variables, attempt) => {
      if (attempt) resolvePackageAttempt(attempt)
      setPackageSelection((selection) => selection === variables ? null : selection)
      await refreshPackage(variables.addonId)
      setPackageNotice({ addonId: variables.addonId, severity: 'success',
        key: admission.idempotent ? 'alreadyAdmitted' : 'admitted' })
    },
    onError: async (error, { addonId }, attempt) => {
      if (attempt && isPackageAdmissionAmbiguous(error)) {
        setUnconfirmedPackages((pending) => [attempt, ...pending.filter((entry) => entry.addonId !== addonId)])
        await verifyPackageAdmission(attempt)
      } else {
        if (attempt) resolvePackageAttempt(attempt)
        await refreshPackage(addonId)
        setPackageNotice({ addonId, severity: 'error', ...packageAdmissionFailure(error) })
      }
    },
  })

  const addons = useMemo(
    () => (addonQuery.data?.records ?? []).map(normalizeProfile),
    [addonQuery.data],
  )

  const filteredAddons = useMemo(() => filterAddonCatalog(addons, search, (addon) => [
    addon.id, addon.name, `v${addon.version}`, addon.category, addon.summary, addon.runtime,
    STATUS_TONES[addon.status].label, ...addon.gameFamilies, ...addon.capabilities, ...addon.permissions,
  ]), [addons, search])

  const selectedAddon = addons.find((addon) => addon.id === selectedAddonId) ?? addons[0] ?? EMPTY_PROFILE
  const packageTarget = { addonId: selectedAddon.id, packageSha256: selectedAddon.packageSha256 }
  const packageAdmissionUnconfirmed = unconfirmedPackages.some((attempt) => attempt.addonId === packageTarget.addonId)
  const matchesTarget = (target: PackageTarget | null) =>
    target?.addonId === packageTarget.addonId && target.packageSha256 === packageTarget.packageSha256
  const source = addonQuery.data?.source
  const isPreview = source === 'preview'
  const registryReady = source === 'server' && !addonQuery.isError && !registryRetryAt
  const historyAvailable = registryReady && addonQuery.data?.mutations?.package_history === true
  const registrationAvailable = registryReady && addonQuery.data?.mutations?.register === true
  const hasProfiles = addons.length > 0
  const registryLabel = registryRetryAt ? t('addonRegistration.registryRateLimitedLabel')
    : registryReady ? t('addonRegistration.registryConnected')
    : isPreview ? t('addonRegistration.registryPreview')
      : addonQuery.isError ? t('addonRegistration.registryUnavailable') : t('addonRegistration.registryLoading')
  const verifiedCount = addons.filter((addon) => addon.trust === 'verified').length
  const admittedPackageCount = addons.filter((addon) => addon.packageStatus === 'admitted').length
  const exposedMutationCount = isPreview
    ? 8
    : ['register', 'package', 'package_purge', 'candidate_stage', 'verify', 'enable', 'disable', 'uninstall'].filter(
        (key) => addonQuery.data?.mutations?.[key as keyof AddonMutations],
      ).length
  const signatureVerificationState = addonQuery.data?.trustStore?.state ?? addonQuery.data?.mutations?.signature_verification
  const signatureVerificationAvailable = signatureVerificationState === true || signatureVerificationState === 'configured'
  const packageIntakeAvailable = addonQuery.data?.mutations?.package === true
  const selectedPackage = matchesTarget(packageSelection) ? packageSelection : null
  const selectedPackageFile = selectedPackage?.file
  const readyPackage = selectedPackage?.verification === 'match' || selectedPackage?.verification === 'server' ? selectedPackage : null
  const packageLimits = addonQuery.data?.packageLimits ?? PREVIEW_PACKAGE_LIMITS
  const packageHealthQuery = useQuery<PackageHealthResponse>({
    queryKey: packageHealthKey(selectedAddon.id, selectedAddon.packageSha256),
    enabled: registryReady && hasProfiles,
    retry: false,
    queryFn: () => readPackageHealth(selectedAddon.id),
  })
  const previewLegacySbom = selectedAddon.id === 'addon_rpg_25d'
  const previewPackageHealth: PackageHealthResponse = {
    success: true,
    id: selectedAddon.id,
    package_status: selectedAddon.packageStatus,
    package_reason: selectedAddon.packageStatus === 'admitted' ? 'artifacts_verified' : selectedAddon.packageStatus === 'missing' ? 'package_not_uploaded' : 'archive_tampered',
    healthy: selectedAddon.packageStatus === 'admitted',
    archive_verified: selectedAddon.packageStatus === 'admitted',
    contents_verified: selectedAddon.packageStatus === 'admitted',
    archive_size_bytes: selectedAddon.packageStatus === 'admitted' ? Number.parseFloat(selectedAddon.packageSize) || 0 : 0,
    file_count: Number.parseInt(selectedAddon.packageEntries, 10) || 0,
    uncompressed_size_bytes: 0,
    orphan_entries: selectedAddon.id === 'addon_roguelite' ? 1 : 0,
    sbom_status: previewLegacySbom ? 'not_verified' : selectedAddon.packageStatus === 'admitted' ? 'verified_structure' : 'not_present',
    sbom_format: selectedAddon.packageStatus === 'admitted' && !previewLegacySbom ? (selectedAddon.id === 'addon_roguelite' ? 'spdx_json_ld' : 'cyclonedx_json') : 'none',
    sbom_spec_version: selectedAddon.packageStatus === 'admitted' && !previewLegacySbom ? (selectedAddon.id === 'addon_roguelite' ? '3.0.1' : '1.7') : '',
    sbom_sha256: selectedAddon.packageStatus === 'admitted' && !previewLegacySbom ? (selectedAddon.id === 'addon_roguelite' ? 'af'.repeat(32) : 'be'.repeat(32)) : '',
    sbom_component_count: selectedAddon.packageStatus === 'admitted' && !previewLegacySbom ? (selectedAddon.id === 'addon_roguelite' ? 31 : 24) : 0,
    sbom_ready: selectedAddon.packageStatus === 'admitted' && !previewLegacySbom,
    package_execution: false,
  }
  const packageHealth = isPreview ? previewPackageHealth : packageHealthQuery.data
  const packageHasOrphans = (packageHealth?.orphan_entries ?? 0) > 0
  const packageSbomReady = packageHealth?.sbom_ready === true
  const packageIntegrityReady = packageHealth?.healthy === true && !packageHasOrphans && packageSbomReady
  const hasVerifiedPackage = registryReady && packageHealthQuery.isSuccess && !packageHealthQuery.isFetching
    && packageHealth?.id === selectedAddon.id
    && packageHealth.package_status === 'admitted' && packageHealth.archive_verified && packageHealth.contents_verified
  const retainedPackage = hasVerifiedPackage && selectedAddon.packageStatus !== 'admitted'
  const packageHealthColor = packageIntegrityReady ? '#7ee2a8' : packageHealth?.healthy || selectedAddon.packageStatus === 'missing' ? '#ffc36a' : '#ff8f88'
  const candidateQuery = useQuery<CandidateResponse>({
    queryKey: ['addon-candidate', selectedAddon.id, selectedAddon.packageSha256],
    enabled: registryReady && hasProfiles,
    retry: false,
    queryFn: async () => {
      const response = await apiService.get<CandidateResponse>(
        `/admin/addons/candidate/${encodeURIComponent(selectedAddon.id)}`,
        { timeout: 15_000 },
      )
      return response.data
    },
  })
  const previewCandidate: CandidateResponse = selectedAddon.id === 'addon_rpg_2d'
    ? {
        success: true,
        id: selectedAddon.id,
        candidate_status: 'staged',
        candidate_reason: 'candidate_artifact_verified',
        healthy: true,
        artifact_verified: true,
        package_sha256: selectedAddon.packageSha256,
        archive_size_bytes: 786432,
        inventory_sha256: 'da'.repeat(32),
        sbom_sha256: previewPackageHealth.sbom_sha256,
        sbom_format: 'cyclonedx_json',
        sbom_spec_version: '1.7',
        target: 'sandbox',
        approval_status: 'awaiting_human_approval',
        execution_status: 'not_executed',
        canary_status: 'not_started',
        immutable_policy: 'content_addressed_no_overwrite',
        artifact_name: `${selectedAddon.packageSha256}.zip`,
        staged_at: 1786147200,
        package_execution: false,
      }
    : {
        success: true,
        id: selectedAddon.id,
        candidate_status: 'missing',
        candidate_reason: 'candidate_not_staged',
        healthy: false,
        artifact_verified: false,
        target: 'sandbox',
        approval_status: 'not_requested',
        execution_status: 'not_executed',
        canary_status: 'not_started',
        package_execution: false,
      }
  const candidate = isPreview ? previewCandidate : candidateQuery.data
  const candidateReady = candidate?.candidate_status === 'staged' && candidate.healthy && candidate.artifact_verified
  const candidateColor = candidateReady ? '#7ee2a8' : candidate?.candidate_status === 'rejected' || candidateQuery.isError ? '#ff8f88' : '#ffc36a'
  const candidateStageAvailable = Boolean(addonQuery.data?.mutations?.candidate_stage)
  const [candidateNotice, setCandidateNotice] = useState<AddonNotice | null>(null)
  const candidateMutation = useMutation({
    mutationFn: async ({ addonId, packageSha256 }: PackageTarget) =>
      apiService.post(`/admin/addons/candidate_stage/${encodeURIComponent(addonId)}`, {
        confirm_id: addonId,
        expected_package_sha256: packageSha256,
        target: 'sandbox',
      }),
    onSuccess: async (_response, variables) => {
      await refreshPackage(variables.addonId)
      setCandidateNotice({ addonId: variables.addonId, severity: 'success', message: 'Candidat copié sans écrasement. Il attend une approbation humaine et n’a pas été exécuté.' })
    },
    onError: (error: unknown, { addonId }) => {
      const responseReason = (error as { response?: { data?: { candidate_reason?: string; error?: string } } }).response?.data
      const diagnostic = responseReason?.candidate_reason ?? responseReason?.error
      setCandidateNotice({ addonId, severity: 'error', message: `Préparation refusée${diagnostic ? ` : ${diagnostic}` : '. Relancez les audits.'}` })
    },
  })
  const packagePurgeAvailable = Boolean(addonQuery.data?.mutations?.package_purge)
  const [purgeTarget, setPurgeTarget] = useState<PackageTarget | null>(null)
  const [purgeConfirmation, setPurgeConfirmation] = useState('')
  const [purgeNotice, setPurgeNotice] = useState<AddonNotice | null>(null)
  const packagePurgeMutation = useMutation({
    mutationFn: async ({ addonId, packageSha256 }: PackageTarget) =>
      apiService.post(`/admin/addons/package_purge/${encodeURIComponent(addonId)}`, {
        confirm_id: addonId,
        expected_package_sha256: packageSha256,
      }),
    onSuccess: async (_response, variables) => {
      setPurgeTarget(null)
      setPurgeConfirmation('')
      await refreshPackage(variables.addonId)
      setPurgeNotice({ addonId: variables.addonId, severity: 'success', message: 'Quarantaine purgée. Le manifeste reste enregistré mais non activable.' })
    },
    onError: (_error, { addonId }) => setPurgeNotice({
      addonId, severity: 'error', message: 'Purge incomplète : l’état reste bloqué. Relancez l’audit avant toute autre action.',
    }),
  })
  const [verificationTarget, setVerificationTarget] = useState<PackageTarget | null>(null)
  const [verificationNotice, setVerificationNotice] = useState<AddonNotice | null>(null)
  const verifyMutation = useMutation({
    mutationFn: async ({ addonId }: PackageTarget) => {
      const { data } = await apiService.post<AddonVerificationResponse>(`/admin/addons/verify/${encodeURIComponent(addonId)}`, {})
      if (data?.success !== true || data.id !== addonId) throw new Error('Résultat de vérification non confirmé.')
      return data
    },
    retry: false,
    onSuccess: async (result, { addonId }) => {
      await refreshPackage(addonId)
      const reasons = `${formatTrustReason(result.signature_reason)}. ${formatPackageReason(result.package_reason)}.`
      const outcome = result.auto_disabled ? 'Le serveur a désactivé le profil.'
        : result.activation_ready ? 'Les contrôles préalables à l’activation sont satisfaits.'
          : 'Les contrôles préalables à l’activation restent incomplets.'
      setVerificationNotice({
        addonId, severity: result.activation_ready && !result.auto_disabled ? 'success' : 'warning',
        message: `Vérification terminée. ${reasons} ${outcome}`,
      })
    },
    onError: (error, { addonId }) => {
      const status = (error as { response?: { status?: number } } | undefined)?.response?.status
      setVerificationNotice({
        addonId, severity: 'error',
        message: status === 503 ? 'Le registre de confiance du serveur est indisponible.'
          : 'Le serveur n’a pas confirmé le résultat de la vérification. Actualisez le registre.',
      })
    },
  })
  const [transitionTarget, setTransitionTarget] = useState<RegistryTransition | null>(null)
  const [transitionNotice, setTransitionNotice] = useState<LifecycleNotice | null>(null)
  const [lifecycleReadbacks, setLifecycleReadbacks] = useState<LifecycleReadbackRow[]>(() => readLifecycleReadbacks(registryScope))
  const [checkingLifecycle, setCheckingLifecycle] = useState<LifecycleReadback | null>(null)
  const lifecycleReadLock = useRef(false)
  const rememberReadback = (result: LifecycleResult) => {
    const sameScope = registrationScope() === registryScope
    const saved = saveLifecycleReadback(sameScope ? registryScope : null, result)
    if (sameScope) setLifecycleReadbacks(entries => entries.filter(entry => entry.addonId !== saved.addonId))
    return saved
  }
  const displayReadback = (saved: LifecycleReadback, issue: LifecycleReadbackIssue) => {
    setLifecycleReadbacks(entries => [{ ...saved, issue }, ...entries.filter(entry => entry.addonId !== saved.addonId)])
  }
  const finishReadback = (saved: LifecycleReadback) => {
    clearLifecycleReadback(registryScope, saved)
    setLifecycleReadbacks(entries => entries.filter(entry => entry.attempt !== saved.attempt))
  }
  const [removalTarget, setRemovalTarget] = useState<ManifestRemoval | null>(null)
  const [removalConfirmation, setRemovalConfirmation] = useState('')
  const [removalNotice, setRemovalNotice] = useState<LifecycleNotice | null>(null)
  const clearRemovedProfile = (addonId: string) => {
    const clearProfileNotice = <T extends Pick<AddonNotice, 'addonId'>>(notice: T | null) => notice?.addonId === addonId ? null : notice
    setPackageSelection((selection) => selection?.addonId === addonId ? null : selection)
    setPackageNotice(clearProfileNotice)
    setCandidateNotice(clearProfileNotice)
    setPurgeNotice(clearProfileNotice)
    setVerificationNotice(clearProfileNotice)
    setTransitionNotice(clearProfileNotice)
    setSelectedAddonId((id) => id === addonId ? '' : id)
  }
  const reviewLifecycle = (saved: LifecycleReadback, registry?: AddonQueryResult) => {
    if (registrationScope() !== registryScope) return false
    const issue = lifecycleReadbackIssue(registry, saved)
    if (issue) {
      displayReadback(saved, issue)
      return false
    }
    finishReadback(saved)
    if (saved.action === 'remove') {
      clearRemovedProfile(saved.addonId)
      setRemovalNotice({ addonId: saved.addonId, severity: 'success', key: 'removed' })
    } else {
      setTransitionNotice(confirmedTransition(saved))
    }
    return true
  }
  const checkLifecycleAfterRequest = async (saved: LifecycleReadback) => {
    if (registrationScope() !== registryScope) return false
    const { isSuccess, data } = await refreshPackage(saved.addonId)
    return reviewLifecycle(saved, isSuccess ? data : undefined)
  }
  const transitionMutation = useMutation({
    mutationFn: async ({ addonId, action }: RegistryTransition) => {
      const { data } = await apiService.post<{ success: boolean; id: string; status: string }>(
        `/admin/addons/${action}/${encodeURIComponent(addonId)}`, {},
      )
      if (data?.success !== true || data.id !== addonId || data.status !== (action === 'enable' ? 'active' : 'disabled')) {
        throw new Error('Transition du registre non confirmée.')
      }
    },
    retry: false,
    onMutate: ({ addonId, action, version, packageSha256 }) => {
      setTransitionNotice(null)
      return rememberReadback({ addonId, action, version, packageSha256 })
    },
    onSuccess: async (_data, _target, saved) => { await checkLifecycleAfterRequest(saved) },
    onError: async (error, { addonId }, saved) => {
      const response = (error as { response?: { status?: number; data?: {
        signature_reason?: string; package_reason?: string; auto_disabled?: boolean
      } } } | undefined)?.response
      if (registrationScope() !== registryScope) return
      if (saved && mutationResponseUncertain(response?.status)) {
        await checkLifecycleAfterRequest(saved)
        return
      }
      if (saved) finishReadback(saved)
      const reason = response?.data
      await refreshPackage(addonId)
      if (registrationScope() !== registryScope) return
      setTransitionNotice({
        addonId, severity: 'error',
        key: response?.status === 409 ? 'transitionRejected' : 'transitionFailed',
        signatureReason: reason?.signature_reason,
        packageReason: reason?.package_reason,
        autoDisabled: reason?.auto_disabled,
      })
    },
  })
  const removeMutation = useMutation({
    mutationFn: async ({ addonId }: ManifestRemoval) => {
      const data = await apiService.removeAddonManifest(addonId)
      if (data?.success !== true || data.id !== addonId || data.status !== 'addon_uninstalled') {
        throw new Error('Retrait du manifeste non confirmé.')
      }
    },
    retry: false,
    onMutate: ({ addonId }) => {
      setRemovalNotice(null)
      return rememberReadback({ addonId, action: 'remove' })
    },
    onSuccess: async (_data, _target, saved) => {
      if (await checkLifecycleAfterRequest(saved)) setActiveTab(1)
    },
    onError: async (error, { addonId }, saved) => {
      const status = (error as { response?: { status?: number } } | undefined)?.response?.status
      if (registrationScope() !== registryScope) return
      if (saved && mutationResponseUncertain(status)) {
        if (await checkLifecycleAfterRequest(saved)) setActiveTab(1)
        return
      }
      if (saved) finishReadback(saved)
      await refreshPackage(addonId)
      if (registrationScope() !== registryScope) return
      setRemovalNotice({
        addonId, severity: 'error',
        key: status === 409 ? 'removalRejected' : 'removalFailed',
      })
    },
  })
  const recheckLifecycle = async (readback: LifecycleReadback) => {
    if (registrationScope() !== registryScope || lifecycleReadLock.current || retryDeadline.current || pendingChecksDisabled) return
    lifecycleReadLock.current = true
    setCheckingLifecycle(readback)
    try {
      const { isSuccess, data } = await addonQuery.refetch()
      reviewLifecycle(readback, isSuccess ? data : undefined)
    } finally {
      lifecycleReadLock.current = false
      setCheckingLifecycle(null)
    }
  }
  const backupMutation = usePackageBackup()
  const [restoreOpen, setRestoreOpen] = useState(false)
  const [restoreSelection, setRestoreSelection] = useState<RestoreSelection | null>(null)
  const [restoreReading, setRestoreReading] = useState(false)
  const restoreReadRevision = useRef(0)
  const [restoreError, setRestoreError] = useState<RestoreErrorKey | ZipFeedback>()
  const restoreCurrent = addons.find(({ id }) => id === restoreSelection?.backup.id)
  const restoreTargetChanged = restoreSelection !== null && (restoreSelection.current
    ? restoreCurrent?.version !== restoreSelection.current.version || restoreCurrent?.packageSha256 !== restoreSelection.current.package_sha256
    : restoreCurrent !== undefined)
  const readRestoredPackage = async (
    { id, version, package_sha256 }: Pick<VerifiedRestoreBackup, 'id' | 'version' | 'package_sha256'>,
    status: PackageRestoreResponse['status'],
  ) => {
    const { data: registry, isSuccess } = await refreshPackage(id)
    if (!isSuccess || registry?.source !== 'server') return
    return registry.records.find((entry) => entry.id === id && entry.version === version && entry.status === status
      && entry.package_status === 'admitted' && entry.package_sha256?.toLowerCase() === package_sha256.toLowerCase())
  }
  const finishRestore = (id: string, version: string) => {
    setSelectedAddonId(id)
    setActiveTab(3)
    setRestoreOpen(false)
    setRestoreSelection(null)
    if (pendingRegistration) updateSavedRegistration(registryScope, pendingRegistration, null)
    setRegistrationNotice({ id, outcome: 'restored', version })
  }
  const restoreMutation = useMutation({
    mutationFn: async (selection: RestoreSelection) => {
      const { backup, current } = selection
      const { data } = await apiService.post<PackageRestoreResponse>(
        `/admin/addons/package_restore/${encodeURIComponent(backup.id)}`,
        makeRestoreBody(selection),
        { headers: { 'Content-Type': 'application/octet-stream' }, timeout: 60_000 },
      )
      if (data?.success !== true || data.id !== backup.id || data.version !== backup.version
          || data.package_sha256?.toLowerCase() !== backup.package_sha256.toLowerCase()
          || data.status !== (current ? 'disabled' : 'registered') || data.package_status !== 'admitted'
          || data.package_execution !== false) {
        throw new Error('La réponse du serveur ne confirme pas la restauration.')
      }
      return data
    },
    retry: false,
    onSuccess: async (restored) => {
      if (await readRestoredPackage(restored, restored.status)) {
        finishRestore(restored.id, restored.version)
      } else {
        setRestoreError('restoreRegistryUnconfirmed')
        setRestoreSelection(null)
      }
    },
    onError: async (error, { backup, current }) => {
      const response = (error as { response?: { status?: number; data?: { reason?: string; package_reason?: string } } })?.response
      const details = response?.data
      const key = details?.reason && Object.hasOwn(restoreErrorKeys, details.reason) ? restoreErrorKeys[details.reason] : undefined
      if (!key && !details?.package_reason && mutationResponseUncertain(response?.status)) {
        const restored = await readRestoredPackage(backup, current ? 'disabled' : 'registered')
        const alreadyMatched = current?.version === backup.version
          && current.package_sha256.toLowerCase() === backup.package_sha256.toLowerCase()
        if (!alreadyMatched && restored?.signature_status === 'verified') {
          finishRestore(backup.id, backup.version)
          return
        }
        setRestoreSelection(null)
        setRestoreError('restoreUnconfirmed')
        return
      }
      setRestoreError(details?.package_reason ? packageAdmissionFailure(error) : key ?? 'restoreUnconfirmed')
      await refreshPackage(backup.id)
    },
  })

  const closeRestore = () => {
    if (restoreMutation.isPending) return
    restoreReadRevision.current++
    setRestoreReading(false)
    setRestoreSelection(null)
    setRestoreError(undefined)
    setRestoreOpen(false)
  }
  const pickRestoreFile = async (file: File) => {
    if (restoreMutation.isPending) return
    const revision = ++restoreReadRevision.current
    setRestoreError(undefined)
    setRestoreSelection(null)
    setRestoreReading(true)
    try {
      const backup = await readAddonBackup(file)
      if (restoreReadRevision.current !== revision) return
      const current = addons.find(({ id }) => id === backup.id)
      setRestoreSelection({
        fileName: file.name,
        backup,
        current: current ? { version: current.version, package_sha256: current.packageSha256 } : null,
      })
    } catch (error) {
      if (restoreReadRevision.current !== revision) return
      setRestoreError(error instanceof BackupReadError ? error.key
        : error instanceof SyntaxError ? 'restoreBackupInvalidJson' : 'restoreBackupUnreadable')
    } finally {
      if (restoreReadRevision.current === revision) setRestoreReading(false)
    }
  }

  const pendingAddonId = [
    registerMutation.isPending && registerMutation.variables?.id,
    verifyMutation.isPending && verifyMutation.variables?.addonId,
    transitionMutation.isPending && transitionMutation.variables?.addonId,
    removeMutation.isPending && removeMutation.variables?.addonId,
    backupMutation.isPending && backupMutation.variables?.addonId,
    restoreMutation.isPending && restoreMutation.variables?.backup.id,
    packageMutation.isPending && packageMutation.variables?.addonId,
    candidateMutation.isPending && candidateMutation.variables?.addonId,
    packagePurgeMutation.isPending && packagePurgeMutation.variables?.addonId,
  ].find((id) => typeof id === 'string')
  const operationPending = Boolean(pendingAddonId) || registrationChecking || registrationInProgress
    || checkingPackage || packageInProgress || Boolean(checkingLifecycle)
  const pendingChecksDisabled = operationPending || addonQuery.isFetching || Boolean(registryRetryAt)
  const backupAvailable = registryReady && addonQuery.data?.mutations?.package_backup === true
  const restoreAvailable = registryReady && addonQuery.data?.mutations?.package_restore === true
  const removalAvailable = registryReady && addonQuery.data?.mutations?.uninstall === true
  const lifecycleReadbackPending = registrationScope() === registryScope
    && lifecycleReadbacks.some(({ addonId }) => addonId === selectedAddon.id)
  const removalBlocked = !removalAvailable || operationPending || lifecycleReadbackPending
    || (selectedAddon.status !== 'registered' && selectedAddon.status !== 'disabled')
  const registryTarget = { ...packageTarget, version: selectedAddon.version, from: selectedAddon.status }
  const registryTargetChanged = (target: RegistryTarget | null) => target !== null
    && (!matchesTarget(target) || target.from !== registryTarget.from || target.version !== registryTarget.version)
  const removalTargetChanged = registryTargetChanged(removalTarget)
  const transitionAction = selectedAddon.status === 'active' ? 'disable' : 'enable'
  const transitionActionLabel = (action: RegistryTransition['action']) => t('addonRegistration.lifecycle_' + action)
  const transitions = addonQuery.data?.mutations
  let transitionBlockReason: string | undefined
  if (!registryReady || operationPending) {
    transitionBlockReason = t('addonRegistration.lifecycle_registryBusy')
  } else if (lifecycleReadbackPending) {
    transitionBlockReason = t('addonRegistration.lifecycle_readbackPending')
  } else if (!transitions?.[transitionAction]) {
    transitionBlockReason = t('addonRegistration.lifecycle_notSupported')
  } else if (transitionAction === 'enable') {
    if (selectedAddon.status !== 'registered' && selectedAddon.status !== 'disabled') {
      transitionBlockReason = t('addonRegistration.lifecycle_wrongStatus')
    } else if (selectedAddon.trust !== 'verified') {
      transitionBlockReason = t('addonRegistration.lifecycle_signatureRequired')
    } else if (selectedAddon.packageStatus !== 'admitted' || !packageIntegrityReady || packageHealthQuery.isFetching || packageHealthQuery.isError) {
      transitionBlockReason = t('addonRegistration.lifecycle_packageRequired')
    }
  }
  const transitionTargetChanged = registryTargetChanged(transitionTarget)
  const verificationBlocked = !registryReady || !hasProfiles || operationPending || addonQuery.data?.mutations?.verify !== true
  const startVerification = (target: PackageTarget) => {
    if (verificationBlocked || !matchesTarget(target)) return
    setVerificationTarget(null)
    setVerificationNotice((notice) => notice?.addonId === target.addonId ? null : notice)
    verifyMutation.mutate(target)
  }
  const registrationErrorStatus = (registerMutation.error as { response?: { status?: number } } | null)?.response?.status
  const registrationError = !registerMutation.isError ? undefined
    : registrationErrorStatus === 409 ? t('addonRegistration.duplicate')
      : registrationErrorStatus === 400 ? t('addonRegistration.serverInvalid')
        : registrationErrorStatus === 503 ? t('addonRegistration.trustUnavailable')
          : t('addonRegistration.registrationFailed')
  const packageTargetChanged = purgeTarget !== null && !matchesTarget(purgeTarget)
  const packageUploadBlocked =
    operationPending ||
    packageAdmissionUnconfirmed ||
    !registryReady ||
    !packageIntakeAvailable ||
    selectedAddon.id === EMPTY_PROFILE.id ||
    selectedAddon.status === 'active'
  const packagePurgeBlocked =
    operationPending ||
    (!isPreview && (!registryReady || !packagePurgeAvailable)) ||
    selectedAddon.status === 'active' ||
    selectedAddon.packageStatus === 'missing' ||
    selectedAddon.packageSha256 === '—'
  const candidateStageBlocked =
    operationPending ||
    !registryReady ||
    !candidateStageAvailable ||
    selectedAddon.status === 'active' ||
    selectedAddon.trust !== 'verified' ||
    packageHealthQuery.isError ||
    candidateQuery.isError ||
    !packageIntegrityReady ||
    candidateReady ||
    selectedAddon.packageSha256 === '—'

  const selectPackage = async (file: File | undefined) => {
    if (packageUploadBlocked) return
    setPackageNotice((notice) => notice?.addonId === selectedAddon.id ? null : notice)
    if (!file) {
      setPackageSelection(null)
      return
    }
    if (!file.name.toLocaleLowerCase('fr').endsWith('.zip')) {
      setPackageSelection(null)
      setPackageNotice({ addonId: selectedAddon.id, severity: 'error', key: 'invalidExtension' })
      return
    }
    if (file.size > packageLimits.archive_bytes) {
      setPackageSelection(null)
      setPackageNotice({ addonId: selectedAddon.id, severity: 'error', key: 'tooLarge', limitBytes: packageLimits.archive_bytes })
      return
    }
    if (file.size === 0) {
      setPackageSelection(null)
      setPackageNotice({ addonId: selectedAddon.id, severity: 'error', key: 'emptyFile' })
      return
    }

    const crypto = globalThis.crypto?.subtle
    if (!crypto || !/^[0-9a-f]{64}$/i.test(packageTarget.packageSha256)) {
      setPackageSelection({ ...packageTarget, file, verification: 'server' })
      return
    }

    const pending: PackageSelection = { ...packageTarget, file, verification: 'checking' }
    setPackageSelection(pending)
    const settle = (result: PackageSelection) => setPackageSelection((selection) => selection === pending ? result : selection)
    try {
      const digest = await crypto.digest('SHA-256', await file.arrayBuffer())
      const fingerprint = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
      settle({ ...pending, fingerprint, verification: fingerprint === pending.packageSha256.toLowerCase() ? 'match' : 'mismatch' })
    } catch {
      settle({ ...pending, verification: 'unreadable' })
    }
  }

  return (
    <Box
      className="page-transition"
      sx={{
        maxWidth: 1540,
        mx: 'auto',
        pb: 6,
        pr: { xs: 0, lg: 8 },
        color: '#e7edf2',
        fontFamily: "'Bahnschrift', 'Aptos', sans-serif",
      }}
    >
      <Box
        component="header"
        sx={{
          position: 'relative',
          overflow: 'hidden',
          mb: 2.5,
          p: { xs: 2.25, md: 3.5 },
          border: '1px solid #2b3944',
          borderRadius: '4px',
          background: 'linear-gradient(115deg, #101820 0%, #0b1015 62%, #111a1f 100%)',
          '&::before': {
            content: '""',
            position: 'absolute',
            inset: 0,
            opacity: 0.16,
            pointerEvents: 'none',
            backgroundImage:
              'linear-gradient(rgba(121,213,255,.16) 1px, transparent 1px), linear-gradient(90deg, rgba(121,213,255,.16) 1px, transparent 1px)',
            backgroundSize: '28px 28px',
            maskImage: 'linear-gradient(90deg, black, transparent 78%)',
          },
        }}
      >
        <Stack
          direction={{ xs: 'column', md: 'row' }}
          justifyContent="space-between"
          alignItems={{ xs: 'flex-start', md: 'center' }}
          gap={2}
          sx={{ position: 'relative' }}
        >
          <Box>
            <Stack direction="row" alignItems="center" gap={1} mb={1}>
              <AddonIcon sx={{ color: '#ffb454', fontSize: 18 }} />
              <Typography sx={{ ...monoSx, color: '#ffb454', fontSize: '0.72rem', fontWeight: 800 }}>
                WEBADMIN // EXTENSION CONTROL
              </Typography>
            </Stack>
            <Typography
              component="h1"
              sx={{
                fontSize: { xs: '1.75rem', md: '2.55rem' },
                lineHeight: 1.05,
                fontWeight: 800,
                letterSpacing: '-0.025em',
              }}
            >
              {t('addonRegistration.pageTitle')}
            </Typography>
            <Typography sx={{ color: '#9babb7', mt: 1, maxWidth: 760, fontSize: { xs: '0.86rem', md: '0.96rem' } }}>
              {t('addonRegistration.pageIntro')}
            </Typography>
          </Box>

          <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
            {registrationAvailable && (
              <Button
                variant="outlined"
                disabled={operationPending || registrationUnconfirmed}
                onClick={() => {
                  registerMutation.reset()
                  if (pendingRegistration) updateSavedRegistration(registryScope, pendingRegistration, null)
                  setRegistrationNotice(undefined)
                  setRegistrationOpen(true)
                }}
              >
                {t('addonRegistration.open')}
              </Button>
            )}
            {restoreAvailable && (
              <Button variant="outlined" disabled={operationPending || registrationUnconfirmed} onClick={() => {
                setRestoreSelection(null)
                setRestoreError(undefined)
                setRestoreOpen(true)
              }}>
                {t('addonRegistration.restoreTitle')}
              </Button>
            )}
            <Chip
              icon={registryReady ? <ConnectedIcon /> : isPreview ? <PreviewIcon /> : <WarningIcon />}
              label={registryLabel}
              sx={{
                ...monoSx,
                height: 34,
                color: registryReady ? '#7ee2a8' : '#ffc36a',
                bgcolor: registryReady ? 'rgba(68, 194, 126, 0.1)' : 'rgba(230, 156, 42, 0.1)',
                border: `1px solid ${registryReady ? '#28623f' : '#775523'}`,
                '& .MuiChip-icon': { color: 'inherit' },
              }}
            />
            <Tooltip title={t('addonRegistration.refresh')}>
              <IconButton
                aria-label={t('addonRegistration.refreshAria')}
                disabled={Boolean(registryRetryAt) || addonQuery.isFetching}
                onClick={() => void addonQuery.refetch()}
                sx={{ border: '1px solid #33434e', borderRadius: '3px', color: '#b8c6d0' }}
              >
                <RefreshIcon />
              </IconButton>
            </Tooltip>
          </Stack>
        </Stack>
      </Box>

      {isPreview && (
        <Alert
          severity="warning"
          icon={<PreviewIcon />}
          role="status"
          sx={{
            mb: 2.5,
            bgcolor: 'rgba(125, 83, 23, 0.15)',
            color: '#f1d4a2',
            border: '1px solid #5f4726',
            borderRadius: '3px',
            '& .MuiAlert-icon': { color: '#ffb454' },
          }}
        >
          <strong>Mode démonstration sans serveur.</strong> Les profils ci-dessous servent au contrôle visuel et à la conception du contrat Addon. Aucun package n’est installé, activé ou sauvegardé.
        </Alert>
      )}

      {registryReady && (
        <Alert
          severity={signatureVerificationAvailable ? 'success' : signatureVerificationState === 'invalid' ? 'error' : 'info'}
          icon={<SecurityIcon />}
          role="status"
          sx={{ mb: 2.5, borderRadius: '3px' }}
        >
          <strong>{t('addonRegistration.connected')}</strong>{' '}
          {signatureVerificationAvailable
            ? t('addonRegistration.trustedPublishers', {
              active: addonQuery.data?.trustStore?.trusted_publishers ?? 0,
              total: addonQuery.data?.trustStore?.total_publishers ?? 0,
            })
            : signatureVerificationState === 'invalid'
              ? t('addonRegistration.invalidTrust')
              : t('addonRegistration.noTrust')}
        </Alert>
      )}

      {registryReady && addonQuery.data?.mutations?.quarantine_overview === true && <GlobalQuarantineStorage historyEnabled={historyAvailable} />}

      {registryReady && !hasProfiles && (
        <Alert severity="warning" sx={{ mb: 2.5 }}>
          {registrationAvailable
            ? t('addonRegistration.emptyRegister')
            : t('addonRegistration.empty')}
        </Alert>
      )}
      {pendingRegistration ? (
        <Alert
          severity="warning"
          action={<Button size="small" color="inherit" disabled={pendingChecksDisabled} onClick={recheckRegistration}>
            {t('addonRegistration.recheck')}
          </Button>}
          sx={{ mb: 2 }}
        >
          {t(pendingRegistration.acknowledged ? 'addonRegistration.pendingAccepted' : 'addonRegistration.pendingUnknown', {
            id: displayTechnicalValue(pendingRegistration.manifest.id),
          })}
        </Alert>
      ) : registrationNotice && 'outcome' in registrationNotice && (
        <Alert severity={registrationNotice.severity ?? 'success'} onClose={() => setRegistrationNotice(undefined)} sx={{ mb: 2 }}>
          {t('addonRegistration.' + registrationNotice.outcome, {
            id: displayTechnicalValue(registrationNotice.id),
            version: registrationNotice.version ? displayTechnicalValue(registrationNotice.version) : undefined,
          })}
        </Alert>
      )}
      {removalNotice && (
        <Alert severity={removalNotice.severity} closeText={t('addonRegistration.lifecycle_dismiss')}
          onClose={() => setRemovalNotice(null)} sx={{ mb: 2 }}>
          <Typography variant="body2">
            {t('addonRegistration.lifecycle_' + removalNotice.key, { id: displayTechnicalValue(removalNotice.addonId) })}
          </Typography>
        </Alert>
      )}
      {transitionNotice && (
        <Alert severity={transitionNotice.severity} closeText={t('addonRegistration.lifecycle_dismiss')}
          onClose={() => setTransitionNotice(null)} sx={{ mb: 2 }}>
          <Typography variant="body2"><bdi dir="ltr">{transitionNotice.addonId}</bdi></Typography>
          <Typography variant="body2">{t('addonRegistration.lifecycle_' + transitionNotice.key)}</Typography>
          {transitionNotice.key === 'transitionRejected' && (
            <>
              {transitionNotice.signatureReason && <Typography variant="body2">{formatTrustReason(transitionNotice.signatureReason)}</Typography>}
              {transitionNotice.packageReason && <Typography variant="body2">{formatPackageReason(transitionNotice.packageReason)}</Typography>}
              {transitionNotice.autoDisabled && <Typography variant="body2">{t('addonRegistration.lifecycle_autoDisabled')}</Typography>}
            </>
          )}
        </Alert>
      )}
      {registrationScope() === registryScope && lifecycleReadbacks.map(readback => (
        <Alert key={readback.attempt} severity="warning" closeText={t('addonRegistration.lifecycle_dismiss')}
          onClose={checkingLifecycle?.attempt === readback.attempt ? undefined : () => finishReadback(readback)} sx={{ mb: 2 }}>
          {readback.action !== 'remove' && <Typography variant="body2"><bdi dir="ltr">{readback.addonId}</bdi></Typography>}
          <Typography variant="body2">
            {t(readback.action === 'remove' ? 'addonRegistration.lifecycle_removalUnverified' : 'addonRegistration.lifecycle_transitionUnverified',
              { id: displayTechnicalValue(readback.addonId) })}
          </Typography>
          <Typography variant="body2" aria-live="polite">
            {readback.issue && t('addonRegistration.lifecycle_' + readback.issue)}
          </Typography>
          <Box sx={{ mt: 1 }}>
            <Button size="small" color="inherit" disabled={pendingChecksDisabled}
              aria-busy={checkingLifecycle?.attempt === readback.attempt} onClick={() => void recheckLifecycle(readback)}>
              {t('addonRegistration.recheck')}
            </Button>
          </Box>
        </Alert>
      ))}
      {unconfirmedPackages.map((attempt) => (
        <Alert key={attempt.attempt} severity="warning" sx={{ mb: 2, overflowWrap: 'anywhere' }}
          action={<Button color="inherit" size="small" disabled={pendingChecksDisabled}
            onClick={() => {
              if (retryDeadline.current || pendingChecksDisabled) return
              setSelectedAddonId(attempt.addonId)
              setActiveTab(3)
              void verifyPackageAdmission(attempt)
            }}>{t('addonZip.recheck')}</Button>}>
          {t('addonZip.pending', { id: displayTechnicalValue(attempt.addonId) })}
        </Alert>
      ))}
      {packageNotice && !addons.some((addon) => addon.id === packageNotice.addonId) && (
        <Alert severity={packageNotice.severity} onClose={() => setPackageNotice(null)} sx={{ mb: 2 }}>
          {formatZipFeedback(packageNotice)}
        </Alert>
      )}

      {registryRetryAt ? (
        <Alert severity="warning" role="status" sx={{ mb: 2.5 }}>
          {t('addonRegistration.registryRateLimited')}
        </Alert>
      ) : addonQuery.isError && (
        <Alert
          severity="error"
          action={<Button color="inherit" size="small" disabled={addonQuery.isFetching} onClick={() => void addonQuery.refetch()}>
            {t('addonRegistration.registryRetry')}
          </Button>}
          sx={{ mb: 2.5 }}
        >
          {t(source === 'server' ? 'addonRegistration.registryStale' : 'addonRegistration.registryLoadFailed')}
        </Alert>
      )}

      {addonQuery.isFetching && <LinearProgress aria-label={t('addonRegistration.registryLoading')} sx={{ mb: 2 }} />}
      {pendingAddonId && (
        <Alert role="status" severity="info" sx={{ mb: 2 }}>
          Opération en cours pour {addons.find((addon) => addon.id === pendingAddonId)?.name ?? pendingAddonId}.
        </Alert>
      )}

      {source && <Grid container spacing={1.5} mb={2.5}>
        {[
          { label: 'Profils déclarés', value: String(addons.length).padStart(2, '0'), icon: <CatalogIcon /> },
          { label: 'Packages admis', value: `${admittedPackageCount}/${addons.length}`, icon: <PackageIcon /> },
          { label: 'Signatures vérifiées', value: `${verifiedCount}/${addons.length}`, icon: <SignedIcon /> },
          { label: 'Transitions contrat', value: String(exposedMutationCount).padStart(2, '0'), icon: <LockIcon /> },
        ].map((metric) => (
          <Grid key={metric.label} size={{ xs: 6, lg: 3 }}>
            <Paper sx={{ ...panelSx, p: { xs: 1.5, md: 2 } }}>
              <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
                <Box>
                  <SectionLabel>{metric.label}</SectionLabel>
                  <Typography sx={{ ...monoSx, mt: 0.6, fontSize: { xs: '1.35rem', md: '1.75rem' }, fontWeight: 800 }}>
                    {metric.value}
                  </Typography>
                </Box>
                <Box sx={{ color: '#607988', '& svg': { fontSize: 21 } }}>{metric.icon}</Box>
              </Stack>
            </Paper>
          </Grid>
        ))}
      </Grid>}

      <Paper sx={{ ...panelSx, mb: 2.5, overflow: 'hidden' }}>
        <Tabs
          value={activeTab}
          onChange={(_, value: number) => setActiveTab(value)}
          variant="scrollable"
          scrollButtons="auto"
          aria-label={t('addonRegistration.sections')}
          sx={{
            px: { xs: 0.5, md: 1.5 },
            minHeight: 54,
            borderBottom: '1px solid #25313a',
            '& .MuiTab-root': { ...monoSx, minHeight: 54, fontSize: '0.72rem', color: '#8496a3' },
            '& .Mui-selected': { color: '#ffb454 !important' },
            '& .MuiTabs-indicator': { bgcolor: '#ffb454', height: 2 },
          }}
        >
          <Tab icon={<AdapterIcon fontSize="small" />} iconPosition="start" label={t('addonRegistration.overviewTab')} />
          <Tab icon={<CatalogIcon fontSize="small" />} iconPosition="start" label={t('addonRegistration.catalogTab')} />
          <Tab component="button" ref={compatibilityTab} icon={<SecurityIcon fontSize="small" />} iconPosition="start" label={t('addonRegistration.compatibilityTab')} />
          <Tab icon={<LifecycleIcon fontSize="small" />} iconPosition="start" label={t('addonRegistration.lifecycleTab')} />
        </Tabs>

        <Box sx={{ p: { xs: 1.5, md: 2.5 } }}>
          {hasProfiles && activeTab === 0 && (
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, lg: 7 }}>
                <Paper sx={{ ...panelSx, p: { xs: 2, md: 2.5 }, height: '100%' }}>
                  <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" gap={2} mb={2.5}>
                    <Box>
                      <SectionLabel>Profil sélectionné</SectionLabel>
                      <Typography variant="h5" sx={{ mt: 0.5, fontWeight: 800 }}>{selectedAddon.name}</Typography>
                      <Typography sx={{ color: '#92a3af', mt: 0.75, maxWidth: 700 }}>{selectedAddon.summary}</Typography>
                    </Box>
                    <Stack alignItems={{ xs: 'flex-start', sm: 'flex-end' }} gap={1}>
                      <Chip
                        label={STATUS_TONES[selectedAddon.status].label}
                        size="small"
                        sx={{
                          ...monoSx,
                          color: STATUS_TONES[selectedAddon.status].color,
                          bgcolor: STATUS_TONES[selectedAddon.status].background,
                          border: `1px solid ${STATUS_TONES[selectedAddon.status].color}55`,
                        }}
                      />
                      <Typography sx={{ ...monoSx, color: '#718492', fontSize: '0.7rem' }}>v{selectedAddon.version}</Typography>
                    </Stack>
                  </Stack>

                  <Stack
                    direction={{ xs: 'column', sm: 'row' }}
                    justifyContent="space-between"
                    alignItems={{ xs: 'flex-start', sm: 'center' }}
                    gap={1}
                    sx={{ mb: 2.25, p: 1.4, bgcolor: '#090e12', border: `1px solid ${TRUST_TONES[selectedAddon.trust].color}55` }}
                  >
                    <Stack direction="row" alignItems="center" gap={1}>
                      <SecurityIcon sx={{ color: TRUST_TONES[selectedAddon.trust].color, fontSize: 19 }} />
                      <Box>
                        <Typography sx={{ ...monoSx, color: TRUST_TONES[selectedAddon.trust].color, fontSize: '0.68rem', fontWeight: 800 }}>
                          CONFIANCE · {TRUST_TONES[selectedAddon.trust].label.toUpperCase()}
                        </Typography>
                        <Typography sx={{ color: '#a9b8c2', fontSize: '0.76rem', mt: 0.25 }}>{selectedAddon.trustReason}</Typography>
                      </Box>
                    </Stack>
                    <Typography sx={{ ...monoSx, color: '#718492', fontSize: '0.64rem' }}>{selectedAddon.lastVerified}</Typography>
                  </Stack>

                  <Stack
                    direction={{ xs: 'column', sm: 'row' }}
                    justifyContent="space-between"
                    alignItems={{ xs: 'flex-start', sm: 'center' }}
                    gap={1}
                    sx={{ mb: 2.25, p: 1.4, bgcolor: '#090e12', border: `1px solid ${PACKAGE_TONES[selectedAddon.packageStatus].color}55` }}
                  >
                    <Stack direction="row" alignItems="center" gap={1}>
                      <PackageIcon sx={{ color: PACKAGE_TONES[selectedAddon.packageStatus].color, fontSize: 19 }} />
                      <Box>
                        <Typography sx={{ ...monoSx, color: PACKAGE_TONES[selectedAddon.packageStatus].color, fontSize: '0.68rem', fontWeight: 800 }}>
                          PACKAGE · {PACKAGE_TONES[selectedAddon.packageStatus].label.toUpperCase()}
                        </Typography>
                        <Typography sx={{ color: '#a9b8c2', fontSize: '0.76rem', mt: 0.25 }}>{formatPackageReason(selectedAddon.packageReason)}</Typography>
                      </Box>
                    </Stack>
                    <Typography sx={{ ...monoSx, color: '#718492', fontSize: '0.64rem' }}>
                      {selectedAddon.packageSize} · {selectedAddon.packageEntries} · {selectedAddon.packageUncompressed} décompressé
                    </Typography>
                  </Stack>

                  <Grid container spacing={1.25} mb={2.5}>
                    {[
                      { label: 'Runtime', value: selectedAddon.runtime, icon: <RuntimeIcon /> },
                      { label: 'Redémarrage', value: selectedAddon.restart, icon: <DeployIcon /> },
                      { label: 'Budget CPU', value: selectedAddon.cpuBudget, icon: <BudgetIcon /> },
                      { label: 'Mémoire', value: selectedAddon.memoryBudget, icon: <PackageIcon /> },
                    ].map((item) => (
                      <Grid key={item.label} size={{ xs: 12, sm: 6 }}>
                        <Box sx={{ p: 1.5, bgcolor: '#0a0f13', border: '1px solid #202c34', minHeight: 78 }}>
                          <Stack direction="row" gap={1.25}>
                            <Box sx={{ color: '#6e8999', '& svg': { fontSize: 19 } }}>{item.icon}</Box>
                            <Box>
                              <SectionLabel>{item.label}</SectionLabel>
                              <Typography sx={{ mt: 0.4, fontSize: '0.84rem', fontWeight: 650 }}>{item.value}</Typography>
                            </Box>
                          </Stack>
                        </Box>
                      </Grid>
                    ))}
                  </Grid>

                  <Divider sx={{ borderColor: '#25313a', mb: 2 }} />
                  <SectionLabel>Familles de jeux</SectionLabel>
                  <Stack direction="row" gap={1} flexWrap="wrap" mt={1} useFlexGap>
                    {selectedAddon.gameFamilies.map((family) => (
                      <Chip key={family} label={family} size="small" variant="outlined" sx={{ borderColor: '#3a4b57', color: '#bdc9d1' }} />
                    ))}
                  </Stack>
                </Paper>
              </Grid>

              <Grid size={{ xs: 12, lg: 5 }}>
                <Paper sx={{ ...panelSx, p: { xs: 2, md: 2.5 }, height: '100%' }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
                    <Box>
                      <SectionLabel>Couverture métier</SectionLabel>
                      <Typography sx={{ fontWeight: 750, mt: 0.4 }}>Éléments à ne pas oublier</Typography>
                    </Box>
                    <CoverageIcon sx={{ color: '#607988' }} />
                  </Stack>
                  <Stack gap={0.85}>
                    {CONTENT_COVERAGE.map((domain) => {
                      const tone = COVERAGE_TONES[domain.status]
                      return (
                        <Box
                          key={domain.id}
                          sx={{
                            display: 'grid',
                            gridTemplateColumns: { xs: '1fr auto', sm: '118px 1fr auto' },
                            alignItems: 'center',
                            gap: 1.25,
                            p: 1.15,
                            bgcolor: '#090e12',
                            borderLeft: `2px solid ${tone.color}`,
                          }}
                        >
                          <Typography sx={{ fontWeight: 720, fontSize: '0.8rem' }}>{domain.label}</Typography>
                          <Typography sx={{ color: '#7f919e', fontSize: '0.72rem', display: { xs: 'none', sm: 'block' } }}>
                            {domain.detail}
                          </Typography>
                          <Typography sx={{ ...monoSx, color: tone.color, fontSize: '0.62rem', fontWeight: 800 }}>
                            {tone.label.toUpperCase()}
                          </Typography>
                        </Box>
                      )
                    })}
                  </Stack>
                </Paper>
              </Grid>
            </Grid>
          )}

          {activeTab === 1 && (
            <Box>
              <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" gap={2} mb={2}>
                <TextField
                  inputRef={searchInput}
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={t('addonRegistration.catalogSearchPlaceholder')}
                  size="small"
                  inputProps={{ 'aria-label': t('addonRegistration.catalogSearch') }}
                  InputProps={{
                    startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment>,
                    endAdornment: search && (
                      <InputAdornment position="end">
                        <IconButton
                          aria-label={t('addonRegistration.catalogClearSearch')}
                          size="small"
                          onClick={() => {
                            setSearch('')
                            searchInput.current?.focus()
                          }}
                        >
                          <ClearSearchIcon fontSize="small" />
                        </IconButton>
                      </InputAdornment>
                    ),
                  }}
                  sx={{ minWidth: { md: 320 }, '& .MuiOutlinedInput-root': { bgcolor: '#090e12', borderRadius: '3px' } }}
                />
              </Stack>

              <Suspense fallback={<LinearProgress aria-label={t('addonRegistration.catalogLoading')} />}>
                <PublishedAddonCatalog
                  search={search}
                  onInspectBedrock={() => {
                    setActiveTab(2)
                    compatibilityTab.current?.focus()
                  }}
                />
              </Suspense>
              {hasProfiles && <Typography component="h3" variant="h6" sx={{ fontWeight: 800, mb: 1.5 }}>Profils du registre local</Typography>}
              <Grid container spacing={1.5}>
                {hasProfiles && filteredAddons.length === 0 && (
                  <Grid size={{ xs: 12 }}>
                    <Alert severity="info">Aucun addon ne correspond au filtre courant.</Alert>
                  </Grid>
                )}
                {filteredAddons.map((addon) => {
                  const tone = STATUS_TONES[addon.status]
                  const isSelected = addon.id === selectedAddon.id
                  return (
                    <Grid key={addon.id} size={{ xs: 12, md: 6, xl: 4 }}>
                      <Card
                        component="button"
                        type="button"
                        onClick={() => setSelectedAddonId(addon.id)}
                        aria-pressed={isSelected}
                        sx={{
                          ...panelSx,
                          width: '100%',
                          height: '100%',
                          p: 0,
                          textAlign: 'left',
                          color: 'inherit',
                          cursor: 'pointer',
                          borderColor: isSelected ? '#ffb454' : '#25313a',
                          transition: 'border-color 160ms ease, transform 160ms ease',
                          '&:hover': { borderColor: '#708694', transform: 'translateY(-2px)' },
                          '&:focus-visible': { outline: '2px solid #79d5ff', outlineOffset: 2 },
                        }}
                      >
                        <Box sx={{ p: 2.25 }}>
                          <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={1}>
                            <Box>
                              <Typography sx={{ ...monoSx, color: '#758b99', fontSize: '0.64rem' }}>{addon.id}</Typography>
                              <Typography sx={{ fontWeight: 800, mt: 0.7, fontSize: '1rem' }}>{addon.name}</Typography>
                            </Box>
                            <Box sx={{ width: 9, height: 9, borderRadius: '50%', bgcolor: tone.color, boxShadow: `0 0 0 4px ${tone.background}` }} />
                          </Stack>
                          <Typography sx={{ color: '#8799a5', mt: 1.2, fontSize: '0.78rem', minHeight: 38 }}>{addon.summary}</Typography>
                          <Stack direction="row" justifyContent="space-between" alignItems="center" mt={2}>
                            <Chip label={addon.category} size="small" sx={{ ...monoSx, bgcolor: '#151d23', color: '#aab9c3', fontSize: '0.62rem' }} />
                            <Typography sx={{ ...monoSx, color: tone.color, fontSize: '0.65rem', fontWeight: 800 }}>
                              {tone.label.toUpperCase()} · v{addon.version}
                            </Typography>
                          </Stack>
                        </Box>
                      </Card>
                    </Grid>
                  )
                })}
              </Grid>
            </Box>
          )}

          {activeTab === 2 && (
            <Grid container spacing={2}>
              {hasProfiles && <Grid size={{ xs: 12, xl: 8 }}>
                <Paper sx={{ ...panelSx, overflow: 'hidden' }}>
                  <Box sx={{ p: 2.25, borderBottom: '1px solid #25313a' }}>
                    <SectionLabel>Matrice de compatibilité</SectionLabel>
                    <Typography sx={{ fontWeight: 800, mt: 0.4 }}>Contrats runtime déclarés</Typography>
                  </Box>
                  <TableContainer>
                    <Table size="small" aria-label="Matrice de compatibilité des addons">
                      <TableHead>
                        <TableRow sx={{ bgcolor: '#090e12' }}>
                          {['Profil', 'Runtime', 'Confiance', 'Package', 'Redémarrage', 'Budget'].map((heading) => (
                            <TableCell key={heading} sx={{ ...monoSx, color: '#7f94a3', borderColor: '#25313a', fontSize: '0.65rem' }}>{heading.toUpperCase()}</TableCell>
                          ))}
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {addons.map((addon) => (
                          <TableRow key={addon.id} hover>
                            <TableCell sx={{ borderColor: '#202a31' }}>
                              <Typography sx={{ fontWeight: 750, fontSize: '0.8rem' }}>{addon.name}</Typography>
                              <Typography sx={{ ...monoSx, color: '#6f8390', fontSize: '0.62rem' }}>v{addon.version}</Typography>
                            </TableCell>
                            <TableCell sx={{ ...monoSx, color: '#a9b7c1', borderColor: '#202a31', fontSize: '0.68rem' }}>{addon.runtime}</TableCell>
                            <TableCell sx={{ borderColor: '#202a31' }}>
                              <Chip
                                icon={addon.trust === 'verified' ? <SignedIcon /> : <WarningIcon />}
                                label={TRUST_TONES[addon.trust].label}
                                size="small"
                                title={addon.trustReason}
                                sx={{
                                  ...monoSx,
                                  color: TRUST_TONES[addon.trust].color,
                                  bgcolor: '#10171c',
                                  '& .MuiChip-icon': { color: 'inherit' },
                                }}
                              />
                            </TableCell>
                            <TableCell sx={{ borderColor: '#202a31' }}>
                              <Chip
                                icon={addon.packageStatus === 'admitted' ? <CheckIcon /> : <WarningIcon />}
                                label={PACKAGE_TONES[addon.packageStatus].label}
                                size="small"
                                title={`${formatPackageReason(addon.packageReason)} · ${addon.packageSize}`}
                                sx={{
                                  ...monoSx,
                                  color: PACKAGE_TONES[addon.packageStatus].color,
                                  bgcolor: '#10171c',
                                  '& .MuiChip-icon': { color: 'inherit' },
                                }}
                              />
                            </TableCell>
                            <TableCell sx={{ color: '#a9b7c1', borderColor: '#202a31', fontSize: '0.75rem' }}>{addon.restart}</TableCell>
                            <TableCell sx={{ ...monoSx, color: '#a9b7c1', borderColor: '#202a31', fontSize: '0.68rem' }}>{addon.cpuBudget}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </Paper>
              </Grid>}

              {hasProfiles && <Grid size={{ xs: 12, xl: 4 }}>
                <Stack gap={2}>
                  <Paper sx={{ ...panelSx, p: 2.25 }}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center">
                      <Box>
                        <SectionLabel>Permissions minimales</SectionLabel>
                        <Typography sx={{ fontWeight: 800, mt: 0.4 }}>{selectedAddon.name}</Typography>
                      </Box>
                      <PolicyIcon sx={{ color: '#607988' }} />
                    </Stack>
                    <Stack gap={1} mt={2}>
                      {selectedAddon.permissions.map((permission) => (
                        <Stack key={permission} direction="row" gap={1} alignItems="center">
                          <CheckIcon sx={{ color: '#7ee2a8', fontSize: 16 }} />
                          <Typography sx={{ ...monoSx, fontSize: '0.72rem', color: '#b9c6cf' }}>{permission}</Typography>
                        </Stack>
                      ))}
                    </Stack>
                  </Paper>

                  <Alert
                    severity="info"
                    icon={<SecurityIcon />}
                    sx={{ bgcolor: 'rgba(32, 112, 148, 0.12)', border: '1px solid #244c60', color: '#b9ddeb', borderRadius: '3px' }}
                  >
                    Le modèle cible est à capacités explicites : aucun accès hôte, réseau ou base de données implicite. Signature, hash, SBOM et quotas doivent être validés avant activation.
                  </Alert>

                  <Paper sx={{ ...panelSx, p: 2.25 }}>
                    <Stack direction="row" justifyContent="space-between">
                      <Box>
                        <SectionLabel>Compatibilité legacy</SectionLabel>
                        <Typography sx={{ fontWeight: 800, mt: 0.4 }}>Canal isolé</Typography>
                      </Box>
                      <LockIcon sx={{ color: '#ff8f88' }} />
                    </Stack>
                    <Typography sx={{ color: '#899ba7', fontSize: '0.78rem', mt: 1.5 }}>
                      Désactivé par défaut. Réservé aux logiciels et protocoles dont l’opérateur possède les droits. Aucun redirecteur DNS ni patch privé n’est activé depuis cette interface.
                    </Typography>
                  </Paper>
                </Stack>
              </Grid>}
            </Grid>
          )}

          {hasProfiles && activeTab === 3 && (
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, lg: 8 }}>
                <Paper sx={{ ...panelSx, p: { xs: 2, md: 2.5 } }}>
                  <SectionLabel>Pipeline de déploiement cible</SectionLabel>
                  <Typography variant="h6" sx={{ fontWeight: 800, mt: 0.4, mb: 2.5 }}>Du package au rollout</Typography>
                  <Stack gap={1.1}>
                    {[ 
                      { index: '01', label: 'Inspecter le manifeste', detail: 'Semver, moteur cible, dépendances, conflits et migrations', icon: <PackageIcon /> },
                      { index: '02', label: 'Admettre en quarantaine', detail: 'ZIP, SHA-256 signé, SBOM borné, chemins portables, CRC et limites anti-bombe', icon: <PackageIcon /> },
                      { index: '03', label: 'Préparer le candidat sandbox', detail: 'Copie locale adressée par SHA-256, sans écrasement et sans exécution', icon: <LockIcon /> },
                      { index: '04', label: 'Évaluer les capacités', detail: 'Permissions minimales et quotas CPU, mémoire, réseau et stockage', icon: <PolicyIcon /> },
                      { index: '05', label: 'Déployer en canary', detail: 'Un shard isolé, seuils de santé et arrêt automatique sur régression', icon: <DeployIcon /> },
                      { index: '06', label: 'Promouvoir ou restaurer', detail: 'Rolling update, journal d’audit et rollback vers le package signé', icon: <LifecycleIcon /> },
                    ].map((step, index, steps) => (
                      <Box
                        key={step.index}
                        sx={{ display: 'grid', gridTemplateColumns: '42px 34px 1fr auto', gap: 1.25, alignItems: 'center' }}
                      >
                        <Typography sx={{ ...monoSx, color: '#ffb454', fontSize: '0.7rem', fontWeight: 800 }}>{step.index}</Typography>
                        <Box sx={{ color: '#6c8594', display: 'grid', placeItems: 'center', '& svg': { fontSize: 20 } }}>{step.icon}</Box>
                        <Box sx={{ p: 1.35, bgcolor: '#090e12', border: '1px solid #202b32' }}>
                          <Typography sx={{ fontWeight: 760, fontSize: '0.82rem' }}>{step.label}</Typography>
                          <Typography sx={{ color: '#7f919e', fontSize: '0.72rem', mt: 0.35 }}>{step.detail}</Typography>
                        </Box>
                        <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: index === steps.length - 1 ? '#ffc36a' : '#38505f' }} />
                      </Box>
                    ))}
                  </Stack>
                </Paper>
              </Grid>

              <Grid size={{ xs: 12, lg: 4 }}>
                <Stack gap={2}>
                  <Paper sx={{ ...panelSx, p: 2.25 }}>
                    <SectionLabel>Garde-fous obligatoires</SectionLabel>
                    <Stack gap={1.25} mt={1.5}>
                      {[
                        'Approbation humaine visible',
                        'Copie adressée par hash, sans écrasement',
                        'Canary shard avant promotion',
                        'Seuils santé et budgets mesurés',
                        'Rollback signé et testé',
                        'Journal d’audit immuable',
                      ].map((guardrail) => (
                        <Stack key={guardrail} direction="row" gap={1} alignItems="center">
                          <CheckIcon sx={{ color: '#7ee2a8', fontSize: 17 }} />
                          <Typography sx={{ fontSize: '0.78rem', color: '#b7c4cd' }}>{guardrail}</Typography>
                        </Stack>
                      ))}
                    </Stack>
                  </Paper>

                  <Paper sx={{ ...panelSx, p: 2.25, borderColor: `${packageHealthColor}66` }}>
                    <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={1}>
                      <Box sx={{ minWidth: 0 }}>
                        <SectionLabel>Intégrité de quarantaine</SectionLabel>
                        <Typography sx={{ fontWeight: 800, mt: 0.4 }}>Preuve disque actuelle</Typography>
                      </Box>
                      <Chip
                        icon={packageIntegrityReady ? <CheckIcon /> : <WarningIcon />}
                        label={packageHealthQuery.isFetching && !isPreview ? 'Audit…' : packageHasOrphans ? 'À nettoyer' : packageHealth?.healthy && !packageSbomReady ? 'SBOM requis' : packageIntegrityReady ? 'Intègre' : selectedAddon.packageStatus === 'missing' ? 'Absente' : 'Bloquée'}
                        size="small"
                        sx={{ ...monoSx, color: packageHealthColor, bgcolor: '#10171c', '& .MuiChip-icon': { color: 'inherit' } }}
                      />
                    </Stack>
                    <Typography sx={{ color: '#8ea0ac', fontSize: '0.74rem', mt: 1.2, overflowWrap: 'anywhere' }}>
                      {formatPackageReason(packageHealth?.package_reason ?? selectedAddon.packageReason)}
                    </Typography>
                    <Stack gap={0.8} mt={1.5}>
                      {[
                        { label: 'Archive SHA-256', value: packageHealth?.archive_verified ? 'VÉRIFIÉE' : 'NON VÉRIFIÉE', ok: packageHealth?.archive_verified },
                        { label: 'Inventaire extrait', value: packageHealth?.contents_verified ? `${packageHealth.file_count} FICHIERS` : 'NON VÉRIFIÉ', ok: packageHealth?.contents_verified },
                        { label: 'SBOM', value: packageSbomReady && packageHealth ? `${SBOM_FORMATS[packageHealth.sbom_format]} · V${packageHealth.sbom_spec_version}` : 'REQUIS POUR ACTIVATION', ok: packageSbomReady },
                        { label: 'Composants déclarés', value: String(packageHealth?.sbom_component_count ?? 0).padStart(2, '0'), ok: packageSbomReady },
                        { label: 'Artefacts orphelins', value: String(packageHealth?.orphan_entries ?? 0).padStart(2, '0'), ok: (packageHealth?.orphan_entries ?? 0) === 0 },
                      ].map((item) => (
                        <Stack key={item.label} direction="row" justifyContent="space-between" gap={1} sx={{ p: 1, bgcolor: '#090e12' }}>
                          <Typography sx={{ color: '#8497a4', fontSize: '0.7rem' }}>{item.label}</Typography>
                          <Typography sx={{ ...monoSx, color: item.ok ? '#7ee2a8' : '#ffc36a', fontSize: '0.62rem', fontWeight: 800 }}>{item.value}</Typography>
                        </Stack>
                      ))}
                    </Stack>
                    {packageHealthQuery.isError && !isPreview && (
                      <Alert severity="error" sx={{ mt: 1.25, borderRadius: '3px' }}>Audit disque indisponible. L’activation échouera fermée.</Alert>
                    )}
                    {packageHealth?.healthy && !packageSbomReady && (
                      <Alert severity="warning" sx={{ mt: 1.25, borderRadius: '3px' }}>Archive intacte, mais activation bloquée jusqu’à l’ajout d’un SBOM CycloneDX ou SPDX valide.</Alert>
                    )}
                    {retainedPackage && (
                      <Alert severity="info" sx={{ mt: 1.25, borderRadius: '3px' }}>
                        Un ZIP conforme est déjà présent en quarantaine. Rattachez-le au manifeste pour actualiser son état dans le registre.
                      </Alert>
                    )}
                    {purgeNotice?.addonId === selectedAddon.id && (
                      <Alert severity={purgeNotice.severity} sx={{ mt: 1.25, borderRadius: '3px' }}>
                        {purgeNotice.message}
                      </Alert>
                    )}
                    {verificationNotice?.addonId === selectedAddon.id && (
                      <Alert severity={verificationNotice.severity} sx={{ mt: 1.25, borderRadius: '3px' }}>
                        {verificationNotice.message}
                      </Alert>
                    )}
                    <Stack direction={{ xs: 'column', sm: 'row', lg: 'column' }} gap={1} mt={1.5}>
                      {backupAvailable && (
                        <Button
                          fullWidth variant="outlined" disabled={!hasVerifiedPackage || operationPending}
                          onClick={() => backupMutation.mutate({ ...packageTarget, version: selectedAddon.version })}
                        >
                          Télécharger la sauvegarde Add-on
                        </Button>
                      )}
                      {backupMutation.isError && matchesTarget(backupMutation.variables ?? null) && (
                        <Alert severity="error">Sauvegarde indisponible. Actualisez le registre et vérifiez le paquet en quarantaine.</Alert>
                      )}
                      <Button
                        fullWidth
                        variant="outlined"
                        disabled={verificationBlocked}
                        startIcon={<SignedIcon />}
                        onClick={() => {
                          if (selectedAddon.status === 'active') setVerificationTarget(packageTarget)
                          else startVerification(packageTarget)
                        }}
                        sx={{ ...monoSx, borderRadius: '3px' }}
                      >
                        {retainedPackage ? 'Rattacher le paquet conservé' : 'Vérifier la signature et le paquet'}
                      </Button>
                      <Button
                        fullWidth
                        disabled={!registryReady || packageHealthQuery.isFetching}
                        variant="outlined"
                        startIcon={<AuditIcon />}
                        onClick={() => packageHealthQuery.refetch()}
                        sx={{ ...monoSx, borderRadius: '3px' }}
                      >
                        Auditer maintenant
                      </Button>
                      <Button
                        fullWidth
                        disabled={packagePurgeBlocked}
                        color="error"
                        variant="outlined"
                        startIcon={<PurgeIcon />}
                        onClick={() => {
                          setPurgeNotice((notice) => notice?.addonId === selectedAddon.id ? null : notice)
                          setPurgeConfirmation('')
                          setPurgeTarget(packageTarget)
                        }}
                        sx={{ ...monoSx, borderRadius: '3px' }}
                      >
                        {isPreview ? 'Prévisualiser la purge' : 'Purger la quarantaine'}
                      </Button>
                    </Stack>
                    {historyAvailable && (
                      <PackageHistoryPanel key={selectedAddon.id} addonId={selectedAddon.id} label="Versions précédentes"
                        version={selectedAddon.version} packageSha256={selectedAddon.packageSha256} operationPending={operationPending} />
                    )}
                    {registryReady && addonQuery.data?.mutations?.package_storage === true && (
                      <QuarantineStorage addonId={selectedAddon.id} />
                    )}
                  </Paper>

                  <Paper sx={{ ...panelSx, p: 2.25, borderColor: `${candidateColor}66` }}>
                    <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={1}>
                      <Box sx={{ minWidth: 0 }}>
                        <SectionLabel>Candidat sandbox</SectionLabel>
                        <Typography sx={{ fontWeight: 800, mt: 0.4 }}>Passage local contrôlé</Typography>
                      </Box>
                      <Chip
                        icon={candidateReady ? <CheckIcon /> : <LockIcon />}
                        label={candidateQuery.isFetching && !isPreview ? 'Audit…' : candidateReady ? 'Prêt pour revue' : candidate?.candidate_status === 'rejected' ? 'Intégrité refusée' : 'Non préparé'}
                        size="small"
                        sx={{ ...monoSx, color: candidateColor, bgcolor: '#10171c', '& .MuiChip-icon': { color: 'inherit' } }}
                      />
                    </Stack>

                    <Typography sx={{ color: '#8ea0ac', fontSize: '0.74rem', mt: 1.2 }}>
                      {candidateReady
                        ? 'L’archive vérifiée possède une copie candidate dédiée. La revue humaine reste obligatoire.'
                        : 'Aucune copie candidate exploitable. Signature, archive, SBOM et quarantaine propre sont requis.'}
                    </Typography>

                    <Stack gap={0.8} mt={1.5}>
                      {[
                        { label: 'Cible', value: 'SANDBOX LOCAL', ok: candidateReady },
                        { label: 'Artefact', value: candidate?.artifact_verified ? 'SHA-256 VÉRIFIÉ' : 'NON PRÉPARÉ', ok: candidate?.artifact_verified },
                        { label: 'Approbation', value: candidate?.approval_status === 'awaiting_human_approval' ? 'ATTENTE HUMAINE' : 'NON DEMANDÉE', ok: false },
                        { label: 'Exécution', value: 'NON EXÉCUTÉ', ok: true },
                        { label: 'Canary', value: 'NON DÉMARRÉ', ok: true },
                      ].map((item) => (
                        <Stack key={item.label} direction="row" justifyContent="space-between" gap={1} sx={{ p: 1, bgcolor: '#090e12' }}>
                          <Typography sx={{ color: '#8497a4', fontSize: '0.7rem' }}>{item.label}</Typography>
                          <Typography sx={{ ...monoSx, color: item.ok ? '#7ee2a8' : '#ffc36a', fontSize: '0.62rem', fontWeight: 800, textAlign: 'right' }}>{item.value}</Typography>
                        </Stack>
                      ))}
                    </Stack>

                    {candidate?.package_sha256 && (
                      <Box sx={{ mt: 1.25, p: 1.1, bgcolor: '#080c0f', border: '1px solid #1d2930' }}>
                        <Typography sx={{ ...monoSx, color: '#6f8492', fontSize: '0.6rem' }}>PACKAGE CONTENT-ADDRESSED</Typography>
                        <Typography sx={{ ...monoSx, color: '#b7c6cf', fontSize: '0.66rem', mt: 0.4, overflowWrap: 'anywhere' }}>
                          {candidate.package_sha256}
                        </Typography>
                        <Typography sx={{ color: '#718491', fontSize: '0.66rem', mt: 0.55 }}>
                          {formatBytes(candidate.archive_size_bytes)} · {formatRegistryDate(candidate.staged_at)}
                        </Typography>
                      </Box>
                    )}

                    <Alert severity="info" icon={<LockIcon />} sx={{ mt: 1.25, borderRadius: '3px' }}>
                      Cette étape ne lance ni module WASM, ni processus, ni serveur de jeu.
                    </Alert>
                    {candidateQuery.isError && !isPreview && (
                      <Alert severity="error" sx={{ mt: 1.25, borderRadius: '3px' }}>État candidat indisponible. Le passage vers le canary reste bloqué.</Alert>
                    )}
                    {candidateNotice?.addonId === selectedAddon.id && (
                      <Alert severity={candidateNotice.severity} sx={{ mt: 1.25, borderRadius: '3px' }}>
                        {candidateNotice.message}
                      </Alert>
                    )}
                    <Button
                      fullWidth
                      disabled={candidateStageBlocked}
                      variant="outlined"
                      startIcon={candidateReady ? <CheckIcon /> : <LockIcon />}
                      onClick={() => {
                        setCandidateNotice((notice) => notice?.addonId === selectedAddon.id ? null : notice)
                        candidateMutation.mutate(packageTarget)
                      }}
                      sx={{ ...monoSx, borderRadius: '3px', mt: 1.5 }}
                    >
                      {candidateMutation.isPending && pendingAddonId === selectedAddon.id ? 'Copie contrôlée…' : candidateReady ? 'Candidat déjà préparé' : isPreview ? 'Prévisualisation seulement' : 'Préparer le candidat'}
                    </Button>
                  </Paper>

                  <Paper sx={{ ...panelSx, p: 2.25, borderColor: '#49391f' }}>
                    <SectionLabel>Zone de mutation</SectionLabel>
                    <Typography sx={{ color: '#8ea0ac', fontSize: '0.76rem', mt: 1, mb: 2 }}>
                      {isPreview
                        ? 'Le contrat expose huit mutations durables, dont l’admission, la copie candidate et la purge confirmée. Cet aperçu ne modifie aucun fichier.'
                        : 'L’archive est conservée en quarantaine après contrôle SHA-256, CRC, chemins et limites anti-bombe. Son admission ne l’installe pas et ne l’exécute jamais.'}
                    </Typography>
                    <Stack spacing={1} sx={{ mb: 2 }}>
                      <Button
                        fullWidth
                        variant="outlined"
                        disabled={Boolean(transitionBlockReason)}
                        onClick={() => setTransitionTarget({ ...registryTarget, action: transitionAction })}
                      >
                        {transitionActionLabel(transitionAction)}
                      </Button>
                      {transitionBlockReason && <Typography variant="caption">{transitionBlockReason}</Typography>}
                      {removalAvailable && (
                        <Button
                          color="error"
                          variant="outlined"
                          disabled={removalBlocked}
                          onClick={() => {
                            setRemovalNotice(null)
                            setRemovalConfirmation('')
                            setRemovalTarget(registryTarget)
                          }}
                        >
                          {t('addonRegistration.lifecycle_remove')}
                        </Button>
                      )}
                    </Stack>

                    <Box sx={{ p: 1.5, mb: 1.5, bgcolor: '#090e12', border: '1px solid #2a3740' }}>
                      <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1} mb={1.25}>
                        <Box>
                          <Typography sx={{ fontWeight: 760, fontSize: '0.82rem' }}>{t('addonZip.archiveOf', { name: selectedAddon.name })}</Typography>
                          <Typography sx={{ ...monoSx, color: '#718492', fontSize: '0.62rem', mt: 0.35 }}>
                            {t('addonZip.limits', {
                              max: admissionBytes(packageLimits.archive_bytes),
                              entries: admissionNumber.format(packageLimits.entries),
                              sbom: admissionBytes(packageLimits.sbom_bytes ?? PREVIEW_PACKAGE_LIMITS.sbom_bytes ?? 0),
                              ratio: admissionNumber.format(packageLimits.compression_ratio),
                            })}
                          </Typography>
                        </Box>
                        <Chip
                          size="small"
                          label={t('addonZip.state_' + selectedAddon.packageStatus)}
                          sx={{ ...monoSx, color: PACKAGE_TONES[selectedAddon.packageStatus].color, bgcolor: '#11191e' }}
                        />
                      </Stack>

                      <Button
                        component="label"
                        fullWidth
                        disabled={packageUploadBlocked}
                        variant="outlined"

                        color="secondary"
                        startIcon={<PackageIcon />}
                        sx={{ ...monoSx, borderRadius: '3px', mb: 1 }}
                      >
                        {t(selectedPackageFile ? 'addonZip.replace' : 'addonZip.choose')}
                        <input
                          hidden
                          type="file"
                          accept=".zip,application/zip"
                          disabled={packageUploadBlocked}
                          onChange={(event) => {
                            void selectPackage(event.currentTarget.files?.[0])
                            event.currentTarget.value = ''
                          }}
                        />
                      </Button>

                      {selectedPackageFile && (
                        <Typography sx={{ ...monoSx, color: '#b5c4ce', fontSize: '0.66rem', mb: 1.25, overflowWrap: 'anywhere' }}>
                          <bdi>{selectedPackageFile.name}</bdi> · {admissionBytes(selectedPackageFile.size)}
                        </Typography>
                      )}
                      {selectedPackage?.verification === 'checking' && (
                        <Typography role="status" variant="body2" sx={{ mb: 1 }}>{t('addonZip.hashing')}</Typography>
                      )}
                      {selectedPackage?.verification === 'match' && (
                        <Typography variant="body2" sx={{ mb: 1 }}>{t('addonZip.hashMatches')}</Typography>
                      )}
                      {selectedPackage?.verification === 'server' && (
                        <Typography variant="body2" sx={{ mb: 1 }}>{t('addonZip.serverChecks')}</Typography>
                      )}
                      {selectedPackage?.verification === 'mismatch' && (
                        <Alert severity="error" sx={{ mb: 1, overflowWrap: 'anywhere' }}>
                          {t('addonZip.hashMismatch')}
                          <Typography component="div" variant="caption">{t('addonZip.observedHash')} <bdi dir="ltr">{selectedPackage.fingerprint}</bdi></Typography>
                          <Typography component="div" variant="caption">{t('addonZip.expectedHash')} <bdi dir="ltr">{selectedPackage.packageSha256}</bdi></Typography>
                        </Alert>
                      )}
                      {selectedPackage?.verification === 'unreadable' && (
                        <Alert severity="error" sx={{ mb: 1 }}>{t('addonZip.hashUnreadable')}</Alert>
                      )}

                      <Button
                        fullWidth
                        disabled={packageUploadBlocked || !readyPackage}
                        variant="contained"
                        startIcon={<SecurityIcon />}
                        onClick={() => {
                          if (readyPackage) {
                            setPackageNotice((notice) => notice?.addonId === selectedAddon.id ? null : notice)
                            packageMutation.mutate(readyPackage)
                          }
                        }}
                        sx={{ ...monoSx, borderRadius: '3px', color: '#090e12', bgcolor: '#b87218', '&:hover': { bgcolor: '#d28b25' } }}
                      >
                        {t(packageMutation.isPending && pendingAddonId === selectedAddon.id ? 'addonZip.admitting' : 'addonZip.admit')}
                      </Button>
                    </Box>

                    {selectedAddon.status === 'active' && (
                      <Alert severity="warning" sx={{ mb: 1.5, borderRadius: '3px' }}>
                        {t('addonZip.disableFirst')}
                      </Alert>
                    )}
                    {packageNotice?.addonId === selectedAddon.id && (
                      <Alert severity={packageNotice.severity} sx={{ mb: 1.5, borderRadius: '3px' }}>
                        {formatZipFeedback(packageNotice)}
                      </Alert>
                    )}

                    <Tooltip title="Indisponible tant que la vérification de confiance et le rollout canary ne sont pas reliés">
                      <span>
                        <Button
                          fullWidth
                          disabled
                          variant="outlined"
                          startIcon={<LockIcon />}
                          sx={{ ...monoSx, borderRadius: '3px' }}
                        >
                          Planifier un canary
                        </Button>
                      </span>
                    </Tooltip>
                  </Paper>
                </Stack>
              </Grid>
            </Grid>
          )}
        </Box>
      </Paper>

      {restoreOpen && (
        <Dialog open maxWidth="sm" fullWidth aria-labelledby="addon-restore-title"
          slotProps={{ paper: { sx: { bgcolor: 'background.default', backgroundImage: 'none', border: 1, borderColor: 'divider' } } }}
          onClose={closeRestore}>
          <DialogTitle id="addon-restore-title">{t('addonRegistration.restoreTitle')}</DialogTitle>
          <DialogContent>
            <Stack gap={2}>
              <Button component="label" variant="outlined" color="secondary" disabled={restoreMutation.isPending}>
                {t('addonRegistration.restoreChooseFile')}
                <input hidden type="file" accept=".json,application/json" disabled={restoreMutation.isPending}
                  aria-label={t('addonRegistration.restoreFile')}
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0]
                    event.currentTarget.value = ''
                    if (file) void pickRestoreFile(file)
                  }} />
              </Button>
              {restoreReading && <LinearProgress aria-label={t('addonRegistration.restoreBackupVerifying')} />}
              {restoreSelection && (
                <Stack gap={1}>
                  <Typography sx={{ overflowWrap: 'anywhere' }}><bdi dir="auto">{restoreSelection.fileName}</bdi></Typography>
                  <Box>
                    <Typography sx={{ overflowWrap: 'anywhere' }}>
                      <bdi dir="ltr">{restoreSelection.backup.id}</bdi>{' · '}
                      {t('addonRegistration.version')}{' '}<bdi dir="ltr">{restoreSelection.backup.version}</bdi>
                    </Typography>
                    <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
                      {t('addonRegistration.restoreBackupHash')}{' '}<bdi dir="ltr">{restoreSelection.backup.package_sha256}</bdi>
                    </Typography>
                  </Box>
                  {restoreSelection.current && (
                    <Box>
                      <Typography>
                        {t('addonRegistration.restoreCurrentVersion')}{' '}<bdi dir="ltr">{restoreSelection.current.version}</bdi>
                      </Typography>
                      {restoreSelection.current.package_sha256 && (
                        <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
                          {t('addonRegistration.restoreCurrentHash')}{' '}<bdi dir="ltr">{restoreSelection.current.package_sha256}</bdi>
                        </Typography>
                      )}
                    </Box>
                  )}
                </Stack>
              )}
              {restoreTargetChanged && <Alert severity="warning">{t('addonRegistration.restoreRegistryChanged')}</Alert>}
              {restoreCurrent?.status === 'active' && <Alert severity="warning">{t('addonRegistration.restoreActiveWarning')}</Alert>}
              {restoreError && <Alert severity="error">
                {typeof restoreError === 'string' ? t('addonRegistration.' + restoreError) : formatZipFeedback(restoreError)}
              </Alert>}
              {restoreSelection && <Alert severity="success" role="status">{t('addonRegistration.restoreBackupHashVerified')}</Alert>}
              {restoreSelection && <Typography variant="body2">{t('addonRegistration.restoreHelp')}</Typography>}
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button color="inherit" disabled={restoreMutation.isPending} onClick={closeRestore}>{t('addonRegistration.cancel')}</Button>
            <Button variant="contained"
              disabled={!restoreAvailable || !restoreSelection || operationPending || restoreReading || restoreTargetChanged || restoreCurrent?.status === 'active'}
              onClick={() => { if (restoreSelection) restoreMutation.mutate(restoreSelection) }}>
              {t('addonRegistration.restoreConfirm')}
            </Button>
          </DialogActions>
        </Dialog>
      )}
      {registrationOpen && (
        <AddonManifestDialog
          archiveLimitBytes={packageLimits.archive_bytes}
          canRegister={registrationAvailable && !operationPending}
          submitting={registerMutation.isPending}
          error={registrationError}
          onClose={() => setRegistrationOpen(false)}
          onRegister={(upload) => registerMutation.mutate(upload)}
        />
      )}
      {verificationTarget && (
        <Dialog open onClose={() => setVerificationTarget(null)} maxWidth="sm" fullWidth aria-labelledby="addon-verify-active">
          <DialogTitle id="addon-verify-active">Vérifier le profil actif</DialogTitle>
          <DialogContent>
            <Alert severity="warning">
              Le serveur peut désactiver {verificationTarget.addonId} si la signature ou l’intégrité du paquet échoue.
            </Alert>
            {!matchesTarget(verificationTarget) && (
              <Alert severity="warning" sx={{ mt: 2 }}>Le profil ou le SHA-256 a changé. Relancez la vérification depuis la fiche.</Alert>
            )}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setVerificationTarget(null)}>Annuler</Button>
            <Button
              variant="contained"
              onClick={() => startVerification(verificationTarget)}
              disabled={verificationBlocked || !matchesTarget(verificationTarget)}
            >
              Confirmer la vérification
            </Button>
          </DialogActions>
        </Dialog>
      )}
      {transitionTarget && (
        <Dialog open onClose={() => setTransitionTarget(null)} maxWidth="sm" fullWidth aria-labelledby="addon-transition-title"
          aria-describedby="addon-transition-description">
          <DialogTitle id="addon-transition-title">
            {transitionActionLabel(transitionTarget.action)}
          </DialogTitle>
          <DialogContent>
            <RegistryTargetSummary target={transitionTarget} versionLabel={t('addonRegistration.version')} />
            <Typography id="addon-transition-description">{t('addonRegistration.lifecycle_transitionDescription')}</Typography>
            {transitionTargetChanged && (
              <Alert severity="warning" sx={{ mt: 2 }}>{t('addonRegistration.lifecycle_targetChanged')}</Alert>
            )}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setTransitionTarget(null)}>{t('addonRegistration.cancel')}</Button>
            <Button
              variant="contained"
              disabled={Boolean(transitionBlockReason) || transitionTargetChanged}
              onClick={() => {
                if (transitionBlockReason || transitionTargetChanged) return
                setTransitionNotice((notice) => notice?.addonId === transitionTarget.addonId ? null : notice)
                setTransitionTarget(null)
                transitionMutation.mutate(transitionTarget)
              }}
            >
              {t('addonRegistration.lifecycle_confirmTransition')}
            </Button>
          </DialogActions>
        </Dialog>
      )}
      {removalTarget && (
        <Dialog open onClose={() => setRemovalTarget(null)} maxWidth="sm" fullWidth aria-labelledby="addon-remove-title"
          aria-describedby="addon-remove-description">
          <DialogTitle id="addon-remove-title">{t('addonRegistration.lifecycle_removeTitle')}</DialogTitle>
          <DialogContent>
            <RegistryTargetSummary target={removalTarget} versionLabel={t('addonRegistration.version')} />
            <Alert id="addon-remove-description" severity="warning" sx={{ mb: 2 }}>
              {t('addonRegistration.lifecycle_removeDescription')}
            </Alert>
            <Typography sx={{ mb: 1 }}>
              {t('addonRegistration.lifecycle_typeId')} <bdi dir="ltr">{removalTarget.addonId}</bdi>
            </Typography>
            <TextField
              fullWidth label={t('addonRegistration.lifecycle_manifestId')} value={removalConfirmation}
              onChange={(event) => setRemovalConfirmation(event.target.value)}
              disabled={removalTargetChanged} autoComplete="off"
              slotProps={{ htmlInput: { dir: 'ltr' } }}
            />
            {removalTargetChanged && (
              <Alert severity="warning" sx={{ mt: 2 }}>{t('addonRegistration.lifecycle_targetChanged')}</Alert>
            )}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setRemovalTarget(null)}>{t('addonRegistration.cancel')}</Button>
            <Button
              variant="contained"
              color="error"
              disabled={removalBlocked || removalTargetChanged || removalConfirmation !== removalTarget.addonId}
              onClick={() => {
                if (removalBlocked || removalTargetChanged || removalConfirmation !== removalTarget.addonId) return
                setRemovalTarget(null)
                removeMutation.mutate(removalTarget)
              }}
            >
              {t('addonRegistration.lifecycle_confirmRemoval')}
            </Button>
          </DialogActions>
        </Dialog>
      )}
      <Dialog
        open={purgeTarget !== null}
        onClose={() => !packagePurgeMutation.isPending && setPurgeTarget(null)}
        fullWidth
        maxWidth="sm"
        PaperProps={{ sx: { ...panelSx, backgroundImage: 'none' } }}
      >
        <DialogTitle sx={{ fontWeight: 800 }}>Purger la quarantaine</DialogTitle>
        <DialogContent>
          <Alert severity="warning" sx={{ mb: 2, borderRadius: '3px' }}>
            Cette action supprime l’archive, son inventaire extrait et le rapport d’admission. Le manifeste reste enregistré en état non activable.
          </Alert>
          <Typography sx={{ color: '#9babb7', fontSize: '0.8rem', mb: 1 }}>
            Saisissez exactement <strong>{purgeTarget?.addonId}</strong> pour confirmer.
          </Typography>
          <TextField
            autoFocus
            fullWidth
            value={purgeConfirmation}
            onChange={(event) => setPurgeConfirmation(event.target.value)}
            label="Identifiant de confirmation"
            placeholder={purgeTarget?.addonId}
            disabled={packagePurgeMutation.isPending || packageTargetChanged}
            error={purgeConfirmation.length > 0 && purgeConfirmation !== purgeTarget?.addonId}
            helperText={`Hash signé : ${purgeTarget?.packageSha256 ?? ''}`}
            inputProps={{ autoComplete: 'off', spellCheck: false }}
            sx={{ '& .MuiFormHelperText-root': { ...monoSx, overflowWrap: 'anywhere' } }}
          />
          {packageTargetChanged && (
            <Alert severity="warning" sx={{ mt: 2 }}>Le profil ou le hash signé a changé. Fermez la confirmation et relancez l’audit.</Alert>
          )}
          {purgeTarget && addonQuery.isError && (
            <Alert severity="warning" sx={{ mt: 2 }}>Le registre est indisponible. Fermez la confirmation et actualisez le registre.</Alert>
          )}
          {purgeNotice?.severity === 'error' && purgeNotice.addonId === purgeTarget?.addonId && (
            <Alert severity="error" sx={{ mt: 2 }}>{purgeNotice.message}</Alert>
          )}
          {isPreview && (
            <Alert severity="info" sx={{ mt: 2, borderRadius: '3px' }}>
              Mode aperçu : la validation finale reste désactivée et aucune suppression n’est envoyée.
            </Alert>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button disabled={packagePurgeMutation.isPending} onClick={() => setPurgeTarget(null)}>Annuler</Button>
          <Button
            color="error"
            variant="contained"
            startIcon={<PurgeIcon />}
            disabled={
              isPreview ||
              packagePurgeBlocked ||
              !purgeTarget ||
              packageTargetChanged ||
              purgeConfirmation !== purgeTarget.addonId
            }
            onClick={() => {
              if (purgeTarget && !packageTargetChanged) {
                setPurgeNotice(null)
                packagePurgeMutation.mutate(purgeTarget)
              }
            }}
          >
            {packagePurgeMutation.isPending ? 'Purge en cours…' : 'Confirmer la purge'}
          </Button>
        </DialogActions>
      </Dialog>

      <Stack
        component="footer"
        direction={{ xs: 'column', md: 'row' }}
        justifyContent="space-between"
        gap={1}
        sx={{ color: '#647985', px: 0.5 }}
      >
        <Typography sx={{ ...monoSx, fontSize: '0.64rem' }}>
          {isPreview ? 'Source : catalogue de démonstration'
            : source === 'server' ? `Source : ${addonQuery.data?.contractVersion ?? '/api/admin/addons/'}` : registryLabel}
        </Typography>
        <Typography sx={{ ...monoSx, fontSize: '0.64rem' }}>{selectedAddon.lastVerified}</Typography>
      </Stack>
    </Box>
  )
}

export default ServerAddonsHub
