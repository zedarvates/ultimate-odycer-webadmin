import { useEffect, useRef, useState } from 'react'
import { isAxiosError } from 'axios'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Divider,
  Grid,
  Paper,
  Stack,
  Typography,
  TextField,
  MenuItem,
} from '@mui/material'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import CopyIcon from '@mui/icons-material/ContentCopy'
import RefreshIcon from '@mui/icons-material/Refresh'
import RestoreIcon from '@mui/icons-material/Restore'
import SecurityIcon from '@mui/icons-material/Security'
import UpdateIcon from '@mui/icons-material/SystemUpdateAlt'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSnackbar } from 'notistack'
import { apiService } from '../../services/api'
import { resolveUpdatePlatform, UPDATE_PLATFORM_LABELS } from '../../utils/updatePlatform'
import type { UpdatePlatform } from '../../utils/updatePlatform'
import { webAdminSessionScope } from '../../utils/webAdminSessionScope'
import { beginPendingUpdate, readPendingUpdate, unconfirmedRequestWindow, updatePendingUpdate } from './pendingUpdateOperation'
import type { TrackedOperation } from './pendingUpdateOperation'
import { readWebAdminRateLimit, saveWebAdminRateLimit, webAdminRetryDeadline } from '../../utils/webAdminRateLimit'
import '../../i18n/updates'

interface ActivationState {
  status: string
  target_version?: string
  phase?: string
  rolled_back?: boolean
  reason?: string
  failed_release?: string
  updated_at?: string
  launch_failed_id?: string
}

interface UpdateStatus {
  version: string
  platform?: unknown
  schema_version: number
  channel: string
  channel_version?: string
  schema_min?: number
  artifacts?: number
  update_available: boolean
  apply_supported: boolean
  prepare_supported?: boolean
  preparation?: { status: 'downloading' | 'failed'; version: string } | null
  activation_blocker?: string | null
  rollback_supported?: boolean
  rollback_revision?: string | null
  activation?: ActivationState
  reason?: string
}

interface UpdateCheck {
  ok: boolean
  version: string
  channel_version?: string
  schema_min?: number
  published_at?: string
  artifacts?: number
  reason?: string
}

interface ApplyActivation {
  ok: boolean
  status?: string
  version?: string
  staged_path?: string
  platform?: string
  state_file?: string
  reason?: string
}

interface RollbackActivation {
  ok: boolean
  status?: string
  reason?: string
}

const statusKey = ['update-status']
const deferredStatusRead = new Error('Update status read deferred')
const maxTimerDelay = 2_147_483_647

const activeActivationStates = ['queued', 'activating', 'rolling_back']

const isActivationActive = (activation?: ActivationState) =>
  Boolean(activation && activeActivationStates.includes(activation.status))

const activationMarker = (activation?: ActivationState) => activation
  ? JSON.stringify([activation.status, activation.target_version, activation.updated_at, activation.reason, activation.launch_failed_id])
  : null

const isWaitingForActivation = (status: UpdateStatus | undefined, updatedAt: number, operation: TrackedOperation | null) =>
  Boolean(operation && (updatedAt < operation.createdAt || !status?.activation
    || activationMarker(status.activation) === operation.previousActivation))

const isUnconfirmedRequest = (error: unknown) =>
  isAxiosError(error) && !error.response && Boolean(error.request)

const isActivationConflict = (error: unknown) =>
  isAxiosError<{ reason?: string }>(error) && error.response?.status === 409
  && error.response.data?.reason === 'activation_in_progress'

const reasonLabel = (t: TFunction, reason?: string | null) =>
  reason ? t('update.reason_' + reason, { defaultValue: '' }) || undefined : undefined

const technicalToken = (value: string, rtl: boolean) => rtl ? '\u2066' + value + '\u2069' : value

function channelLabel(t: TFunction, channel: string) {
  if (channel === 'configured') return t('update.channelSigned')
  if (channel === 'unconfigured') return t('update.channelUnconfigured')
  const reason = channel === 'directory_missing' ? 'channel_directory_missing' : channel
  return reasonLabel(t, reason) ?? channel
}

