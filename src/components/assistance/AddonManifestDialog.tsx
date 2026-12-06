import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { sha256 } from '../../services/sha256'
import '../../i18n/addonRegistration'
import '../../i18n/addonZip'

export interface AddonManifestUpload {
  id: string
  version: string
  packageSha256: string
  content: string
}

interface ManifestReview extends AddonManifestUpload {
  name: string
  publisher: string
}

interface Props {
  archiveLimitBytes: number
  canRegister: boolean
  submitting: boolean
  error?: string
  onClose: () => void
  onRegister: (upload: AddonManifestUpload) => void
}

type ManifestValidationError = 'invalidJson' | 'expectedObject' | 'expectedV1' | 'invalidManifestId'
  | 'invalidManifestText' | 'invalidManifestVersion' | 'invalidManifestEngine' | 'invalidManifestHash'
  | 'invalidManifestPermissions' | 'invalidManifestCapabilities' | 'invalidManifestCpu'
  | 'invalidManifestMemory' | 'invalidManifestSignature'
type ManifestFileError = ManifestValidationError | 'fileTooLarge' | 'readFailed'
type DraftZipError = 'draftZipExtension' | 'draftZipEmpty' | 'draftZipTooLarge' | 'draftZipHashFailed'
type DraftZip =
  | { state: 'reading' }
  | { state: 'ready'; name: string; hash: string }
  | { state: 'error'; key: DraftZipError }

const encoder = new TextEncoder()
const tokenPattern = /^[A-Za-z0-9_.:/-]{1,96}$/
const hashPattern = /^[0-9a-f]{64}$/i
const numericIdentifier = '(?:0|[1-9][0-9]*)'
const prereleaseIdentifier = '(?:0|[1-9][0-9]*|[0-9A-Za-z-]*[A-Za-z-][0-9A-Za-z-]*)'
const semverPattern = new RegExp(
  '^' + numericIdentifier + '\\.' + numericIdentifier + '\\.' + numericIdentifier
    + '(?:-' + prereleaseIdentifier + '(?:\\.' + prereleaseIdentifier + ')*)?'
    + '(?:\\+[0-9A-Za-z-]+(?:\\.[0-9A-Za-z-]+)*)?$',
)
const shortEnginePattern = new RegExp('^' + numericIdentifier + '\\.' + numericIdentifier + '$')

