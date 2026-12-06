import { localizeLegacy } from '../../i18n/legacy'
import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import axios from 'axios'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Grid,
  LinearProgress,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material'
import {
  Cancel as RevokeIcon,
  CheckCircle as ApprovedIcon,
  Code as SandboxIcon,
  FactCheck as ApprovalIcon,
  LockClock as LockedIcon,
  PlayDisabled as NotExecutedIcon,
  Refresh as RefreshIcon,
  Security as SecurityIcon,
  Shield as CandidateIcon,
  WarningAmber as WarningIcon,
  Tune as ProfileIcon,
} from '@mui/icons-material'
import apiService from '../../services/api'

type CandidateStatus = 'staged' | 'missing' | 'rejected' | 'blocked'
type ApprovalStatus = 'approved' | 'not_requested' | 'expired' | 'revoked' | 'binding_mismatch'
type ProfileStatus = 'validated' | 'missing' | 'approval_inactive' | 'binding_mismatch'
type ContractName = 'candidate' | 'approval' | 'profile' | 'canary'

interface ContractFailure {
  contract: ContractName
  code: string
  message: string
}

interface AddonRecord {
  id: string
  name: string
  version?: string
  status?: string
  package_sha256?: string
  capabilities?: string[]
  permissions?: string[]
  cpu_budget_ms?: number
  memory_budget_mb?: number
}

interface AddonsResponse {
  addons?: AddonRecord[]
}

interface CandidateResponse {
  id: string
  candidate_status: CandidateStatus
  candidate_reason: string
  healthy: boolean
  artifact_verified: boolean
  package_sha256?: string
  candidate_report_sha256?: string
  artifact_name?: string
  staged_at?: number
  approval_status?: string
  execution_status: 'not_executed'
  canary_status: 'not_started'
}

interface ApprovalResponse {
  id: string
  candidate_status: string
  candidate_reason?: string
  package_sha256?: string
  candidate_report_sha256?: string
  candidate_artifact_name?: string
  approval_status: ApprovalStatus
  approval_decision: 'approved' | 'revoked' | 'none'
  approval_reason?: string
  approved_by_user_id?: number
  approved_at?: number
  expires_at?: number
  remaining_seconds?: number
  revision?: number
  revoked_by_user_id?: number
  revoked_at?: number
  revocation_reason?: string
  healthy: boolean
  execution_status: 'not_executed'
  canary_status: 'not_started'
  runtime_execution: false
}

interface SandboxProfileResponse {
  id: string
  package_sha256?: string
  candidate_report_sha256?: string
  approval_report_sha256?: string
  approval_expires_at?: number
  approval_status?: string
  profile_status: ProfileStatus
  profile_reason: string
  profile_revision?: number
  configured_by_user_id?: number
  configured_at?: number
  configuration_reason?: string
  cpu_budget_ms?: number
  memory_budget_mb?: number
  max_host_calls_per_tick?: number
  wall_clock_timeout_ms?: number
  network_policy: 'deny_all'
  filesystem_policy: 'none'
  clock_policy?: 'monotonic_only'
  entropy_policy?: 'deterministic_seeded'
  host_api_policy?: 'deny_unmapped'
  requested_permissions?: string[]
  declared_capabilities?: string[]
  healthy: boolean
  runtime_enforced: false
  execution_status: 'not_executed'
  canary_status: 'not_started'
  next_gate: string
}

type CanaryReadinessStatus = 'blocked_evidence' | 'blocked_runtime' | 'launcher_not_implemented'

interface CanaryReadinessResponse {
  contract_version: string
  id: string
  readiness_status: CanaryReadinessStatus
  blocker: string
  chain_healthy: boolean
  package_sha256?: string
  candidate_report_sha256?: string
  approval_report_sha256?: string
  profile_report_sha256?: string
  effective_limits: {
    cpu_budget_ms: number
    memory_budget_mb: number
    max_host_calls_per_tick: number
    wall_clock_timeout_ms: number
  }
  runtime: {
    provider: 'wasmtime_cli'
    status: string
    configured: boolean
    verified: boolean
    binary_size_bytes: number
    binary_sha256: string
    path_exposed: false
    version_probe_executed: false
  }
  launch_contract: {
    contract_version: string
    readiness_sha256: string
    envelope_complete: boolean
    operator_request_eligible: false
    single_use_required: true
    rehash_before_spawn: true
    max_lease_seconds: number
    isolation_backend_status: string
    requirements: {
      process_containment: string
      active_process_limit: number
      kill_on_parent_exit: boolean
      restricted_primary_token: true
      deny_network: boolean
      deny_filesystem: boolean
      deny_unmapped_host_api: boolean
      clear_inherited_environment: boolean
      bound_stdout_stderr_bytes: number
      enforce_memory_limit: boolean
      enforce_wall_clock_timeout: boolean
    }
  }
  isolation_backend: {
    contract_version: string
    platform: string
    probe_status: string
    probe_executed: boolean
    job_object_created: boolean
    job_object_limits_set: boolean
    job_object_limits_queried: boolean
    handle_closed: boolean
    source_process_token_opened: boolean
    restricting_sid_created: boolean
    restricted_token_created: boolean
    restricted_token_verified: boolean
    source_token_handle_closed: boolean
    restricted_token_handle_closed: boolean
    win32_error_code: number
    process_assigned: false
    runtime_process_spawned: false
    requested_active_process_limit: number
    observed_active_process_limit: number
    requested_process_memory_limit_bytes: number
    observed_process_memory_limit_bytes: number
    job_object_backend_ready: boolean
    active_process_limit_ready: boolean
    kill_on_job_close_ready: boolean
    process_memory_limit_ready: boolean
    restricted_primary_token_ready: boolean
    deny_network_ready: false
    deny_filesystem_ready: false
    deny_unmapped_host_api_ready: false
    clear_inherited_environment_ready: false
    bounded_stdout_stderr_ready: false
    wall_clock_timeout_ready: false
    supported_capability_count: number
    required_capability_count: number
    overall_isolation_ready: false
    launch_authorized: false
  }
  execution_guard: {
    contract_version: string
    state_machine_status: string
    launcher_integration_status: string
    configuration_valid: boolean
    environment_inheritance_policy: string
    inherited_environment_allowed: boolean
    explicit_environment_variable_count: number
    empty_unicode_environment_block_code_units: number
    double_null_terminated: boolean
    combined_output_limit_bytes: number
    wall_clock_timeout_ms: number
    combined_stdout_stderr_quota: boolean
    mutex_protected: boolean
    clock_regression_invalidates: boolean
    timestamp_overflow_invalidates: boolean
    terminal_limit_states: boolean
    active_guards: number
    runtime_enforced: boolean
    runtime_process_spawned: boolean
  }
  suspended_process_harness: {
    contract_version: string
    state_machine_status: string
    api_probe_status: string
    test_only: boolean
    process_creation_enabled: boolean
    production_runtime_process_spawned: boolean
    active_probe_processes: number
    restricted_primary_token_tested: boolean
    parent_injection_token_profile: string
    parent_injection_token_verification: string
    create_suspended_tested: boolean
    primary_thread_policy: string
    unrestricted_handle_inheritance_allowed: boolean
    allowlisted_standard_handle_count: number
    empty_unicode_environment_tested: boolean
    job_assignment_tested: boolean
    job_accounting_tested: boolean
    explicit_termination_and_wait_tested: boolean
    anonymous_stdio_pipes_tested: boolean
    parent_pipe_ends_non_inheritable_tested: boolean
    pipe_probe_data_origin: string
    pipe_probe_output_limit_bytes: number
    observed_stdout_bytes: number
    observed_stderr_bytes: number
    observed_combined_output_bytes: number
    deadline_job_termination_tested: boolean
    stdout_eof_after_job_termination_tested: boolean
    stderr_eof_after_job_termination_tested: boolean
    child_generated_output_tested: boolean
    child_output_fixture: string
    child_output_token_profile: string
    child_output_token_verification: string
    child_output_restricting_sid_profile: string
    child_stdout_output_observed: boolean
    child_stderr_output_observed: boolean
    child_combined_output_exceeded_limit: boolean
    child_output_limit_bytes: number
    output_limit_job_termination_tested: boolean
    resumed_fixture_probe_tested: boolean
    transaction_contract_version: string
    pre_spawn_transaction_hook_tested: boolean
    transaction_begin_before_process_create_tested: boolean
    transaction_revalidation_before_resume_tested: boolean
    stale_transaction_blocks_resume_tested: boolean
    failed_transaction_process_cleanup_tested: boolean
    resume_permit_required_by_fixture: boolean
    production_launcher_integrated: boolean
    production_pipe_draining_enabled: boolean
    addon_loaded: boolean
  }
  pre_spawn_transaction: {
    contract_version: string
    state_machine_status: string
    api_status: string
    test_only: boolean
    preparation_enabled: boolean
    resume_permit_emission_enabled: boolean
    process_spawn_enabled: boolean
    active_transactions: number
    sealed_plans: number
    requires_complete_envelope: boolean
    requires_runtime_verified: boolean
    requires_consumed_lease: boolean
    requires_current_rehash: boolean
    requires_all_isolation_capabilities: boolean
    requires_guard_before_resume: boolean
    actor_bound: boolean
    exact_ordering_tested: boolean
    stale_evidence_invalidates: boolean
    capability_regression_invalidates: boolean
    single_resume_permit: boolean
    observed_capability_count: number
    required_capability_count: number
    capability_gap: number
    envelope_ready: boolean
    runtime_ready: boolean
    lease_ready: boolean
    isolation_ready: boolean
    guard_ready: boolean
    current_status: string
    current_blocker: string
    runtime_process_spawned: boolean
    addon_loaded: boolean
  }
  lease_consumer: {
    contract_version: string
    state_machine_status: string
    api_issuance_status: string
    issuance_enabled: boolean
    consumption_enabled: boolean
    active_leases: number
    bounded_capacity: number
    max_lease_seconds: number
    actor_bound: boolean
    token_storage: string
    single_use: boolean
    stale_evidence_invalidates: boolean
    clock_regression_invalidates: boolean
    concurrent_consumer_policy: string
    runtime_process_spawned: boolean
  }
  launcher_status: 'not_implemented'
  launch_authorized: false
  runtime_process_spawned: false
  addon_loaded: false
  execution_status: 'not_executed'
  canary_status: 'not_started'
  next_gate: string
}