function ActivationAlert({ activation }: { activation: ActivationState }) {
  const { t, i18n } = useTranslation()
  const rtl = i18n.dir() === 'rtl'
  if (activation.launch_failed_id) {
    return (
      <Alert severity="error" sx={{ mb: 3 }}>
        {t('update.launchFailed')}
      </Alert>
    )
  }

  const reasonCode = activation.reason
  const reason = reasonLabel(t, reasonCode)
  const code = reasonCode ? technicalToken(reasonCode, rtl) : undefined
  const reasonDetail = reason && code ? reason + ' (' + code + ')' : code ?? t('update.operationComplete')

  if (activation.status === 'rejected') {
    return (
      <Alert severity="error" sx={{ mb: 3 }}>
        <Typography fontWeight={700}>{t('update.rejected')}</Typography>
        <Typography variant="body2" mt={0.5}>{reasonDetail}</Typography>
      </Alert>
    )
  }

  if (activation.status === 'rolled_back') {
    const automatic = activation.reason === 'health_check_failed' || activation.reason === 'start_failed'
    return (
      <Alert severity="warning" sx={{ mb: 3 }}>
        <Typography fontWeight={700}>
          {automatic ? t('update.autoRestored') : t('update.restored')}
        </Typography>
        <Typography variant="body2" mt={0.5}>
          {t('update.installReverted', {
            version: activation.target_version ? technicalToken(activation.target_version, rtl) : t('update.newVersion'),
            detail: reasonDetail,
          })}
        </Typography>
      </Alert>
    )
  }

  if (activation.status === 'rollback_failed' || activation.status === 'rollback_unhealthy') {
    return (
      <Alert severity="error" sx={{ mb: 3 }}>
        <Typography fontWeight={700}>{t('update.rollbackIntervention')}</Typography>
        <Typography variant="body2" mt={0.5}>
          {activation.status === 'rollback_unhealthy'
            ? t('update.restoredUnhealthy')
            : t('update.restoreFailed')}{' '}
          {reasonDetail}
        </Typography>
      </Alert>
    )
  }

  if (activation.status === 'activated') {
    return (
      <Alert severity="success" sx={{ mb: 3 }}>
        <Typography fontWeight={700}>{t('update.activated')}</Typography>
        <Typography variant="body2" mt={0.5}>
          {t('update.running', {
            version: activation.target_version ? technicalToken(activation.target_version, rtl) : t('update.installedVersion'),
          })}
        </Typography>
      </Alert>
    )
  }

  if (isActivationActive(activation)) {
    const label = activation.status === 'rolling_back'
      ? t('update.rollingBack')
      : activation.status === 'activating'
        ? t('update.activating')
        : t('update.queued')
    return (
      <Alert severity="info" icon={<CircularProgress size={20} />} sx={{ mb: 3 }}>
        <Typography fontWeight={700}>{label}</Typography>
        <Typography variant="body2" mt={0.5}>
          {t('update.pollingDuringRestart')}
        </Typography>
      </Alert>
    )
  }

  return null
}