const draftManifest = {
  schema_version: 1,
  id: 'addon_example',
  name: '',
  version: '0.1.0',
  engine_api: '1.0',
  publisher: '',
  package_sha256: '',
  permissions: [],
  capabilities: ['content.read'],
  cpu_budget_ms: 1.5,
  memory_budget_mb: 16,
  signature: { algorithm: 'ed25519', publisher_key_id: '', value_base64: '' },
}
function getDraftDownload(packageSha256: string): string {
  const content = JSON.stringify({ ...draftManifest, package_sha256: packageSha256 }, null, 2) + '\n'
  return 'data:application/json;charset=utf-8,' + encodeURIComponent(content)
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function hasName(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '' && encoder.encode(value).length <= 160
}

function isToken(value: unknown): value is string {
  return typeof value === 'string' && tokenPattern.test(value)
}

function isTokenList(value: unknown, minLength: number): boolean {
  return Array.isArray(value) && value.length >= minLength && value.length <= 64 && value.every(isToken)
}

function hasSignatureEnvelope(value: unknown): boolean {
  return isObject(value) && value.algorithm === 'ed25519' && isToken(value.publisher_key_id)
    && typeof value.value_base64 === 'string' && /^[A-Za-z0-9+/]{86}==$/.test(value.value_base64)
}

function readManifest(content: string): ManifestReview | ManifestValidationError {
  let parsed: unknown
  try {
    parsed = JSON.parse(content)
  } catch {
    return 'invalidJson'
  }
  if (!isObject(parsed)) return 'expectedObject'

  const { schema_version, id, name, version, publisher, package_sha256, engine_api,
    permissions, capabilities, cpu_budget_ms, memory_budget_mb, signature } = parsed
  if (schema_version !== 1) return 'expectedV1'
  if (typeof id !== 'string' || !/^addon_[A-Za-z0-9_-]{1,90}$/.test(id)) return 'invalidManifestId'
  if (!hasName(name) || !hasName(publisher)) return 'invalidManifestText'
  if (typeof version !== 'string' || version.length > 64 || !semverPattern.test(version)) return 'invalidManifestVersion'
  if (typeof engine_api !== 'string' || engine_api.length > 32
      || !(shortEnginePattern.test(engine_api) || semverPattern.test(engine_api))) return 'invalidManifestEngine'
  if (typeof package_sha256 !== 'string' || !hashPattern.test(package_sha256)) return 'invalidManifestHash'
  if (!isTokenList(permissions, 0)) return 'invalidManifestPermissions'
  if (!isTokenList(capabilities, 1)) return 'invalidManifestCapabilities'
  if (typeof cpu_budget_ms !== 'number' || !Number.isFinite(cpu_budget_ms)
      || cpu_budget_ms <= 0 || cpu_budget_ms > 50) return 'invalidManifestCpu'
  if (typeof memory_budget_mb !== 'number' || !Number.isInteger(memory_budget_mb)
      || memory_budget_mb < 1 || memory_budget_mb > 4096) return 'invalidManifestMemory'
  if (!hasSignatureEnvelope(signature)) return 'invalidManifestSignature'
  return { id, name, version, publisher, packageSha256: package_sha256, content }
}

export default function AddonManifestDialog({ archiveLimitBytes, canRegister, submitting, error, onClose, onRegister }: Props) {
  const { t, i18n } = useTranslation()
  const input = useRef<HTMLInputElement>(null)
  const draftInput = useRef<HTMLInputElement>(null)
  const [draftZip, setDraftZip] = useState<DraftZip | null>(null)
  const [manifest, setManifest] = useState<ManifestReview | null>(null)
  const [fileError, setFileError] = useState<ManifestFileError>()
  const [reading, setReading] = useState(false)

  const openManifest = async (file?: File) => {
    if (!file) return
    setManifest(null)
    setFileError(undefined)
    if (file.size > 1024 * 1024) {
      setFileError('fileTooLarge')
      return
    }
    setReading(true)
    try {
      const result = readManifest(await file.text())
      if (typeof result === 'string') setFileError(result)
      else setManifest(result)
    } catch {
      setFileError('readFailed')
    } finally {
      setReading(false)
    }
  }

  const openDraftZip = async (file?: File) => {
    if (!file) return
    if (!/\.zip$/i.test(file.name)) {
      setDraftZip({ state: 'error', key: 'draftZipExtension' })
      return
    }
    if (file.size === 0) {
      setDraftZip({ state: 'error', key: 'draftZipEmpty' })
      return
    }
    if (file.size > archiveLimitBytes) {
      setDraftZip({ state: 'error', key: 'draftZipTooLarge' })
      return
    }
    const pending = { state: 'reading' } as const
    setDraftZip(pending)
    let result: DraftZip
    try {
      result = { state: 'ready', name: file.name, hash: await sha256(await file.arrayBuffer()) }
    } catch {
      result = { state: 'error', key: 'draftZipHashFailed' }
    }
    setDraftZip((current) => current === pending ? result : current)
  }

  const zipMatchesManifest = draftZip?.state === 'ready' && manifest
    ? draftZip.hash === manifest.packageSha256.toLowerCase()
    : null
  const canSubmit = canRegister && !submitting && !reading && manifest !== null
    && (draftZip === null || zipMatchesManifest === true)

  return (
    <Dialog
      open
      onClose={submitting ? undefined : onClose}
      fullWidth
      maxWidth="sm"
      aria-labelledby="addon-manifest-title"
      aria-describedby="addon-manifest-description"
      slotProps={{ paper: { sx: { bgcolor: 'background.default', backgroundImage: 'none', border: 1, borderColor: 'divider' } } }}
    >
      <DialogTitle id="addon-manifest-title">{t('addonRegistration.dialogTitle')}</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Typography id="addon-manifest-description">{t('addonRegistration.dialogIntro')}</Typography>
          <input
            ref={input}
            type="file"
            accept=".json,application/json"
            disabled={submitting || reading}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0]
              event.currentTarget.value = ''
              void openManifest(file)
            }}
            hidden
          />
          <Button variant="outlined" color="secondary" sx={{ alignSelf: 'flex-start' }} onClick={() => input.current?.click()} disabled={submitting || reading}>
            {t('addonRegistration.chooseJson')}
          </Button>
          <Stack spacing={0.5} alignItems="flex-start">
            <Typography variant="body2" color="text.secondary">{t('addonRegistration.manifestDraftHelp')}</Typography>
            <input
              ref={draftInput}
              type="file"
              accept=".zip,application/zip,application/x-zip-compressed"
              disabled={submitting}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0]
                event.currentTarget.value = ''
                void openDraftZip(file)
              }}
              hidden
            />
            <Stack direction="row" useFlexGap flexWrap="wrap">
              <Button size="small" color="secondary" onClick={() => draftInput.current?.click()} disabled={submitting}>
                {t(draftZip ? 'addonZip.replace' : 'addonZip.choose')}
              </Button>
              {draftZip && (
                <Button size="small" color="inherit" onClick={() => setDraftZip(null)} disabled={submitting}>
                  {t('addonRegistration.clearDraftZip')}
                </Button>
              )}
            </Stack>
            {draftZip?.state === 'reading' && <Typography role="status">{t('addonZip.hashing')}</Typography>}
            {draftZip?.state === 'error' && (
              <Alert severity="error">
                {t('addonRegistration.' + draftZip.key, {
                  limit: t('addonZip.bytes', { size: new Intl.NumberFormat(i18n.resolvedLanguage).format(archiveLimitBytes) }),
                })}
              </Alert>
            )}
            {draftZip?.state === 'ready' && (
              <Stack role="status" spacing={0.5} sx={{ overflowWrap: 'anywhere', maxWidth: '100%' }}>
                <Typography variant="body2"><bdi dir="auto">{draftZip.name}</bdi></Typography>
                <Typography variant="body2">
                  {t('addonRegistration.sha256')} <bdi dir="ltr">{draftZip.hash}</bdi>
                </Typography>
              </Stack>
            )}
            <Button
              component="a"
              href={draftZip?.state === 'reading' ? undefined : getDraftDownload(draftZip?.state === 'ready' ? draftZip.hash : '')}
              disabled={draftZip?.state === 'reading'}
              download="addon-manifest.draft.json"
              size="small"
              color="secondary"
              sx={{ textDecoration: 'underline', textUnderlineOffset: '0.2em' }}
            >
              {t('addonRegistration.downloadManifestDraft')}
            </Button>
          </Stack>
          {reading && <Typography role="status">{t('addonRegistration.reading')}</Typography>}
          {fileError && <Alert severity="error">{t('addonRegistration.' + fileError)}</Alert>}
          {manifest && (
            <Stack component="dl" spacing={1} sx={{ m: 0, overflowWrap: 'anywhere' }}>
              {([
                ['name', manifest.name, 'auto'],
                ['id', manifest.id, 'ltr'],
                ['version', manifest.version, 'ltr'],
                ['publisher', manifest.publisher, 'auto'],
                ['sha256', manifest.packageSha256, 'ltr'],
              ] as const).map(([field, value, direction]) => (
                <div key={field}>
                  <Typography component="dt" variant="caption">{t('addonRegistration.' + field)}</Typography>
                  <Typography component="dd" sx={{ m: 0 }}><bdi dir={direction}>{value}</bdi></Typography>
                </div>
              ))}
            </Stack>
          )}
          {zipMatchesManifest === true && <Alert severity="success" role="status">{t('addonZip.hashMatches')}</Alert>}
          {zipMatchesManifest === false && <Alert severity="error">{t('addonZip.hashMismatch')}</Alert>}
          {error && <Alert severity="error">{error}</Alert>}
          {!canRegister && !submitting && <Alert severity="warning">{t('addonRegistration.unavailable')}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose} disabled={submitting}>{t('addonRegistration.cancel')}</Button>
        <Button
          variant="contained"
          disabled={!canSubmit}
          onClick={() => canSubmit && manifest && onRegister(manifest)}
        >
          {t(submitting ? 'addonRegistration.submitting' : 'addonRegistration.confirm')}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