interface AdmissionRecord extends AddonRecord {
  category: string
  candidate: CandidateResponse
  approval: ApprovalResponse
  profile: SandboxProfileResponse
  canary: CanaryReadinessResponse
  contract_failures?: ContractFailure[]
}

const blockedCanary = (
  id: string,
  readinessStatus: CanaryReadinessStatus,
  blocker: string,
  nextGate: string,
): CanaryReadinessResponse => ({
  contract_version: 'uo-addon-canary-readiness-v1',
  id,
  readiness_status: readinessStatus,
  blocker,
  chain_healthy: false,
  effective_limits: {
    cpu_budget_ms: 0,
    memory_budget_mb: 0,
    max_host_calls_per_tick: 0,
    wall_clock_timeout_ms: 0,
  },
  runtime: {
    provider: 'wasmtime_cli',
    status: 'not_configured',
    configured: false,
    verified: false,
    binary_size_bytes: 0,
    binary_sha256: '',
    path_exposed: false,
    version_probe_executed: false,
  },
  launch_contract: {
    contract_version: 'uo-addon-canary-launch-contract-v1',
    readiness_sha256: '',
    envelope_complete: false,
    operator_request_eligible: false,
    single_use_required: true,
    rehash_before_spawn: true,
    max_lease_seconds: 60,
    isolation_backend_status: 'unavailable',
    requirements: {
      process_containment: 'windows_job_object_or_equivalent',
      active_process_limit: 1,
      kill_on_parent_exit: true,
      restricted_primary_token: true,
      deny_network: true,
      deny_filesystem: true,
      deny_unmapped_host_api: true,
      clear_inherited_environment: true,
      bound_stdout_stderr_bytes: 65_536,
      enforce_memory_limit: true,
      enforce_wall_clock_timeout: true,
    },
  },
  isolation_backend: {
    contract_version: 'uo-addon-canary-isolation-probe-v2',
    platform: 'windows',
    probe_status: 'not_executed',
    probe_executed: false,
    job_object_created: false,
    job_object_limits_set: false,
    job_object_limits_queried: false,
    handle_closed: false,
    source_process_token_opened: false,
    restricting_sid_created: false,
    restricted_token_created: false,
    restricted_token_verified: false,
    source_token_handle_closed: false,
    restricted_token_handle_closed: false,
    win32_error_code: 0,
    process_assigned: false,
    runtime_process_spawned: false,
    requested_active_process_limit: 1,
    observed_active_process_limit: 0,
    requested_process_memory_limit_bytes: 0,
    observed_process_memory_limit_bytes: 0,
    job_object_backend_ready: false,
    active_process_limit_ready: false,
    kill_on_job_close_ready: false,
    process_memory_limit_ready: false,
    restricted_primary_token_ready: false,
    deny_network_ready: false,
    deny_filesystem_ready: false,
    deny_unmapped_host_api_ready: false,
    clear_inherited_environment_ready: false,
    bounded_stdout_stderr_ready: false,
    wall_clock_timeout_ready: false,
    supported_capability_count: 0,
    required_capability_count: 11,
    overall_isolation_ready: false,
    launch_authorized: false,
  },
  execution_guard: {
    contract_version: 'uo-addon-canary-execution-guard-v1',
    state_machine_status: 'unavailable',
    launcher_integration_status: 'not_connected',
    configuration_valid: false,
    environment_inheritance_policy: 'unavailable',
    inherited_environment_allowed: false,
    explicit_environment_variable_count: 0,
    empty_unicode_environment_block_code_units: 0,
    double_null_terminated: false,
    combined_output_limit_bytes: 0,
    wall_clock_timeout_ms: 0,
    combined_stdout_stderr_quota: false,
    mutex_protected: false,
    clock_regression_invalidates: false,
    timestamp_overflow_invalidates: false,
    terminal_limit_states: false,
    active_guards: 0,
    runtime_enforced: false,
    runtime_process_spawned: false,
  },
  suspended_process_harness: {
    contract_version: 'uo-addon-canary-suspended-process-harness-v4',
    state_machine_status: 'unavailable',
    api_probe_status: 'not_exposed',
    test_only: true,
    process_creation_enabled: false,
    production_runtime_process_spawned: false,
    active_probe_processes: 0,
    restricted_primary_token_tested: false,
    parent_injection_token_profile: 'unavailable',
    parent_injection_token_verification: 'unavailable',
    create_suspended_tested: false,
    primary_thread_policy: 'unavailable',
    unrestricted_handle_inheritance_allowed: false,
    allowlisted_standard_handle_count: 0,
    empty_unicode_environment_tested: false,
    job_assignment_tested: false,
    job_accounting_tested: false,
    explicit_termination_and_wait_tested: false,
    anonymous_stdio_pipes_tested: false,
    parent_pipe_ends_non_inheritable_tested: false,
    pipe_probe_data_origin: 'unavailable',
    pipe_probe_output_limit_bytes: 0,
    observed_stdout_bytes: 0,
    observed_stderr_bytes: 0,
    observed_combined_output_bytes: 0,
    deadline_job_termination_tested: false,
    stdout_eof_after_job_termination_tested: false,
    stderr_eof_after_job_termination_tested: false,
    child_generated_output_tested: false,
    child_output_fixture: 'unavailable',
    child_output_token_profile: 'unavailable',
    child_output_token_verification: 'unavailable',
    child_output_restricting_sid_profile: 'unavailable',
    child_stdout_output_observed: false,
    child_stderr_output_observed: false,
    child_combined_output_exceeded_limit: false,
    child_output_limit_bytes: 0,
    output_limit_job_termination_tested: false,
    resumed_fixture_probe_tested: false,
    transaction_contract_version: 'uo-addon-canary-pre-spawn-transaction-v1',
    pre_spawn_transaction_hook_tested: false,
    transaction_begin_before_process_create_tested: false,
    transaction_revalidation_before_resume_tested: false,
    stale_transaction_blocks_resume_tested: false,
    failed_transaction_process_cleanup_tested: false,
    resume_permit_required_by_fixture: false,
    production_launcher_integrated: false,
    production_pipe_draining_enabled: false,
    addon_loaded: false,
  },
  pre_spawn_transaction: {
    contract_version: 'uo-addon-canary-pre-spawn-transaction-v1',
    state_machine_status: 'unavailable',
    api_status: 'not_exposed',
    test_only: true,
    preparation_enabled: false,
    resume_permit_emission_enabled: false,
    process_spawn_enabled: false,
    active_transactions: 0,
    sealed_plans: 0,
    requires_complete_envelope: true,
    requires_runtime_verified: true,
    requires_consumed_lease: true,
    requires_current_rehash: true,
    requires_all_isolation_capabilities: true,
    requires_guard_before_resume: true,
    actor_bound: true,
    exact_ordering_tested: false,
    stale_evidence_invalidates: false,
    capability_regression_invalidates: false,
    single_resume_permit: false,
    observed_capability_count: 0,
    required_capability_count: 11,
    capability_gap: 11,
    envelope_ready: false,
    runtime_ready: false,
    lease_ready: false,
    isolation_ready: false,
    guard_ready: false,
    current_status: 'unavailable',
    current_blocker: 'contract_unavailable',
    runtime_process_spawned: false,
    addon_loaded: false,
  },
  lease_consumer: {
    contract_version: 'uo-addon-canary-launch-lease-v1',
    state_machine_status: 'unavailable',
    api_issuance_status: 'not_exposed',
    issuance_enabled: false,
    consumption_enabled: false,
    active_leases: 0,
    bounded_capacity: 0,
    max_lease_seconds: 0,
    actor_bound: false,
    token_storage: 'unavailable',
    single_use: false,
    stale_evidence_invalidates: false,
    clock_regression_invalidates: false,
    concurrent_consumer_policy: 'unavailable',
    runtime_process_spawned: false,
  },
  launcher_status: 'not_implemented',
  launch_authorized: false,
  runtime_process_spawned: false,
  addon_loaded: false,
  execution_status: 'not_executed',
  canary_status: 'not_started',
  next_gate: nextGate,
})