const UpdateManager = () => {
  const { t, i18n } = useTranslation()
  const rtl = i18n.dir() === 'rtl'
  const queryClient = useQueryClient()
  const { enqueueSnackbar } = useSnackbar()
  const [checkResult, setCheckResult] = useState<UpdateCheck | null>(null)
  const [applyResult, setApplyResult] = useState<ApplyActivation | null>(null)
  const [rollbackResult, setRollbackResult] = useState<RollbackActivation | null>(null)
  const [confirmationTarget, setConfirmationTarget] = useState<string | null>(null)
  const [rollbackReview, setRollbackReview] = useState<{
    activeVersion: string
    activation: string | null
    revision?: string | null
  } | null>(null)
  const [selectedPlatform, setSelectedPlatform] = useState<UpdatePlatform | ''>('')
  const [operationScope] = useState(webAdminSessionScope)
  const [trackedOperation, setTrackedOperation] = useState(readPendingUpdate)
  const [rateLimit, setRateLimit] = useState(() => {
    const until = readWebAdminRateLimit(operationScope)
    return until === null ? null : { until, waiting: until > Date.now() }
  })
  const retryDeadline = useRef(rateLimit?.until ?? 0)

  useEffect(() => {
    if (!rateLimit?.waiting) return
    const delay = Math.min(maxTimerDelay, Math.max(0, rateLimit.until - Date.now()))
    const timer = window.setTimeout(() => {
      setRateLimit(current => current === rateLimit ? { ...current, waiting: current.until > Date.now() } : current)
    }, delay)
    return () => window.clearTimeout(timer)
  }, [rateLimit])

  const recordRateLimit = (error: unknown) => {
    const until = webAdminRetryDeadline(error)
    if (until === undefined) return false
    retryDeadline.current = Math.max(retryDeadline.current, until)
    saveWebAdminRateLimit(operationScope, retryDeadline.current)
    setRateLimit({ until: retryDeadline.current, waiting: true })
    return true
  }

  const clearRateLimitAfterRead = (startedAt: number) => {
    if (!retryDeadline.current || startedAt < retryDeadline.current) return
    retryDeadline.current = 0
    saveWebAdminRateLimit(operationScope, null)
    setRateLimit(null)
  }

  const refreshStatus = () => {
    if (retryDeadline.current <= Date.now()) return queryClient.invalidateQueries({ queryKey: statusKey })
  }

  const defaultRetry = queryClient.getQueryDefaults(statusKey).retry ?? queryClient.getDefaultOptions().queries?.retry ?? 3
  const statusQuery = useQuery({
    queryKey: statusKey,
    enabled: !rateLimit?.waiting,
    queryFn: async () => {
      const startedAt = Date.now()
      if (startedAt < retryDeadline.current) throw deferredStatusRead
      try {
        const { data } = await apiService.get<UpdateStatus>('/update/status')
        clearRateLimitAfterRead(startedAt)
        return data
      } catch (error) {
        if (!recordRateLimit(error)) clearRateLimitAfterRead(startedAt)
        throw error
      }
    },
    retry: (count, error) => {
      if (error === deferredStatusRead || webAdminRetryDeadline(error) !== undefined) return false
      if (typeof defaultRetry === 'function') return defaultRetry(count, error)
      return typeof defaultRetry === 'number' ? count < defaultRetry : defaultRetry
    },
    refetchInterval: (query) => {
      const { data, dataUpdatedAt } = query.state
      const verifying = isWaitingForActivation(data, dataUpdatedAt, trackedOperation)
        && (!trackedOperation?.verification || dataUpdatedAt < trackedOperation.verification.until)
      return isActivationActive(data?.activation) || data?.preparation?.status === 'downloading' || verifying
        ? 3_000
        : 30_000
    },
  })

  const checkMutation = useMutation({
    retry: false,
    mutationFn: () => apiService.post<UpdateCheck>('/update/check').then((response) => response.data),
    onSuccess: (result) => {
      setCheckResult(result)
      setApplyResult(null)
      setRollbackResult(null)
      refreshStatus()
      enqueueSnackbar(result.ok ? t('update.manifestVerified') : t('update.configureChannel'), {
        variant: result.ok ? 'success' : 'warning',
      })
    },
    onError: (error) => {
      if (!recordRateLimit(error)) enqueueSnackbar(t('update.verifyFailed'), { variant: 'error' })
    },
  })

  const prepareMutation = useMutation({
    retry: false,
    mutationFn: (version: string) => apiService.post<{ ok: boolean }>('/update/prepare', { version })
      .then((response) => response.data),
    onError: (error) => {
      if (recordRateLimit(error)) return
      const reason = isAxiosError<{ reason?: string }>(error) ? error.response?.data?.reason : undefined
      enqueueSnackbar(reasonLabel(t, reason) ?? t('update.prepareUnconfirmed'), {
        variant: 'warning',
      })
    },
    onSettled: () => refreshStatus(),
  })

  const status = statusQuery.data
  const statusReadFailed = isAxiosError<{ reason?: string }>(statusQuery.error)
    && statusQuery.error.response?.data?.reason === 'activation_state_read_failed'
  const targetVersion = status?.channel_version ?? checkResult?.channel_version ?? t('update.unavailable')
  const platform = resolveUpdatePlatform(status?.platform, import.meta.env.VITE_UPDATE_PLATFORM, selectedPlatform)

  const schemaTooOld = status?.schema_min !== undefined && status.schema_version < status.schema_min
  const sameActivation = isWaitingForActivation(status, statusQuery.dataUpdatedAt, trackedOperation)
  const verification = trackedOperation?.verification
  const verificationElapsed = verification !== undefined && statusQuery.dataUpdatedAt >= verification.until
  const waitingForActivation = sameActivation && !verificationElapsed
  useEffect(() => {
    if (trackedOperation && !rateLimit && !statusQuery.isError && (!sameActivation || verificationElapsed)) {
      updatePendingUpdate(operationScope, trackedOperation, null)
    }
  }, [operationScope, trackedOperation, sameActivation, verificationElapsed, rateLimit, statusQuery.isError])
  const preparingArchive = status?.preparation?.status === 'downloading'
  const canChangeVersion = !rateLimit && !statusQuery.isError && !statusQuery.isFetching && !waitingForActivation && !isActivationActive(status?.activation)
    && !preparingArchive && !prepareMutation.isPending
  const canPrepare = Boolean(canChangeVersion && status?.prepare_supported && status.update_available
    && !schemaTooOld && status.channel_version)
  const canInstall = Boolean(canChangeVersion && status?.update_available && status.apply_supported
    && !status.activation_blocker && !schemaTooOld && status.channel_version)
  const targetChanged = confirmationTarget !== null && confirmationTarget !== status?.channel_version

  const beginOperation = (action: TrackedOperation['action']) => {
    const operation = beginPendingUpdate(operationScope, action, activationMarker(status?.activation))
    setTrackedOperation(operation)
    return operation
  }

  const resolveRequest = (operation: TrackedOperation | undefined, accepted: boolean) => {
    if (!operation) return
    updatePendingUpdate(operationScope, operation, accepted ? true : null)
    if (!accepted) setTrackedOperation((current) => current?.attempt === operation.attempt ? null : current)
  }

  const trackRequestError = (error: unknown, operation: TrackedOperation | undefined) => {
    const reason = isActivationConflict(error) ? 'server_busy' : isUnconfirmedRequest(error) ? 'response_lost' : null
    if (!reason || !operation) return false
    setApplyResult(null)
    setRollbackResult(null)
    const verifying: TrackedOperation = {
      ...operation,
      verification: { reason, until: Date.now() + unconfirmedRequestWindow },
    }
    updatePendingUpdate(operationScope, verifying, false)
    setTrackedOperation((current) => current?.attempt === operation.attempt ? verifying : current)
    void refreshStatus()
    return true
  }

  const applyMutation = useMutation({
    retry: false,
    mutationFn: (version: string) => apiService.post<ApplyActivation>('/update/apply', {
      version,
      confirm: true,
    }).then((response) => response.data),
    onMutate: () => beginOperation('install'),
    onSuccess: (result, _version, operation) => {
      setApplyResult(result)
      setRollbackResult(null)
      resolveRequest(operation, result.ok)
      void refreshStatus()
      enqueueSnackbar(
        result.ok ? t('update.installStarted') : t('update.installRefused'),
        { variant: result.ok ? 'success' : 'warning' },
      )
    },
    onError: (error, _version, operation) => {
      if (trackRequestError(error, operation)) return
      resolveRequest(operation, false)
      if (recordRateLimit(error)) return
      const result = isAxiosError<ApplyActivation>(error) ? error.response?.data : undefined
      if (result?.reason) {
        setApplyResult(result)
        void refreshStatus()
        enqueueSnackbar(reasonLabel(t, result.reason) ?? t('update.installRefused'), { variant: 'warning' })
      } else {
        enqueueSnackbar(t('update.installFailed'), { variant: 'error' })
      }
    },
  })

  const rollbackMutation = useMutation({
    retry: false,
    mutationFn: (revision?: string | null) => apiService.post<RollbackActivation>('/update/rollback',
      revision ? { confirm: true, expected_revision: revision } : { confirm: true },
    ).then((response) => response.data),
    onMutate: () => beginOperation('rollback'),
    onSuccess: (result, _variables, operation) => {
      setRollbackResult(result)
      setApplyResult(null)
      resolveRequest(operation, result.ok)
      void refreshStatus()
      enqueueSnackbar(
        result.ok ? t('update.rollbackStarted') : t('update.rollbackRefused'),
        { variant: result.ok ? 'success' : 'warning' },
      )
    },
    onError: (error, _variables, operation) => {
      if (trackRequestError(error, operation)) return
      resolveRequest(operation, false)
      if (recordRateLimit(error)) return
      const result = isAxiosError<RollbackActivation>(error) ? error.response?.data : undefined
      if (result?.reason) {
        setRollbackResult(result)
        setApplyResult(null)
        void refreshStatus()
        enqueueSnackbar(reasonLabel(t, result.reason) ?? t('update.rollbackRefused'), { variant: 'warning' })
        return
      }
      enqueueSnackbar(t('update.rollbackFailed'), { variant: 'error' })
    },
  })
  const changeRequestPending = applyMutation.isPending || rollbackMutation.isPending || prepareMutation.isPending
  const canRollback = Boolean(canChangeVersion && status?.rollback_supported && !changeRequestPending)
  const rollbackChanged = rollbackReview !== null && (status?.version !== rollbackReview.activeVersion
    || status?.rollback_revision !== rollbackReview.revision
    || activationMarker(status?.activation) !== rollbackReview.activation)

  const hasServerUpdate = status?.update_available === true && !schemaTooOld
  const codexPrompt = hasServerUpdate ? t('interface.updateCodexPrompt', {
    current: status?.version ?? t('interface.updateUnknownVersion'),
    target: targetVersion,
    platform: platform.value ?? t('interface.updateUnknownPlatform'),
  }).replaceAll('\\n', '\n') : ''

  const copyCodexPrompt = async () => {
    if (!hasServerUpdate) return
    if (!platform.value) {
      enqueueSnackbar(t('update.selectPlatformBeforeCopy'), { variant: 'warning' })
      return
    }
    try {
      await navigator.clipboard.writeText(codexPrompt)
      enqueueSnackbar(t('update.promptCopied'), { variant: 'success' })
    } catch {
      enqueueSnackbar(t('update.clipboardDenied'), { variant: 'error' })
    }
  }

  const confirmInstallation = () => {
    if (!confirmationTarget || targetChanged || !canInstall || changeRequestPending) return
    setConfirmationTarget(null)
    applyMutation.mutate(confirmationTarget)
  }

  const confirmRollback = () => {
    if (!rollbackReview || rollbackChanged || !canRollback) return
    setRollbackReview(null)
    rollbackMutation.mutate(rollbackReview.revision)
  }

  const refreshStatusButton = (label: string) => (
    <Button disabled={rateLimit?.waiting || statusQuery.isFetching} onClick={() => void statusQuery.refetch()}>
      {label}
    </Button>
  )

  if (statusQuery.isLoading && !rateLimit) {
    return <Box display="flex" justifyContent="center" py={8}><CircularProgress /></Box>
  }

  if (!status) {
    return (
      <Alert
        severity={rateLimit ? 'warning' : 'error'}
        role={rateLimit ? 'status' : 'alert'}
        action={refreshStatusButton(t('update.retry'))}
      >
        {trackedOperation && <Typography fontWeight={700}>{t('update.pendingCheck')}</Typography>}
        {rateLimit ? t('update.statusRateLimited')
          : statusReadFailed ? t('update.reason_activation_state_read_failed') : t('update.statusMissing')}
      </Alert>
    )
  }

  const applyReason = applyResult?.reason ? (reasonLabel(t, applyResult.reason) ?? applyResult.reason) : null
  const rollbackReason = rollbackResult?.reason ? (reasonLabel(t, rollbackResult.reason) ?? rollbackResult.reason) : null
  const activationBlock = schemaTooOld
    ? t('update.schemaMismatch', { current: status.schema_version, minimum: status.schema_min })
    : status.activation_blocker
      ? (reasonLabel(t, status.activation_blocker) ?? status.activation_blocker)
      : undefined
  const isCurrent = !status.update_available && status.channel === 'configured' && status.channel_version === status.version

  return (
    <Box>
      <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', md: 'center' }} gap={2} mb={3}>
        <Box>
          <Typography variant="h4" fontWeight={700} className="gradient-text">{t('update.title')}</Typography>
          <Typography color="text.secondary">{t('update.intro')}</Typography>
        </Box>
        <Button
          variant="outlined"
          startIcon={<RefreshIcon />}
          disabled={Boolean(rateLimit) || statusQuery.isFetching || checkMutation.isPending || waitingForActivation || isActivationActive(status.activation) || changeRequestPending}
          onClick={() => checkMutation.mutate()}
        >
          {t('update.verifyManifest')}
        </Button>
      </Stack>

      <Grid container spacing={3} mb={3}>
        <Grid size={{ xs: 12, md: 4 }}>
          <Card className="premium-card" sx={{ height: '100%' }}>
            <CardContent>
              <Typography color="text.secondary" variant="overline">{t('update.serverVersion')}</Typography>
              <Stack direction="row" spacing={1} alignItems="center" mt={1}>
                <UpdateIcon color="primary" />
                <Typography variant="h5" fontFamily="monospace"><bdi dir="ltr">{status.version}</bdi></Typography>
              </Stack>
              <Typography color="text.secondary" mt={1}>{t('update.schema', { version: status.schema_version })}</Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <Card className="premium-card" sx={{ height: '100%' }}>
            <CardContent>
              <Typography color="text.secondary" variant="overline">{t('update.availableVersion')}</Typography>
              <Typography variant="h5" fontFamily="monospace" mt={1}><bdi>{targetVersion}</bdi></Typography>
              <Typography color="text.secondary" mt={1}>{t('update.minimumSchema', { version: status.schema_min ?? checkResult?.schema_min ?? t('update.unavailable') })}</Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <Card className="premium-card" sx={{ height: '100%' }}>
            <CardContent>
              <Typography color="text.secondary" variant="overline">{t('update.status')}</Typography>
              <Stack spacing={1.5} mt={1}>
                <Chip
                  icon={isCurrent ? <CheckCircleIcon /> : <SecurityIcon />}
                  label={isCurrent ? t('update.upToDate') : status.update_available ? t('update.updateAvailable') : channelLabel(t, status.channel)}
                  color={isCurrent ? 'success' : status.update_available ? 'warning' : 'default'}
                  sx={{ alignSelf: 'flex-start' }}
                />
                <Typography color="text.secondary">{t('update.channel')} · {channelLabel(t, status.channel)}</Typography>
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {(rateLimit || statusQuery.isError) && (
        <Alert severity="warning" role="status" sx={{ mb: 3 }}
          action={refreshStatusButton(t('update.refreshStatus'))}>
          {rateLimit ? t('update.statusRateLimited')
            : statusReadFailed ? t('update.reason_activation_state_read_failed') : t('update.statusUnreachable')}
          {' '}{t('update.staleStatus')}
        </Alert>
      )}
      {waitingForActivation && (
        <Alert severity="info" role="status" icon={<CircularProgress size={20} />} sx={{ mb: 3 }}>
          <Typography fontWeight={700}>
            {verification?.reason === 'server_busy' && t('update.anotherOperation')}
            {verification?.reason === 'response_lost' && t('update.responseLost')}
            {!verification && (trackedOperation?.action === 'rollback' ? t('update.rollbackRequested') : t('update.installRequested'))}
          </Typography>
          <Typography variant="body2" mt={0.5}>
            {t('update.polling')}
          </Typography>
        </Alert>
      )}
      {sameActivation && verificationElapsed && !statusQuery.isError && !isActivationActive(status.activation) && (
        <Alert severity="warning" role="status" sx={{ mb: 3 }}>
          {t('update.retryAllowed')}
        </Alert>
      )}
      {!waitingForActivation && status.activation && <ActivationAlert activation={status.activation} />}
      {isCurrent && <Alert severity="success" sx={{ mb: 3 }}>{t('update.runningSignedVersion')}</Alert>}
      {status.channel !== 'configured' && (
        <Alert severity="warning" sx={{ mb: 3 }}>
          {t('update.channelUnavailable', { path: technicalToken('ODY_UPDATE_CHANNEL_DIR', rtl) })}
        </Alert>
      )}

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, lg: 7 }}>
          <Paper className="premium-card" sx={{ p: 3 }}>
            <Typography variant="h6" fontWeight={700} gutterBottom>{t('update.installation')}</Typography>
            <Typography color="text.secondary" paragraph>
              {t('update.installationIntro')}
            </Typography>
            {preparingArchive && (
              <Alert severity="info" icon={<CircularProgress size={20} />} sx={{ mb: 2 }}>
                {t('update.preparing', { version: technicalToken(status.preparation?.version ?? targetVersion, rtl) })}
              </Alert>
            )}
            {status.preparation?.status === 'failed' && !statusQuery.isError && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {t('update.prepareFailed', { version: technicalToken(status.preparation.version, rtl) })}
              </Alert>
            )}
            {!canInstall && !status.prepare_supported && !preparingArchive && status.update_available
              && !waitingForActivation && !statusQuery.isError && !isActivationActive(status.activation) && (
              <Alert severity="warning" sx={{ mb: 2 }}>
                {t('update.notReady')}{activationBlock && ' ' + activationBlock}
              </Alert>
            )}
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              {(status.prepare_supported || preparingArchive || prepareMutation.isPending) && (
                <Button
                  variant="outlined"
                  startIcon={<UpdateIcon />}
                  disabled={!canPrepare || changeRequestPending}
                  onClick={() => {
                    if (canPrepare && status.channel_version) prepareMutation.mutate(status.channel_version)
                  }}
                >
                  {t('update.prepare')}
                </Button>
              )}
              <Button
                variant="contained"
                startIcon={<SecurityIcon />}
                disabled={!canInstall || changeRequestPending}
                onClick={() => setConfirmationTarget(status.channel_version ?? null)}
              >
                {t('update.install')}
              </Button>
              <Button
                variant="outlined"
                startIcon={<CopyIcon />}
                onClick={copyCodexPrompt}
                disabled={!platform.value || !hasServerUpdate}
              >
                {t('update.copyPrompt')}
              </Button>
              {status.rollback_supported && (
                <Button
                  variant="outlined"
                  color="warning"
                  startIcon={<RestoreIcon />}
                  disabled={!canRollback}
                  onClick={() => setRollbackReview({
                    activeVersion: status.version,
                    activation: activationMarker(status.activation),
                    revision: status.rollback_revision,
                  })}
                >
                  {t('update.rollback')}
                </Button>
              )}
            </Stack>
            {checkResult && (
              <Alert severity={checkResult.ok ? 'info' : 'warning'} sx={{ mt: 3 }}>
                {checkResult.ok
                  ? t('update.manifestSummary', {
                    version: technicalToken(checkResult.channel_version ?? targetVersion, rtl),
                    archives: checkResult.artifacts ?? 0,
                    date: checkResult.published_at ? technicalToken(checkResult.published_at, rtl) : t('update.unpublished'),
                  })
                  : (reasonLabel(t, checkResult.reason) ?? checkResult.reason ?? t('update.verificationIncomplete'))}
              </Alert>
            )}
            {applyResult && (!applyResult.ok || !status.activation?.launch_failed_id) && (
              <Alert severity={applyResult.ok ? 'info' : 'warning'} sx={{ mt: 2 }}>
                {applyResult.ok
                  ? t('update.installStartedFor', { version: technicalToken(applyResult.version ?? targetVersion, rtl) })
                  : (applyReason ?? t('update.installRefused'))}
              </Alert>
            )}
            {rollbackResult && (!rollbackResult.ok || !status.activation?.launch_failed_id) && (
              <Alert severity={rollbackResult.ok ? 'info' : 'warning'} sx={{ mt: 2 }}>
                {rollbackResult.ok
                  ? t('update.rollbackStarted')
                  : (rollbackReason ?? t('update.rollbackRefused'))}
              </Alert>
            )}
          </Paper>
        </Grid>
        <Grid size={{ xs: 12, lg: 5 }}>
          <Paper className="premium-card" sx={{ p: 3 }}>
            <Typography variant="h6" fontWeight={700} gutterBottom>{t('update.codexTitle')}</Typography>
            <Typography color="text.secondary" paragraph>
              {t('update.codexIntro')}
            </Typography>
            {platform.value && (
              <Typography variant="body2" mb={2}>{t('update.platform')} · <bdi dir="ltr">{UPDATE_PLATFORM_LABELS[platform.value]}</bdi></Typography>
            )}
            {platform.source === 'unknown' && (
              <TextField select fullWidth label={t('update.platform')} value={selectedPlatform}
                onChange={event => setSelectedPlatform(event.target.value as UpdatePlatform)}
                helperText={t('update.selectPlatform')} sx={{ mb: 2 }}>
                <MenuItem value="windows-x86_64">Windows x86-64</MenuItem>
                <MenuItem value="linux-x86_64">Linux x86-64</MenuItem>
              </TextField>
            )}
            {platform.source === 'unsupported' && <Alert severity="warning" sx={{ mb: 2 }}>{t('update.unsupportedPlatform')}</Alert>}
            <Divider sx={{ my: 2 }} />
            <Typography component="pre" variant="caption" sx={{ whiteSpace: 'pre-wrap', fontFamily: 'monospace', display: 'block', opacity: 0.82 }}>
              {codexPrompt || t('update.unavailable')}
            </Typography>
          </Paper>
        </Grid>
      </Grid>

      <Dialog open={confirmationTarget !== null} onClose={() => !applyMutation.isPending && setConfirmationTarget(null)} maxWidth="sm" fullWidth>
        <DialogTitle>{t('update.installDialog', { version: technicalToken(confirmationTarget ?? targetVersion, rtl) })}</DialogTitle>
        <DialogContent>
          <DialogContentText>
              {t('update.installWarning')}
          </DialogContentText>
        </DialogContent>
        {targetChanged && <Alert severity="warning">{t('update.versionChanged')}</Alert>}
        <DialogActions>
          <Button onClick={() => setConfirmationTarget(null)} disabled={applyMutation.isPending}>{t('update.cancel')}</Button>
          <Button variant="contained" onClick={confirmInstallation} disabled={changeRequestPending || targetChanged || !canInstall}>
            {t('update.confirmInstall')}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={rollbackReview !== null} onClose={() => !rollbackMutation.isPending && setRollbackReview(null)} maxWidth="sm" fullWidth>
        <DialogTitle>{t('update.rollbackDialog')}</DialogTitle>
        <DialogContent>
          <DialogContentText>
              {t('update.rollbackWarning')}
          </DialogContentText>
        </DialogContent>
        {rollbackChanged && <Alert severity="warning">{t('update.reason_rollback_state_changed')}</Alert>}
        <DialogActions>
          <Button onClick={() => setRollbackReview(null)} disabled={rollbackMutation.isPending}>{t('update.cancel')}</Button>
          <Button variant="contained" color="warning" onClick={confirmRollback} disabled={!canRollback || rollbackChanged}>
            {t('update.confirmRollback')}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}

export default UpdateManager