const shortHash = (value?: string) => value ? `${value.slice(0, 10)}…${value.slice(-8)}` : '—'
const formatDate = (value?: number) => value ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'medium' }).format(value * 1000) : '—'
const formatDuration = (seconds?: number) => {
  if (!seconds || seconds <= 0) return 'inactive'
  const minutes = Math.floor(seconds / 60)
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`
}

const categoryFor = (addon: AddonRecord) => {
  const joined = (addon.capabilities ?? []).join(' ').toLowerCase()
  if (joined.includes('merchant') || joined.includes('economy') || joined.includes('auction')) return 'Économie'
  if (joined.includes('world') || joined.includes('weather')) return 'Monde'
  if (joined.includes('moderation') || joined.includes('security')) return 'Sécurité'
  return 'Gameplay'
}

const approvalChip = (status: ApprovalStatus) => {
  if (status === 'approved') return { label: 'Approuvé', color: 'success' as const }
  if (status === 'revoked') return { label: 'Révoqué', color: 'error' as const }
  if (status === 'expired') return { label: 'Expiré', color: 'warning' as const }
  if (status === 'binding_mismatch') return { label: 'Preuve divergente', color: 'error' as const }
  return { label: 'À approuver', color: 'default' as const }
}

const profileChip = (status: ProfileStatus) => {
  if (status === 'validated') return { label: 'Profil validé', color: 'success' as const }
  if (status === 'approval_inactive') return { label: 'Approbation inactive', color: 'warning' as const }
  if (status === 'binding_mismatch') return { label: 'Preuve divergente', color: 'error' as const }
  return { label: 'À configurer', color: 'default' as const }
}

const canaryChip = (readiness: CanaryReadinessResponse) => {
  if (readiness.readiness_status === 'launcher_not_implemented') return { label: 'Binaire vérifié · lancement bloqué', color: 'warning' as const }
  if (readiness.readiness_status === 'blocked_runtime') return { label: 'Runtime requis', color: 'warning' as const }
  return { label: 'Preuves bloquées', color: 'error' as const }
}

const contractLabels: Record<ContractName, string> = {
  candidate: 'Candidat',
  approval: 'Approbation',
  profile: 'Profil sandbox',
  canary: 'Préflight runtime',
}

const contractFailure = (contract: ContractName, error: unknown): ContractFailure => {
  if (axios.isAxiosError(error)) {
    if (error.code === 'ECONNABORTED') {
      return { contract, code: 'timeout', message: 'Délai de réponse dépassé' }
    }
    const status = error.response?.status
    if (status) return { contract, code: `http_${status}`, message: `API indisponible (HTTP ${status})` }
    return { contract, code: 'network_error', message: 'API serveur inaccessible' }
  }
  return { contract, code: 'unexpected_error', message: error instanceof Error ? error.message : 'Erreur inconnue' }
}

interface ContractResult<T> {
  data: T
  failure?: ContractFailure
}

const loadContract = async <T,>(contract: ContractName, request: () => Promise<{ data: T }>, fallback: T): Promise<ContractResult<T>> => {
  try {
    const response = await request()
    return { data: response.data }
  } catch (error) {
    return { data: fallback, failure: contractFailure(contract, error) }
  }
}

const blockedCandidate = (id: string): CandidateResponse => ({
  id,
  candidate_status: 'blocked',
  candidate_reason: 'candidate_contract_unavailable',
  healthy: false,
  artifact_verified: false,
  execution_status: 'not_executed',
  canary_status: 'not_started',
})

const blockedApproval = (id: string): ApprovalResponse => ({
  id,
  candidate_status: 'unavailable',
  approval_status: 'not_requested',
  approval_decision: 'none',
  healthy: false,
  execution_status: 'not_executed',
  canary_status: 'not_started',
  runtime_execution: false,
})

const blockedProfile = (id: string): SandboxProfileResponse => ({
  id,
  profile_status: 'missing',
  profile_reason: 'profile_contract_unavailable',
  network_policy: 'deny_all',
  filesystem_policy: 'none',
  healthy: false,
  runtime_enforced: false,
  execution_status: 'not_executed',
  canary_status: 'not_started',
  next_gate: 'repair_admission_evidence',
})

const loadServerRecords = async (): Promise<AdmissionRecord[]> => {
  const response = await apiService.get<AddonsResponse>('/admin/addons/', { timeout: 5000 })
  const addons = response.data.addons ?? []
  return Promise.all(addons.map(async (addon) => {
      const encodedId = encodeURIComponent(addon.id)
      const [candidate, approval, profile, canary] = await Promise.all([
        loadContract('candidate', () => apiService.get<CandidateResponse>(`/admin/addons/candidate/${encodedId}`), blockedCandidate(addon.id)),
        loadContract('approval', () => apiService.get<ApprovalResponse>(`/admin/addons/candidate_approval/${encodedId}`), blockedApproval(addon.id)),
        loadContract('profile', () => apiService.get<SandboxProfileResponse>(`/admin/addons/sandbox_profile/${encodedId}`), blockedProfile(addon.id)),
        loadContract('canary', () => apiService.get<CanaryReadinessResponse>(`/admin/addons/canary_readiness/${encodedId}`), blockedCanary(addon.id, 'blocked_evidence', 'canary_contract_unavailable', 'repair_admission_evidence')),
      ])
      const contract_failures = [candidate.failure, approval.failure, profile.failure, canary.failure]
        .filter((failure): failure is ContractFailure => Boolean(failure))
      return {
        ...addon,
        category: categoryFor(addon),
        candidate: candidate.data,
        approval: approval.data,
        profile: profile.data,
        canary: canary.data,
        contract_failures,
      }
    }))
}

export const WasmSandboxManager = () => {
  const queryClient = useQueryClient()
  const [selectedId, setSelectedId] = useState('')
  const [dialog, setDialog] = useState<'approve' | 'revoke' | null>(null)
  const [confirmation, setConfirmation] = useState('')
  const [reason, setReason] = useState('')
  const [expirySeconds, setExpirySeconds] = useState(3600)
  const [profileDialogOpen, setProfileDialogOpen] = useState(false)
  const [profileReason, setProfileReason] = useState('')
  const [profileCpu, setProfileCpu] = useState(0.25)
  const [profileMemory, setProfileMemory] = useState(8)
  const [profileHostCalls, setProfileHostCalls] = useState(64)
  const [profileTimeout, setProfileTimeout] = useState(5)
  const [notice, setNotice] = useState<string | null>(null)

  const admissionQuery = useQuery({ queryKey: ['addon-admission-control'], queryFn: loadServerRecords })
  const records = useMemo(() => admissionQuery.data ?? [], [admissionQuery.data])
  const registryUnavailable = admissionQuery.isError
  const degradedCount = records.filter((record) => (record.contract_failures?.length ?? 0) > 0).length

  const selected = useMemo(() => records.find((record) => record.id === selectedId) ?? records[0], [records, selectedId])
  const chip = approvalChip(selected?.approval.approval_status ?? 'not_requested')
  const selectedProfileChip = profileChip(selected?.profile.profile_status ?? 'missing')
  const selectedContractFailures = selected?.contract_failures ?? []
  const selectedHasContractFailures = selectedContractFailures.length > 0
  const selectedCanaryChip = selectedHasContractFailures
    ? { label: 'Données partielles', color: 'error' as const }
    : selected ? canaryChip(selected.canary) : { label: 'Indisponible', color: 'default' as const }
  const canaryGateColor = selected?.canary.readiness_status === 'launcher_not_implemented'
    ? 'warning.main'
    : selected?.canary.readiness_status === 'blocked_runtime' ? 'warning.main' : 'error.main'
  const canaryGateDetail = localizeLegacy(selected?.canary.readiness_status === 'blocked_runtime'
    ? 'Chaîne de preuves valide ; runtime Wasmtime absent ou non conforme au SHA-256 épinglé.'
    : selected?.canary.readiness_status === 'launcher_not_implemented'
      ? 'Binaire épinglé vérifié ; lancement toujours interdit tant que le lanceur contraint n’existe pas.'
      : 'Admission bloquée : réparer les preuves avant toute inspection du runtime.')
  const canApprove = Boolean(!selectedHasContractFailures && selected?.candidate.healthy && selected?.candidate.artifact_verified && selected?.approval.approval_status !== 'approved')
  const canRevoke = !selectedHasContractFailures && selected?.approval.approval_status === 'approved'
  const canConfigureProfile = Boolean(!selectedHasContractFailures && selected?.candidate.healthy && selected?.approval.approval_status === 'approved')

  const decisionMutation = useMutation({
    mutationFn: async (action: 'approve' | 'revoke') => {
      if (!selected) throw new Error('Aucun candidat sélectionné')
      const endpoint = action === 'approve' ? 'candidate_approve' : 'candidate_revoke'
      const payload = {
        confirm_id: confirmation,
        expected_package_sha256: selected.candidate.package_sha256,
        reason: reason.trim(),
        ...(action === 'approve' ? { expires_in_seconds: expirySeconds } : {}),
      }
      return apiService.post<ApprovalResponse>(`/admin/addons/${endpoint}/${encodeURIComponent(selected.id)}`, payload)
    },
    onSuccess: async (_, action) => {
      setDialog(null)
      setNotice(action === 'approve' ? 'Approbation enregistrée et liée aux preuves du candidat.' : 'Approbation révoquée immédiatement.')
      await queryClient.invalidateQueries({ queryKey: ['addon-admission-control'] })
    },
  })

  const profileMutation = useMutation({
    mutationFn: async () => {
      if (!selected) throw new Error('Aucun candidat sélectionné')
      return apiService.post<SandboxProfileResponse>(`/admin/addons/sandbox_profile_set/${encodeURIComponent(selected.id)}`, {
        confirm_id: confirmation,
        expected_package_sha256: selected.candidate.package_sha256,
        configuration_reason: profileReason.trim(),
        cpu_budget_ms: profileCpu,
        memory_budget_mb: profileMemory,
        max_host_calls_per_tick: profileHostCalls,
        wall_clock_timeout_ms: profileTimeout,
      })
    },
    onSuccess: async () => {
      setProfileDialogOpen(false)
      setNotice('Profil sandbox versionné et lié à l’approbation active. Aucun module n’a été exécuté.')
      await queryClient.invalidateQueries({ queryKey: ['addon-admission-control'] })
    },
  })

  const openDialog = (kind: 'approve' | 'revoke') => {
    if (!selected) return
    setConfirmation('')
    setReason('')
    setExpirySeconds(3600)
    setDialog(kind)
  }

  const openProfileDialog = () => {
    if (!selected || !canConfigureProfile) return
    setConfirmation('')
    setProfileReason(selected.profile.configuration_reason ?? '')
    setProfileCpu(selected.profile.cpu_budget_ms ?? Math.min(selected.cpu_budget_ms ?? 0.25, 0.25))
    setProfileMemory(selected.profile.memory_budget_mb ?? Math.min(selected.memory_budget_mb ?? 8, 8))
    setProfileHostCalls(selected.profile.max_host_calls_per_tick ?? 64)
    setProfileTimeout(selected.profile.wall_clock_timeout_ms ?? 5)
    setProfileDialogOpen(true)
  }

  const mutationError = decisionMutation.error instanceof Error ? decisionMutation.error.message : null
  const profileMutationError = profileMutation.error instanceof Error ? profileMutation.error.message : null
  const confirmationValid = confirmation === selected?.id
  const reasonValid = reason.trim().length >= 10 && reason.trim().length <= 500
  const profileReasonValid = profileReason.trim().length >= 10 && profileReason.trim().length <= 500
  const profileValuesValid = profileCpu > 0 && profileCpu <= (selected?.cpu_budget_ms ?? 0) && profileMemory >= 1 && profileMemory <= (selected?.memory_budget_mb ?? 0) && profileHostCalls >= 1 && profileHostCalls <= 4096 && profileTimeout >= 1 && profileTimeout <= 100 && profileCpu <= profileTimeout

  return (
    <Box sx={{ p: { xs: 2, md: 3 }, maxWidth: 1680, mx: 'auto' }}>
      <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" gap={2} mb={3}>
        <Box>
          <Stack direction="row" alignItems="center" gap={1.25} mb={0.75}>
            <SandboxIcon color="primary" fontSize="large" />
            <Typography variant="h4" fontWeight={800}>Contrôle d’admission sandbox</Typography>
          </Stack>
          <Typography color="text.secondary" maxWidth={880}>
            Approbation humaine des add-ons après quarantaine, signature et SBOM. Ce poste ne charge ni n’exécute aucun module.
          </Typography>
        </Box>
        <Stack direction="row" alignItems="center" gap={1}>
          <Chip
            icon={admissionQuery.isError ? <WarningIcon /> : <SecurityIcon />}
            label={admissionQuery.isError ? 'API serveur indisponible' : admissionQuery.isSuccess ? 'API serveur connectée' : 'Vérification API…'}
            color={admissionQuery.isError ? 'error' : admissionQuery.isSuccess ? 'success' : 'default'}
            variant="outlined"
          />
          <Button startIcon={<RefreshIcon />} variant="outlined" onClick={() => admissionQuery.refetch()} disabled={admissionQuery.isFetching}>Actualiser</Button>
        </Stack>
      </Stack>

      {admissionQuery.isFetching && <LinearProgress sx={{ mb: 2, borderRadius: 2 }} />}
      {admissionQuery.isError && <Alert severity="error" sx={{ mb: 2 }}>Impossible de charger le registre d’admission. Vérifiez l’API WebAdmin et l’authentification.</Alert>}
      {degradedCount > 0 && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          {degradedCount} add-on(s) ont des contrats API incomplets. Le registre serveur reste affiché, mais les mutations concernées sont bloquées jusqu’à récupération de toutes les preuves.
        </Alert>
      )}
      {notice && <Alert severity="success" onClose={() => setNotice(null)} sx={{ mb: 2 }}>{notice}</Alert>}

      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, xl: 7.5 }}>
          <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
            <Box sx={{ p: 2.25, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
              <Box>
                <Typography variant="h6" fontWeight={750}>File d’admission</Typography>
                <Typography variant="body2" color="text.secondary">
                  {registryUnavailable ? 'Registre indisponible · aucune donnée substituée' : `${records.length} add-on(s) · preuves revalidées à chaque décision`}
                </Typography>
              </Box>
              <Chip
                label={registryUnavailable ? 'État indisponible' : `${records.filter((record) => record.approval.approval_status === 'approved').length} approuvé`}
                color={registryUnavailable ? 'default' : 'success'}
                size="small"
              />
            </Box>
            <Divider />
            <TableContainer sx={{ maxHeight: 420 }}>
              <Table stickyHeader size="small" sx={{ minWidth: 900 }}>
                <TableHead>
                  <TableRow>
                    <TableCell>Add-on</TableCell>
                    <TableCell>Catégorie</TableCell>
                    <TableCell>Budget déclaré</TableCell>
                    <TableCell>Profil effectif</TableCell>
                    <TableCell>Candidat</TableCell>
                    <TableCell>Décision</TableCell>
                    <TableCell>Préflight</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {records.map((record) => {
                    const recordChip = approvalChip(record.approval.approval_status)
                    const recordCanaryChip = (record.contract_failures?.length ?? 0) > 0
                      ? { label: 'Données partielles', color: 'error' as const }
                      : canaryChip(record.canary)
                    const selectedRow = record.id === selected?.id
                    return (
                      <TableRow key={record.id} hover selected={selectedRow} onClick={() => setSelectedId(record.id)} sx={{ cursor: 'pointer' }}>
                        <TableCell>
                          <Typography variant="body2" fontWeight={700}>{record.name}</Typography>
                          <Typography variant="caption" color="text.secondary">{record.id} · v{record.version ?? '—'}</Typography>
                        </TableCell>
                        <TableCell><Chip label={record.category} size="small" variant="outlined" /></TableCell>
                        <TableCell>
                          <Typography variant="body2">{record.cpu_budget_ms ?? '—'} ms CPU</Typography>
                          <Typography variant="caption" color="text.secondary">{record.memory_budget_mb ?? '—'} MB mémoire</Typography>
                        </TableCell>
                        <TableCell><Chip size="small" {...profileChip(record.profile.profile_status)} variant="outlined" /></TableCell>
                        <TableCell>
                          <Chip size="small" color={record.candidate.healthy ? 'success' : 'error'} label={record.candidate.healthy ? 'Intègre' : 'Bloqué'} variant="outlined" />
                        </TableCell>
                        <TableCell><Chip size="small" {...recordChip} /></TableCell>
                        <TableCell><Chip size="small" {...recordCanaryChip} variant="outlined" /></TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>
        </Grid>

        <Grid size={{ xs: 12, xl: 4.5 }}>
          <Paper variant="outlined" sx={{ p: 2.5, height: '100%', minHeight: 320 }}>
            {selected ? (
              <Stack spacing={2}>
                <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={2}>
                  <Box minWidth={0}>
                    <Typography variant="overline" color="primary.main">Décision sélectionnée</Typography>
                    <Typography variant="h6" fontWeight={750} noWrap>{selected.name}</Typography>
                    <Typography variant="caption" color="text.secondary">Révision {selected.approval.revision ?? 0}</Typography>
                  </Box>
                  <Stack direction="column" alignItems="flex-end" gap={0.75}>
                    <Chip {...chip} />
                    <Chip {...selectedProfileChip} size="small" variant="outlined" />
                    <Chip {...selectedCanaryChip} size="small" variant="outlined" />
                  </Stack>
                </Stack>
                <Divider />
                {selectedHasContractFailures && (
                  <Alert severity="error">
                    <Typography variant="body2" fontWeight={750}>Preuves partielles — mutations verrouillées</Typography>
                    <Box component="ul" sx={{ mt: 0.75, mb: 0, pl: 2.25 }}>
                      {selectedContractFailures.map((failure) => (
                        <li key={failure.contract}>
                          <Typography variant="caption">{contractLabels[failure.contract]} : {failure.message}</Typography>
                        </li>
                      ))}
                    </Box>
                  </Alert>
                )}
                <Stack spacing={1.25}>
                  <EvidenceLine label="Paquet SHA-256" value={shortHash(selected.candidate.package_sha256)} />
                  <EvidenceLine label="Rapport candidat" value={shortHash(selected.approval.candidate_report_sha256 ?? selected.candidate.candidate_report_sha256)} />
                  <EvidenceLine label="Artefact" value={selected.approval.candidate_artifact_name ?? selected.candidate.artifact_name ?? '—'} compact />
                  <EvidenceLine label="Approbateur" value={selected.approval.approved_by_user_id ? `Admin #${selected.approval.approved_by_user_id}` : 'Non attribué'} />
                  <EvidenceLine label="Expiration" value={selected.approval.expires_at ? `${formatDate(selected.approval.expires_at)} · ${formatDuration(selected.approval.remaining_seconds)}` : 'Non définie'} />
                  <EvidenceLine label="Profil sandbox" value={selected.profile.profile_revision ? `Révision ${selected.profile.profile_revision} · ${selected.profile.cpu_budget_ms} ms / ${selected.profile.memory_budget_mb} MB` : 'Non configuré'} />
                </Stack>
                {selected.approval.approval_reason && <Alert severity="success" icon={<ApprovalIcon />}>{selected.approval.approval_reason}</Alert>}
                {selected.approval.revocation_reason && <Alert severity="error">{selected.approval.revocation_reason}</Alert>}
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25}>
                  <Button fullWidth variant="contained" startIcon={<ApprovedIcon />} disabled={!canApprove} onClick={() => openDialog('approve')}>Approuver</Button>
                  <Button fullWidth variant="outlined" color="error" startIcon={<RevokeIcon />} disabled={!canRevoke} onClick={() => openDialog('revoke')}>Révoquer</Button>
                </Stack>
                <Button fullWidth variant="outlined" startIcon={<ProfileIcon />} disabled={!canConfigureProfile} onClick={openProfileDialog}>
                  {selected.profile.profile_status === 'validated' ? 'Réviser le profil sandbox' : 'Configurer le profil sandbox'}
                </Button>
              </Stack>
            ) : <Typography color="text.secondary">{registryUnavailable ? 'Registre d’admission indisponible.' : 'Aucun add-on enregistré.'}</Typography>}
          </Paper>
        </Grid>
      </Grid>

      <Grid container spacing={2} mt={0.5}>
        <GateCard icon={<CandidateIcon />} step="01" title="Candidat intègre" state={selected?.candidate.healthy ? 'validé' : 'bloqué'} color={selected?.candidate.healthy ? 'success.main' : 'error.main'} detail="Archive adressée par contenu, hash relu, signature et SBOM exigés." />
        <GateCard icon={<ApprovalIcon />} step="02" title="Décision humaine" state={chip.label.toLowerCase()} color={selected?.approval.approval_status === 'approved' ? 'success.main' : 'warning.main'} detail="JWT admin réel, motif, expiration et révocation liés au rapport exact." />
        <GateCard icon={<ProfileIcon />} step="03" title="Profil sandbox" state={selectedProfileChip.label.toLowerCase()} color={selected?.profile.profile_status === 'validated' ? 'success.main' : 'warning.main'} detail="Budgets réduits, réseau et fichiers fermés, contrat lié à l’approbation exacte." />
        <GateCard icon={<LockedIcon />} step="04" title="Runtime & canary" state={selectedCanaryChip.label.toLowerCase()} color={canaryGateColor} detail={canaryGateDetail} />
      </Grid>

      <Card variant="outlined" sx={{ mt: 2.5, p: 2.5, background: 'linear-gradient(120deg, rgba(25,118,210,.06), rgba(46,125,50,.04))' }}>
        <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" gap={2}>
          <Box>
            <Typography fontWeight={750}>Limites déclarées — pas des métriques runtime</Typography>
            <Typography variant="body2" color="text.secondary" mt={0.5}>CPU {selected?.cpu_budget_ms ?? '—'} ms · mémoire {selected?.memory_budget_mb ?? '—'} MB · permissions {selected?.permissions?.join(', ') || 'aucune'}</Typography>
          </Box>
          <Stack direction="row" gap={1} flexWrap="wrap" useFlexGap>
            {(selected?.capabilities ?? []).map((capability) => <Chip key={capability} label={capability} size="small" variant="outlined" />)}
          </Stack>
        </Stack>
      </Card>

      <Card variant="outlined" sx={{ mt: 2, p: 2.5 }}>
        <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', md: 'center' }} gap={1.5} mb={2}>
          <Box>
            <Typography variant="overline" color="primary.main">Contrat de moindre privilège</Typography>
            <Typography variant="h6" fontWeight={750}>Profil effectif — validé, non appliqué</Typography>
          </Box>
          <Chip {...selectedProfileChip} icon={selected?.profile.healthy ? <ApprovedIcon /> : <NotExecutedIcon />} />
        </Stack>
        <Alert severity={selected?.profile.profile_status === 'validated' ? 'info' : 'warning'} sx={{ mb: 2 }}>
          {selected?.profile.profile_status === 'validated'
            ? 'Ce profil est lié au candidat et à l’approbation active. runtime_enforced=false : il ne prouve encore aucune exécution WASM.'
            : 'Le canary reste bloqué tant qu’un profil valide et lié à une approbation active n’est pas enregistré.'}
        </Alert>
        <Grid container spacing={1.5}>
          <ProfileMetric label="CPU / tick" value={selected?.profile.cpu_budget_ms != null ? `${selected.profile.cpu_budget_ms} ms` : '—'} limit={selected?.cpu_budget_ms != null ? `plafond signé ${selected.cpu_budget_ms} ms` : 'plafond indisponible'} />
          <ProfileMetric label="Mémoire" value={selected?.profile.memory_budget_mb != null ? `${selected.profile.memory_budget_mb} MB` : '—'} limit={selected?.memory_budget_mb != null ? `plafond signé ${selected.memory_budget_mb} MB` : 'plafond indisponible'} />
          <ProfileMetric label="Appels hôte / tick" value={selected?.profile.max_host_calls_per_tick?.toString() ?? '—'} limit="maximum serveur 4096" />
          <ProfileMetric label="Timeout mural" value={selected?.profile.wall_clock_timeout_ms != null ? `${selected.profile.wall_clock_timeout_ms} ms` : '—'} limit="maximum serveur 100 ms" />
        </Grid>
        <Divider sx={{ my: 2 }} />
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, md: 6 }}>
            <Stack spacing={1}>
              <EvidenceLine label="Réseau" value={selected?.profile.network_policy === 'deny_all' ? 'Tout refusé' : 'Non configuré'} />
              <EvidenceLine label="Système de fichiers" value={selected?.profile.filesystem_policy === 'none' ? 'Aucun accès' : 'Non configuré'} />
              <EvidenceLine label="API hôte" value={selected?.profile.host_api_policy === 'deny_unmapped' ? 'Refus par défaut' : 'Non configurée'} />
            </Stack>
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <Stack spacing={1}>
              <EvidenceLine label="Hash approbation" value={shortHash(selected?.profile.approval_report_sha256)} />
              <EvidenceLine label="Configuré par" value={selected?.profile.configured_by_user_id ? `Admin #${selected.profile.configured_by_user_id}` : '—'} />
              <EvidenceLine label="Révision" value={selected?.profile.profile_revision?.toString() ?? '—'} />
            </Stack>
          </Grid>
        </Grid>
      </Card>

      <Card variant="outlined" sx={{ mt: 2, p: 2.5, borderColor: selected?.canary.runtime.verified ? 'success.light' : 'warning.light' }}>
        <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', md: 'center' }} gap={1.5} mb={2}>
          <Box>
            <Typography variant="overline" color="primary.main">Préflight d’exécution</Typography>
            <Typography variant="h6" fontWeight={750}>Runtime WASM — préflight épinglé, jamais lancé</Typography>
          </Box>
          <Chip {...selectedCanaryChip} icon={selected?.canary.runtime.verified ? <ApprovedIcon /> : <NotExecutedIcon />} />
        </Stack>
        <Alert severity={selected?.canary.chain_healthy ? 'warning' : 'error'} sx={{ mb: 2 }}>
          {selected?.canary.chain_healthy
            ? 'Les preuves d’admission sont cohérentes. Le préflight vérifie seulement le fichier Wasmtime et son SHA-256 ; aucun probe de version, processus ou module WASM n’est exécuté.'
            : 'La chaîne d’admission est incomplète ou divergente. L’exécution reste fermée avant même le contrôle du runtime.'}
        </Alert>
        <Grid container spacing={1.5}>
          <ProfileMetric label="Fournisseur" value="Wasmtime CLI" limit="configuration explicite requise" />
          <ProfileMetric label="État du binaire" value={selected?.canary.runtime.verified ? 'SHA-256 vérifié' : 'Non vérifié'} limit={selected?.canary.runtime.status ?? 'indisponible'} />
          <ProfileMetric label="Taille contrôlée" value={selected?.canary.runtime.binary_size_bytes ? `${selected.canary.runtime.binary_size_bytes.toLocaleString('fr-FR')} octets` : '—'} limit="plafond 256 MiB" />
          <ProfileMetric label="Probe version" value="Non exécuté" limit="version_probe_executed=false" />
        </Grid>
        <Divider sx={{ my: 2 }} />
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, md: 6 }}>
            <Stack spacing={1}>
              <EvidenceLine label="SHA-256 runtime" value={shortHash(selected?.canary.runtime.binary_sha256)} />
              <EvidenceLine label="Chemin du binaire" value="Non exposé par l’API" />
              <EvidenceLine label="Contrat" value={selected?.canary.contract_version ?? '—'} compact />
            </Stack>
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <Stack spacing={1}>
              <EvidenceLine label="Autorisation de lancement" value="Refusée" />
              <EvidenceLine label="Processus runtime" value="Non démarré" />
              <EvidenceLine label="Add-on chargé" value="Non" />
            </Stack>
          </Grid>
        </Grid>
        <Alert severity="info" icon={<LockedIcon />} sx={{ mt: 2 }}>
          Blocage : <strong>{selected?.canary.blocker ?? 'indisponible'}</strong> · prochaine barrière : <strong>{selected?.canary.next_gate ?? 'indisponible'}</strong>.
        </Alert>
      </Card>

      <Card variant="outlined" sx={{ mt: 2, p: 2.5, borderColor: 'error.light', background: 'linear-gradient(135deg, rgba(211,47,47,.04), rgba(25,118,210,.035))' }}>
        <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', md: 'center' }} gap={1.5} mb={2}>
          <Box>
            <Typography variant="overline" color="error.main">Enveloppe anti-TOCTOU</Typography>
            <Typography variant="h6" fontWeight={750}>Contrat de lancement — empreinte liée, exécution interdite</Typography>
          </Box>
          <Chip label="Lancement interdit" color="error" icon={<LockedIcon />} />
        </Stack>
        <Alert severity="warning" icon={<WarningIcon />} sx={{ mb: 2 }}>
          <strong>[Scaffolding / Proxy]</strong> L’empreinte est calculée côté serveur sur les preuves, le runtime et les limites. Elle ne constitue ni une autorisation ni un lancement : aucun processus, bail ou module WASM n’est créé.
        </Alert>
        <Grid container spacing={1.5}>
          <ProfileMetric label="Enveloppe" value={selected?.canary.launch_contract.envelope_complete ? 'Complète' : 'Incomplète'} limit="toutes les preuves liées" />
          <ProfileMetric label="Requête opérateur" value={selected?.canary.launch_contract.operator_request_eligible ? 'Éligible' : 'Interdite'} limit="fail-closed" />
          <ProfileMetric label="Consommation" value={selected?.canary.launch_contract.single_use_required ? 'Usage unique' : 'Non définie'} limit="rehash juste avant spawn" />
          <ProfileMetric label="Bail maximal" value={`${selected?.canary.launch_contract.max_lease_seconds ?? 0} s`} limit="non créé à ce stade" />
        </Grid>
        <Divider sx={{ my: 2 }} />
        <Stack spacing={1}>
          <EvidenceLine label="Empreinte readiness" value={selected?.canary.launch_contract.readiness_sha256 ?? '—'} compact />
          <EvidenceLine label="Version du contrat" value={selected?.canary.launch_contract.contract_version ?? '—'} compact />
          <EvidenceLine label="Confinement requis" value={selected?.canary.launch_contract.requirements.process_containment ?? '—'} compact />
          <EvidenceLine label="Backend d’isolation" value={selected?.canary.launch_contract.isolation_backend_status === 'not_implemented' ? 'Non implémenté' : selected?.canary.launch_contract.isolation_backend_status ?? '—'} />
        </Stack>
        <Typography variant="subtitle2" fontWeight={750} mt={2} mb={1}>Exigences obligatoires du futur lanceur</Typography>
        <Stack direction="row" gap={1} flexWrap="wrap" useFlexGap>
          <Chip size="small" variant="outlined" color="warning" label={`1 processus max (${selected?.canary.launch_contract.requirements.active_process_limit ?? '—'})`} />
          <Chip size="small" variant="outlined" color="warning" label="Arrêt avec le parent" />
          <Chip size="small" variant="outlined" color="warning" label="Jeton primaire restreint" />
          <Chip size="small" variant="outlined" color="warning" label="Réseau refusé" />
          <Chip size="small" variant="outlined" color="warning" label="Fichiers refusés" />
          <Chip size="small" variant="outlined" color="warning" label="API hôte fermée" />
          <Chip size="small" variant="outlined" color="warning" label="Environnement vidé" />
          <Chip size="small" variant="outlined" color="warning" label={`${((selected?.canary.launch_contract.requirements.bound_stdout_stderr_bytes ?? 0) / 1024).toLocaleString('fr-FR')} KiB de sorties`} />
          <Chip size="small" variant="outlined" color="warning" label="Mémoire imposée" />
          <Chip size="small" variant="outlined" color="warning" label="Timeout imposé" />
        </Stack>
        <Divider sx={{ my: 2 }} />
        <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', md: 'center' }} gap={1} mb={1.5}>
          <Box>
            <Typography variant="overline" color="warning.main">Barrière d’isolation hôte</Typography>
            <Typography variant="subtitle2" fontWeight={800}>Job Object + jeton restreint — preuve partielle</Typography>
            <Typography variant="caption" color="text.secondary">Limites noyau · SID restrictif · vérification · fermeture, sans affectation ni spawn</Typography>
          </Box>
          <Chip
            size="small"
            color="warning"
            label={`${selected?.canary.isolation_backend.supported_capability_count ?? 0}/${selected?.canary.isolation_backend.required_capability_count ?? 11} protections · lancement interdit`}
          />
        </Stack>
        <Alert severity={selected?.canary.isolation_backend.probe_status === 'verified_partial' ? 'warning' : 'error'} icon={<SecurityIcon />} sx={{ mb: 2 }}>
          {selected?.canary.isolation_backend.probe_status === 'verified_partial'
              ? <>Le serveur a relu un Job Object et vérifié un jeton primaire restreint par SID. Tous les handles ont été fermés. <strong>Aucun processus n’a été affecté ou démarré.</strong></>
              : <>La sonde n’a pas établi les cinq capacités noyau et jeton. État : <strong>{selected?.canary.isolation_backend.probe_status ?? 'indisponible'}</strong> · code Win32 : <strong>{selected?.canary.isolation_backend.win32_error_code ?? 0}</strong>.</>}
        </Alert>
        <Grid container spacing={1.5}>
          <ProfileMetric label="Backend Job Object" value={selected?.canary.isolation_backend.job_object_backend_ready ? 'Disponible' : 'Non prouvé'} limit={selected?.canary.isolation_backend.contract_version ?? '—'} />
          <ProfileMetric label="Processus actifs" value={`${selected?.canary.isolation_backend.observed_active_process_limit ?? 0} / ${selected?.canary.isolation_backend.requested_active_process_limit ?? 1}`} limit="limite relue" />
          <ProfileMetric label="Mémoire processus" value={selected?.canary.isolation_backend.observed_process_memory_limit_bytes ? `${(selected.canary.isolation_backend.observed_process_memory_limit_bytes / 1024 / 1024).toLocaleString('fr-FR')} MiB` : 'Non prouvée'} limit="valeur du profil" />
          <ProfileMetric label="Handle de sonde" value={selected?.canary.isolation_backend.handle_closed ? 'Fermé' : 'Non prouvé'} limit="aucun handle conservé" />
          <ProfileMetric label="Jeton restreint" value={selected?.canary.isolation_backend.restricted_primary_token_ready ? 'Vérifié' : 'Non prouvé'} limit={selected?.canary.isolation_backend.restricted_token_handle_closed ? 'handles fermés' : 'fail-closed'} />
        </Grid>
        <Typography variant="subtitle2" fontWeight={750} mt={2} mb={1}>Matrice de capacités observée</Typography>
        <Stack direction="row" gap={1} flexWrap="wrap" useFlexGap>
          <Chip size="small" variant="outlined" color={selected?.canary.isolation_backend.job_object_backend_ready ? 'success' : 'error'} label="Conteneur Job Object" />
          <Chip size="small" variant="outlined" color={selected?.canary.isolation_backend.active_process_limit_ready ? 'success' : 'error'} label="1 processus max" />
          <Chip size="small" variant="outlined" color={selected?.canary.isolation_backend.kill_on_job_close_ready ? 'success' : 'error'} label="Kill-on-close" />
          <Chip size="small" variant="outlined" color={selected?.canary.isolation_backend.process_memory_limit_ready ? 'success' : 'error'} label="Mémoire limitée" />
          <Chip size="small" variant="outlined" color={selected?.canary.isolation_backend.restricted_primary_token_ready ? 'success' : 'error'} label="Jeton restreint + SID" />
          <Chip size="small" variant="outlined" color="error" label="Réseau non isolé" />
          <Chip size="small" variant="outlined" color="error" label="Fichiers non isolés" />
          <Chip size="small" variant="outlined" color="error" label="API hôte non liée" />
          <Chip size="small" variant="outlined" color="error" label="Environnement non vidé" />
          <Chip size="small" variant="outlined" color="error" label="Sorties non bornées" />
          <Chip size="small" variant="outlined" color="error" label="Timeout non armé" />
        </Stack>
        <Alert severity="error" icon={<LockedIcon />} sx={{ mt: 2 }}>
          Isolation globale : <strong>incomplète</strong> · autorisation : <strong>refusée</strong> · processus affecté : <strong>non</strong> · runtime démarré : <strong>non</strong>.
        </Alert>
        <Divider sx={{ my: 2 }} />
        <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', md: 'center' }} gap={1} mb={1.5}>
          <Box>
            <Typography variant="subtitle2" fontWeight={800}>Garde d’exécution pré-spawn</Typography>
            <Typography variant="caption" color="text.secondary">Environnement vide · quota combiné · deadline monotone</Typography>
          </Box>
          <Chip size="small" variant="outlined" color="info" label="7 tests · non intégré" />
        </Stack>
        <Alert severity="info" icon={<SecurityIcon />} sx={{ mb: 2 }}>
          <strong>[Scaffolding / Proxy]</strong> Les trois gardes sont implémentés et testés, mais aucun lanceur ne les applique encore. Ils ne modifient donc pas la matrice active <strong>5/11</strong> et <code>runtime_enforced=false</code> reste obligatoire.
        </Alert>
        <Grid container spacing={1.5}>
          <ProfileMetric label="Environnement hérité" value={selected?.canary.execution_guard.inherited_environment_allowed ? 'Autorisé' : 'Refusé'} limit={`${selected?.canary.execution_guard.explicit_environment_variable_count ?? 0} variable explicite`} />
          <ProfileMetric label="Bloc environnement" value={`${selected?.canary.execution_guard.empty_unicode_environment_block_code_units ?? 0} unités UTF-16`} limit="double NUL" />
          <ProfileMetric label="Sorties combinées" value={`${((selected?.canary.execution_guard.combined_output_limit_bytes ?? 0) / 1024).toLocaleString('fr-FR')} KiB`} limit="stdout + stderr" />
          <ProfileMetric label="Timeout profil" value={`${selected?.canary.execution_guard.wall_clock_timeout_ms ?? 0} ms`} limit={selected?.canary.execution_guard.configuration_valid ? 'configuration valide' : 'profil incomplet'} />
        </Grid>
        <Stack direction="row" gap={1} flexWrap="wrap" useFlexGap mt={2}>
          <Chip size="small" variant="outlined" color="info" label="Quota partagé sous mutex" />
          <Chip size="small" variant="outlined" color="info" label="Régression d’horloge invalidante" />
          <Chip size="small" variant="outlined" color="info" label="Overflow timestamp refusé" />
          <Chip size="small" variant="outlined" color="info" label="États limites terminaux" />
          <Chip size="small" variant="outlined" color="warning" label={`${selected?.canary.execution_guard.active_guards ?? 0} garde active`} />
        </Stack>
        <Divider sx={{ my: 2 }} />
        <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', md: 'center' }} gap={1} mb={1.5}>
          <Box>
            <Typography variant="subtitle2" fontWeight={800}>Harnais processus Windows — chaîne transactionnelle</Typography>
            <Typography variant="caption" color="text.secondary">v2 suspendu · v3 sortie enfant · v4 permis transactionnel avant reprise</Typography>
          </Box>
          <Chip
            size="small"
            variant="outlined"
            color={selected?.canary.suspended_process_harness.pre_spawn_transaction_hook_tested ? 'info' : 'error'}
            label={selected?.canary.suspended_process_harness.pre_spawn_transaction_hook_tested ? 'v4 · test-only · non exposé' : 'Harnais v4 indisponible'}
          />
        </Stack>
        <Alert severity="info" icon={<SecurityIcon />} sx={{ mb: 2 }}>
          <strong>[Scaffolding / Proxy]</strong> La v4 conserve la fixture système constante <strong>cmd.exe</strong> de la v3, mais exige désormais le permis de la transaction pré-spawn avant toute reprise. L’enfant produit stdout et stderr, dépasse le quota combiné de <strong>{selected?.canary.suspended_process_harness.child_output_limit_bytes ?? 0} octets</strong>, puis le Job Object est arrêté et les deux EOF sont observés. La preuve v2 reste suspendue et inerte. La route expose uniquement ce résumé statique et ne peut lancer aucune sonde.
        </Alert>
        <Grid container spacing={1.5}>
          <ProfileMetric label="Fixture système" value={selected?.canary.suspended_process_harness.resumed_fixture_probe_tested ? 'cmd.exe constant · repris' : 'Non prouvé'} limit="System32 absolu · test uniquement" />
          <ProfileMetric label="Jeton fixture v3" value={selected?.canary.suspended_process_harness.child_output_token_profile === 'lua_disable_max_privilege' ? 'LUA limité' : 'Non prouvé'} limit="TokenElevationTypeLimited · aucun SID restrictif" />
          <ProfileMetric label="Sortie de l’enfant" value={selected?.canary.suspended_process_harness.child_stdout_output_observed && selected?.canary.suspended_process_harness.child_stderr_output_observed ? 'stdout + stderr observés' : 'Non prouvé'} limit={`>${selected?.canary.suspended_process_harness.child_output_limit_bytes ?? 0} octets combinés`} />
          <ProfileMetric label="Réaction au quota" value={selected?.canary.suspended_process_harness.output_limit_job_termination_tested && selected?.canary.suspended_process_harness.stdout_eof_after_job_termination_tested && selected?.canary.suspended_process_harness.stderr_eof_after_job_termination_tested ? 'Kill Job · EOF ×2' : 'Non prouvé'} limit="terminé + attendu · 0 actif" />
        </Grid>
        <Stack direction="row" gap={1} flexWrap="wrap" useFlexGap mt={2}>
          <Chip size="small" variant="outlined" color="success" label="3 handles std allowlistés" />
          <Chip size="small" variant="outlined" color="success" label="Extrémités parent non héritables" />
          <Chip size="small" variant="outlined" color="success" label="Environnement Unicode vide" />
          <Chip size="small" variant="outlined" color="success" label="v2 · SID Null · jamais repris" />
          <Chip
            size="small"
            variant="outlined"
            color={selected?.canary.suspended_process_harness.pre_spawn_transaction_hook_tested ? 'success' : 'error'}
            label={selected?.canary.suspended_process_harness.pre_spawn_transaction_hook_tested ? 'v4 · permis transactionnel test-only' : 'Hook transactionnel non prouvé'}
          />
          <Chip size="small" variant="outlined" color="warning" label={`${selected?.canary.suspended_process_harness.active_probe_processes ?? 0} processus de sonde actif`} />
        </Stack>
        <Grid container spacing={1.5} mt={0.5}>
          <ProfileMetric
            label="Préparation"
            value={selected?.canary.suspended_process_harness.transaction_begin_before_process_create_tested ? 'Avant CreateProcess' : 'Non prouvée'}
            limit={selected?.canary.suspended_process_harness.transaction_contract_version ?? 'contrat indisponible'}
          />
          <ProfileMetric
            label="Revalidation"
            value={selected?.canary.suspended_process_harness.transaction_revalidation_before_resume_tested ? 'Avant ResumeThread' : 'Non prouvée'}
            limit="acteur · empreinte · 11 protections"
          />
          <ProfileMetric
            label="Preuve périmée"
            value={selected?.canary.suspended_process_harness.stale_transaction_blocks_resume_tested ? 'Reprise bloquée' : 'Non prouvée'}
            limit={selected?.canary.suspended_process_harness.failed_transaction_process_cleanup_tested ? 'fixture suspendue nettoyée' : 'nettoyage non prouvé'}
          />
          <ProfileMetric
            label="Lanceur production"
            value={selected?.canary.suspended_process_harness.production_launcher_integrated ? 'Connecté' : 'Déconnecté'}
            limit="aucune route de lancement"
          />
        </Grid>
        <Alert severity={selected?.canary.suspended_process_harness.resume_permit_required_by_fixture ? 'info' : 'error'} icon={<SecurityIcon />} sx={{ mt: 2 }}>
          <strong>[Scaffolding / Proxy]</strong> La fixture constante ne peut désormais être reprise qu’après le permis unique de la transaction pré-spawn. Une empreinte devenue obsolète laisse le thread suspendu, termine le processus et vérifie zéro processus actif. Le lanceur de production reste déconnecté.
        </Alert>
        <Alert severity="warning" icon={<LockedIcon />} sx={{ mt: 2 }}>
          La reprise v4 accepte uniquement la commande constante du test et exige son permis transactionnel — aucune entrée Addon, opérateur ou joueur. Le drainage de production reste désactivé et la matrice active reste <strong>5/11</strong> : aucun Addon/Wasmtime/serveur de jeu n’est chargé, aucune route de création n’est exposée et aucun processus de production n’est démarré.
        </Alert>
        <Divider sx={{ my: 2 }} />
        <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', md: 'center' }} gap={1} mb={1.5}>
          <Box>
            <Typography variant="subtitle2" fontWeight={800}>Consommateur de bail mono-usage</Typography>
            <Typography variant="caption" color="text.secondary">Machine d’état bornée et testée · aucune route d’émission exposée</Typography>
          </Box>
          <Chip size="small" variant="outlined" color="info" label="Prêt mais déconnecté" />
        </Stack>
        <Grid container spacing={1.5}>
          <ProfileMetric label="Machine d’état" value="Testée" limit={selected?.canary.lease_consumer.contract_version ?? '—'} />
          <ProfileMetric label="Émission API" value="Non exposée" limit="aucun jeton délivré" />
          <ProfileMetric label="Baux actifs" value={`${selected?.canary.lease_consumer.active_leases ?? 0} / ${selected?.canary.lease_consumer.bounded_capacity ?? 0}`} limit="capacité mémoire bornée" />
          <ProfileMetric label="Concurrence" value="1 gagnant" limit="double consommation rejetée" />
        </Grid>
        <Alert severity="info" icon={<SecurityIcon />} sx={{ mt: 2 }}>
          Les baux sont liés à l’administrateur et à l’empreinte, les jetons ne seront conservés que sous forme de digest SHA-256, et toute preuve périmée invalidera le bail. <strong>Émission et consommation restent désactivées.</strong>
        </Alert>
        <Divider sx={{ my: 2 }} />
        <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', md: 'center' }} gap={1} mb={1.5}>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="subtitle2" fontWeight={800}>Transaction pré-spawn atomique</Typography>
            <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
              Bail consommé → rehash courant → 11/11 → processus suspendu → Job → garde → permis unique
            </Typography>
          </Box>
          <Chip
            size="small"
            variant="outlined"
            color={selected?.canary.pre_spawn_transaction.state_machine_status === 'implemented_tested' ? 'warning' : 'error'}
            label={selected?.canary.pre_spawn_transaction.state_machine_status === 'implemented_tested' ? 'v1 · testée · bloquée' : 'Contrat indisponible'}
          />
        </Stack>
        <Alert severity="warning" icon={<SecurityIcon />} sx={{ mb: 2 }}>
          {selected?.canary.pre_spawn_transaction.state_machine_status === 'implemented_tested' ? (
            <><strong>[Scaffolding / Proxy]</strong> La machine d’ordre est implémentée et testée, mais l’état réel refuse toute préparation : bail et garde déconnectés, isolation active à <strong>{selected.canary.pre_spawn_transaction.observed_capability_count}/{selected.canary.pre_spawn_transaction.required_capability_count}</strong>. Aucun plan, permis de reprise ou processus n’est émis par cette route.</>
          ) : (
            <>Le contrat de transaction pré-spawn est indisponible. Aucune garantie d’ordre n’est affichée comme acquise et toute préparation reste refusée.</>
          )}
        </Alert>
        <Grid container spacing={1.5}>
          <ProfileMetric label="Empreinte" value={selected?.canary.pre_spawn_transaction.requires_current_rehash ? 'Rehash obligatoire' : 'Non garanti'} limit="preuve relue juste avant reprise" />
          <ProfileMetric label="Bail mono-usage" value={selected?.canary.pre_spawn_transaction.lease_ready ? 'Consommé' : 'Déconnecté'} limit="acteur exact requis" />
          <ProfileMetric label="Isolation active" value={`${selected?.canary.pre_spawn_transaction.observed_capability_count ?? 0} / ${selected?.canary.pre_spawn_transaction.required_capability_count ?? 11}`} limit={`${selected?.canary.pre_spawn_transaction.capability_gap ?? 11} protection(s) manquante(s)`} />
          <ProfileMetric label="Ordre imposé" value={selected?.canary.pre_spawn_transaction.exact_ordering_tested ? 'Suspendu → Job → garde' : 'Non prouvé'} limit="un seul permis de reprise" />
        </Grid>
        <Stack direction="row" gap={1} flexWrap="wrap" useFlexGap mt={2}>
          <Chip size="small" variant="outlined" color={selected?.canary.pre_spawn_transaction.actor_bound ? 'success' : 'error'} label={selected?.canary.pre_spawn_transaction.actor_bound ? 'Acteur lié' : 'Liaison acteur non prouvée'} />
          <Chip size="small" variant="outlined" color={selected?.canary.pre_spawn_transaction.stale_evidence_invalidates ? 'success' : 'error'} label={selected?.canary.pre_spawn_transaction.stale_evidence_invalidates ? 'Preuve périmée = invalidation' : 'Invalidation preuve non prouvée'} />
          <Chip size="small" variant="outlined" color={selected?.canary.pre_spawn_transaction.capability_regression_invalidates ? 'success' : 'error'} label={selected?.canary.pre_spawn_transaction.capability_regression_invalidates ? 'Régression capacité = invalidation' : 'Régression capacité non couverte'} />
          <Chip size="small" variant="outlined" color={selected?.canary.pre_spawn_transaction.single_resume_permit ? 'success' : 'error'} label={selected?.canary.pre_spawn_transaction.single_resume_permit ? 'Permis de reprise unique' : 'Permis unique non prouvé'} />
          <Chip size="small" variant="outlined" color="warning" label={`${selected?.canary.pre_spawn_transaction.active_transactions ?? 0} transaction active`} />
        </Stack>
        <Alert severity="error" icon={<LockedIcon />} sx={{ mt: 2 }}>
          Blocage courant : <strong>{selected?.canary.pre_spawn_transaction.current_blocker ?? 'indisponible'}</strong>. La matrice reste <strong>5/11</strong>, <code>preparation_enabled=false</code> et <code>process_spawn_enabled=false</code> jusqu’au branchement d’un lanceur contraint réel.
        </Alert>
      </Card>

      <Dialog open={dialog !== null} onClose={() => !decisionMutation.isPending && setDialog(null)} fullWidth maxWidth="sm">
        <DialogTitle>{dialog === 'approve' ? 'Approuver le candidat' : 'Révoquer l’approbation'}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={0.5}>
            <Alert severity={dialog === 'approve' ? 'warning' : 'error'}>
              {dialog === 'approve' ? 'Cette décision autorise seulement la prochaine étape de contrôle. Elle ne lance pas le module.' : 'La révocation bloque immédiatement toute future étape d’exécution.'}
            </Alert>
            <TextField label="Confirmer l’identifiant exact" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} placeholder={selected?.id} error={confirmation.length > 0 && !confirmationValid} helperText={confirmationValid ? 'Identifiant confirmé' : `Saisir ${selected?.id ?? ''}`} fullWidth />
            <TextField label="Motif opérateur" value={reason} onChange={(event) => setReason(event.target.value)} multiline minRows={3} inputProps={{ maxLength: 500 }} helperText={`${reason.trim().length}/500 · minimum 10 caractères`} error={reason.length > 0 && !reasonValid} fullWidth />
            {dialog === 'approve' && (
              <TextField select label="Expiration de la décision" value={expirySeconds} onChange={(event) => setExpirySeconds(Number(event.target.value))} fullWidth>
                <MenuItem value={900}>15 minutes</MenuItem>
                <MenuItem value={3600}>1 heure</MenuItem>
                <MenuItem value={14400}>4 heures</MenuItem>
                <MenuItem value={86400}>24 heures</MenuItem>
              </TextField>
            )}
            {mutationError && <Alert severity="error">{mutationError}</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={() => setDialog(null)} disabled={decisionMutation.isPending}>Annuler</Button>
          <Button variant="contained" color={dialog === 'approve' ? 'primary' : 'error'} disabled={!confirmationValid || !reasonValid || decisionMutation.isPending} onClick={() => dialog && decisionMutation.mutate(dialog)}>
            {dialog === 'approve' ? 'Enregistrer l’approbation' : 'Confirmer la révocation'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={profileDialogOpen} onClose={() => !profileMutation.isPending && setProfileDialogOpen(false)} fullWidth maxWidth="md">
        <DialogTitle>Configurer le profil sandbox effectif</DialogTitle>
        <DialogContent>
          <Stack spacing={2.25} mt={0.5}>
            <Alert severity="warning">
              Le profil peut seulement réduire les plafonds signés. Réseau et fichiers restent fermés côté contrat, et aucun runtime n’est lancé par cette action.
            </Alert>
            <TextField label="Confirmer l’identifiant exact" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} placeholder={selected?.id} error={confirmation.length > 0 && !confirmationValid} helperText={confirmationValid ? 'Identifiant confirmé' : `Saisir ${selected?.id ?? ''}`} fullWidth />
            <TextField label="Motif de configuration" value={profileReason} onChange={(event) => setProfileReason(event.target.value)} multiline minRows={2} inputProps={{ maxLength: 500 }} helperText={`${profileReason.trim().length}/500 · minimum 10 caractères`} error={profileReason.length > 0 && !profileReasonValid} fullWidth />
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField type="number" label="CPU par tick (ms)" value={profileCpu} onChange={(event) => setProfileCpu(Number(event.target.value))} inputProps={{ min: 0.01, max: selected?.cpu_budget_ms, step: 0.01 }} helperText={`Plafond signé : ${selected?.cpu_budget_ms ?? '—'} ms`} fullWidth />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField type="number" label="Mémoire (MB)" value={profileMemory} onChange={(event) => setProfileMemory(Number(event.target.value))} inputProps={{ min: 1, max: selected?.memory_budget_mb, step: 1 }} helperText={`Plafond signé : ${selected?.memory_budget_mb ?? '—'} MB`} fullWidth />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField type="number" label="Appels hôte / tick" value={profileHostCalls} onChange={(event) => setProfileHostCalls(Number(event.target.value))} inputProps={{ min: 1, max: 4096, step: 1 }} helperText="Maximum serveur : 4096" fullWidth />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField type="number" label="Timeout mural (ms)" value={profileTimeout} onChange={(event) => setProfileTimeout(Number(event.target.value))} inputProps={{ min: 1, max: 100, step: 1 }} helperText="1–100 ms, doit couvrir le budget CPU" fullWidth />
              </Grid>
            </Grid>
            <Stack direction="row" gap={1} flexWrap="wrap" useFlexGap>
              <Chip icon={<LockedIcon />} label="Réseau : tout refusé" color="success" variant="outlined" />
              <Chip icon={<LockedIcon />} label="Fichiers : aucun accès" color="success" variant="outlined" />
              <Chip icon={<SecurityIcon />} label="API hôte : refus par défaut" color="success" variant="outlined" />
            </Stack>
            {!profileValuesValid && <Alert severity="error">Les valeurs doivent rester positives, dans les plafonds du manifeste, et le timeout doit couvrir le budget CPU.</Alert>}
            {profileMutationError && <Alert severity="error">{profileMutationError}</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={() => setProfileDialogOpen(false)} disabled={profileMutation.isPending}>Annuler</Button>
          <Button variant="contained" startIcon={<ProfileIcon />} disabled={!confirmationValid || !profileReasonValid || !profileValuesValid || profileMutation.isPending} onClick={() => profileMutation.mutate()}>
            Enregistrer le profil versionné
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}

const EvidenceLine = ({ label, value, compact = false }: { label: string; value: string; compact?: boolean }) => (
  <Stack direction="row" justifyContent="space-between" gap={2} alignItems="baseline">
    <Typography variant="body2" color="text.secondary" flexShrink={0}>{label}</Typography>
    <Typography variant="body2" fontFamily={compact ? 'monospace' : undefined} textAlign="right" sx={{ overflowWrap: 'anywhere' }}>{value}</Typography>
  </Stack>
)

const ProfileMetric = ({ label, value, limit }: { label: string; value: string; limit: string }) => (
  <Grid size={{ xs: 6, md: 3 }}>
    <Paper variant="outlined" sx={{ p: 1.5, height: '100%' }}>
      <Typography variant="caption" color="text.secondary">{label}</Typography>
      <Typography variant="h6" fontWeight={800}>{value}</Typography>
      <Typography variant="caption" color="text.secondary">{limit}</Typography>
    </Paper>
  </Grid>
)

const GateCard = ({ icon, step, title, state, color, detail }: { icon: ReactNode; step: string; title: string; state: string; color: string; detail: string }) => (
  <Grid size={{ xs: 12, sm: 6, xl: 3 }}>
    <Card variant="outlined" sx={{ p: 2.25, height: '100%' }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1.5}>
        <Box sx={{ color, display: 'flex' }}>{icon}</Box>
        <Typography variant="overline" color="text.secondary">ÉTAPE {step}</Typography>
      </Stack>
      <Typography fontWeight={750}>{title}</Typography>
      <Typography variant="caption" sx={{ color, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.06em' }}>{state}</Typography>
      <Typography variant="body2" color="text.secondary" mt={1}>{detail}</Typography>
    </Card>
  </Grid>
)

export default WasmSandboxManager
