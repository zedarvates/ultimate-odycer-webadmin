import { useMemo, useRef, useState } from 'react'
import type { ChangeEvent, DragEvent, InputHTMLAttributes } from 'react'
import axios from 'axios'
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  IconButton,
  LinearProgress,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import {
  Cancel as CancelIcon,
  CheckCircle as CheckCircleIcon,
  CloudUpload as CloudUploadIcon,
  ContentCopy as ContentCopyIcon,
  ErrorOutline as ErrorOutlineIcon,
  FolderOpen as FolderOpenIcon,
  Pause as PauseIcon,
  PlayArrow as PlayArrowIcon,
  Public as PublicIcon,
  Refresh as RefreshIcon,
  VerifiedUser as VerifiedUserIcon,
} from '@mui/icons-material'
import { useSnackbar } from 'notistack'
import { apiService } from '../../services/api'
import {
  assertBundleMatchesSession,
  inspectWorldRecipeBundle,
  isSafeWorldIdentifier,
  suggestedWorldIdentifier,
  WorldRecipeBundleError,
} from '../../services/worldRecipeBundle'
import {
  WORLD_RECIPE_RECEIPT_SCHEMA,
  type WorldRecipeBeginResponse,
  type WorldRecipeBundleSelection,
  type WorldRecipePublicationReceipt,
  type WorldRecipeUploadSession,
} from '../../types/worldRecipe'
import SolarManifestIntegrator from './SolarManifestIntegrator'
import SolarSystemPreviewPanel from './SolarSystemPreviewPanel'
import './WorldRecipePublisher.css'

const SAVED_SESSION_KEY = 'ultimate-odycer.world-recipe-upload.v1'
const SAVED_RECEIPT_KEY = 'ultimate-odycer.world-recipe-last-receipt.v1'
const SAVED_RECEIPT_SCHEMA = 'ultimate-odycer.world-recipe-last-receipt.v1'
const WORLD_MAP_RECIPE_SCHEMA = 'ultimate-odycer.world-map-recipe.v2'
const UPLOAD_ID_PATTERN = /^[a-f0-9]{32}$/
const SHA256_PATTERN = /^[a-f0-9]{64}$/i

type PublisherPhase =
  | 'idle'
  | 'validating'
  | 'ready'
  | 'inspecting'
  | 'starting'
  | 'uploading'
  | 'paused'
  | 'finalizing'
  | 'complete'
  | 'error'

interface SavedUploadSession {
  uploadId: string
  contentId: string
  planetId: string
  recipeSha256: string
  savedAt: string
}

interface SavedPublicationReceipt {
  schema: typeof SAVED_RECEIPT_SCHEMA
  receipt: WorldRecipePublicationReceipt
  suggestedMetersPerUnit: number | null
  savedAt: string
}

const directoryInputProps = {
  directory: '',
  webkitdirectory: '',
} as InputHTMLAttributes<HTMLInputElement>

function loadSavedSession(): SavedUploadSession | null {
  try {
    const raw = localStorage.getItem(SAVED_SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<SavedUploadSession>
    if (
      typeof parsed.uploadId !== 'string' ||
      !UPLOAD_ID_PATTERN.test(parsed.uploadId) ||
      typeof parsed.contentId !== 'string' ||
      typeof parsed.recipeSha256 !== 'string'
    ) {
      return null
    }
    return {
      uploadId: parsed.uploadId,
      contentId: parsed.contentId,
      planetId: typeof parsed.planetId === 'string' ? parsed.planetId : '',
      recipeSha256: parsed.recipeSha256,
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : '',
    }
  } catch {
    return null
  }
}

function isStoredPublicationReceipt(value: unknown): value is WorldRecipePublicationReceipt {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Partial<WorldRecipePublicationReceipt>
  const reference = candidate.manifest_reference
  return (
    candidate.schema === WORLD_RECIPE_RECEIPT_SCHEMA &&
    (candidate.status === 'published' || candidate.status === 'already_present') &&
    typeof candidate.content_id === 'string' &&
    isSafeWorldIdentifier(candidate.content_id) &&
    candidate.recipe_schema === WORLD_MAP_RECIPE_SCHEMA &&
    typeof candidate.recipe_sha256 === 'string' &&
    SHA256_PATTERN.test(candidate.recipe_sha256) &&
    typeof candidate.file_count === 'number' &&
    Number.isInteger(candidate.file_count) &&
    candidate.file_count > 0 &&
    typeof candidate.bundle_size_bytes === 'number' &&
    Number.isFinite(candidate.bundle_size_bytes) &&
    candidate.bundle_size_bytes > 0 &&
    Boolean(reference) &&
    reference?.content_id === candidate.content_id &&
    reference.recipe_schema === candidate.recipe_schema &&
    reference.sha256.toLowerCase() === candidate.recipe_sha256.toLowerCase() &&
    (reference.planet_id === undefined || isSafeWorldIdentifier(reference.planet_id))
  )
}

function loadSavedReceipt(): SavedPublicationReceipt | null {
  try {
    const raw = localStorage.getItem(SAVED_RECEIPT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<SavedPublicationReceipt>
    const scale = parsed.suggestedMetersPerUnit
    if (
      parsed.schema !== SAVED_RECEIPT_SCHEMA ||
      !isStoredPublicationReceipt(parsed.receipt) ||
      (scale !== null &&
        (typeof scale !== 'number' || !Number.isFinite(scale) || scale <= 0 || scale > 1e12))
    ) {
      forgetReceipt()
      return null
    }
    return {
      schema: SAVED_RECEIPT_SCHEMA,
      receipt: parsed.receipt,
      suggestedMetersPerUnit: scale,
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : '',
    }
  } catch {
    forgetReceipt()
    return null
  }
}

function saveReceipt(
  receipt: WorldRecipePublicationReceipt,
  suggestedMetersPerUnit: number | null,
): boolean {
  const saved: SavedPublicationReceipt = {
    schema: SAVED_RECEIPT_SCHEMA,
    receipt,
    suggestedMetersPerUnit,
    savedAt: new Date().toISOString(),
  }
  try {
    localStorage.setItem(SAVED_RECEIPT_KEY, JSON.stringify(saved))
    return true
  } catch {
    return false
  }
}

function forgetReceipt() {
  try {
    localStorage.removeItem(SAVED_RECEIPT_KEY)
  } catch {
    // Publication remains valid even if browser storage is unavailable.
  }
}

function formatBytes(value: number): string {
  if (value < 1024) return `${value} o`
  const units = ['Kio', 'Mio', 'Gio']
  let amount = value / 1024
  let unit = units[0]
  for (let index = 1; index < units.length && amount >= 1024; index += 1) {
    amount /= 1024
    unit = units[index]
  }
  return `${amount >= 10 ? amount.toFixed(0) : amount.toFixed(1)} ${unit}`
}

function slugWorldName(name: string): string {
  return (
    name
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'world'
  )
}

function isPublicationReceipt(
  response: WorldRecipeBeginResponse,
): response is WorldRecipePublicationReceipt {
  return response.schema === WORLD_RECIPE_RECEIPT_SCHEMA
}

function errorMessages(error: unknown): string[] {
  if (error instanceof WorldRecipeBundleError) return error.issues
  if (axios.isAxiosError(error)) {
    const data = error.response?.data
    if (typeof data === 'string' && data.trim()) return [data]
    if (typeof data === 'object' && data !== null) {
      const candidate = data as { error?: unknown; message?: unknown }
      if (typeof candidate.error === 'string') return [candidate.error]
      if (typeof candidate.message === 'string') return [candidate.message]
    }
    if (error.code === 'ECONNABORTED') return ['Le serveur n’a pas répondu avant la limite de temps. La session peut être reprise.']
    if (error.message) return [error.message]
  }
  if (error instanceof Error) return [error.message]
  return ['Une erreur inconnue a interrompu la publication.']
}

function phaseLabel(phase: PublisherPhase): string {
  const labels: Record<PublisherPhase, string> = {
    idle: 'En attente du bundle',
    validating: 'Inspection locale',
    ready: 'Prêt à transmettre',
    inspecting: 'Lecture de la session',
    starting: 'Ouverture de session',
    uploading: 'Transmission orbitale',
    paused: 'Transmission en pause',
    finalizing: 'Vérification serveur',
    complete: 'Contenu publié',
    error: 'Intervention requise',
  }
  return labels[phase]
}

export default function WorldRecipePublisher() {
  const { enqueueSnackbar } = useSnackbar()
  const savedSession = useMemo(loadSavedSession, [])
  const savedReceipt = useMemo(loadSavedReceipt, [])
  const fileInputRef = useRef<HTMLInputElement>(null)
  const directoryInputRef = useRef<HTMLInputElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const pauseRequestedRef = useRef(false)
  const cancelRequestedRef = useRef(false)

  const [phase, setPhase] = useState<PublisherPhase>(savedReceipt ? 'complete' : 'idle')
  const [selection, setSelection] = useState<WorldRecipeBundleSelection | null>(null)
  const [contentId, setContentId] = useState(savedSession?.contentId ?? '')
  const [planetId, setPlanetId] = useState(savedSession?.planetId ?? '')
  const [resumeId, setResumeId] = useState(savedSession?.uploadId ?? '')
  const [uploadId, setUploadId] = useState<string | null>(null)
  const [session, setSession] = useState<WorldRecipeUploadSession | null>(null)
  const [receipt, setReceipt] = useState<WorldRecipePublicationReceipt | null>(
    savedReceipt?.receipt ?? null,
  )
  const [receiptMetersPerUnit, setReceiptMetersPerUnit] = useState<number | null>(
    savedReceipt?.suggestedMetersPerUnit ?? null,
  )
  const [issues, setIssues] = useState<string[]>([])
  const [dragActive, setDragActive] = useState(false)

  const busy = ['validating', 'inspecting', 'starting', 'uploading', 'finalizing'].includes(phase)
  const totalDeclared = session?.files.reduce((sum, file) => sum + file.size_bytes, 0) ?? 0
  const totalReceived =
    session?.files.reduce((sum, file) => sum + Math.min(file.received_bytes ?? 0, file.size_bytes), 0) ?? 0
  const overallProgress = totalDeclared > 0 ? (totalReceived / totalDeclared) * 100 : 0

  function acceptPublicationReceipt(publicationReceipt: WorldRecipePublicationReceipt) {
    const metersPerUnit = selection?.recipe.world.runtime_scale.meters_per_unit ?? null
    setReceipt(publicationReceipt)
    setReceiptMetersPerUnit(metersPerUnit)
    if (!saveReceipt(publicationReceipt, metersPerUnit)) {
      enqueueSnackbar('Le reçu est valide, mais le navigateur ne pourra pas le restaurer après rechargement.', {
        variant: 'warning',
      })
    }
  }

  function prepareAnotherPlanet() {
    forgetReceipt()
    setReceipt(null)
    setReceiptMetersPerUnit(null)
    setSelection(null)
    setContentId('')
    setPlanetId('')
    setUploadId(null)
    setSession(null)
    setIssues([])
    setPhase('idle')
  }

  function rememberSession(remote: WorldRecipeUploadSession) {
    const saved: SavedUploadSession = {
      uploadId: remote.upload_id,
      contentId: remote.content_id,
      planetId: planetId.trim(),
      recipeSha256: remote.recipe_sha256,
      savedAt: new Date().toISOString(),
    }
    localStorage.setItem(SAVED_SESSION_KEY, JSON.stringify(saved))
  }

  function forgetSession() {
    localStorage.removeItem(SAVED_SESSION_KEY)
  }

  function showError(error: unknown) {
    const nextIssues = errorMessages(error)
    setIssues(nextIssues)
    setPhase('error')
    enqueueSnackbar(nextIssues[0], { variant: 'error' })
  }

  function patchFileProgress(fileName: string, receivedBytes: number) {
    setSession((current) => {
      if (!current) return current
      return {
        ...current,
        files: current.files.map((file) =>
          file.file === fileName
            ? {
                ...file,
                received_bytes: Math.min(receivedBytes, file.size_bytes),
                complete: receivedBytes >= file.size_bytes,
              }
            : file,
        ),
      }
    })
  }

  async function prepareFiles(files: File[]) {
    if (files.length === 0) return
    setPhase('validating')
    setIssues([])
    try {
      const inspected = await inspectWorldRecipeBundle(files)
      if (session) assertBundleMatchesSession(inspected, session)
      setSelection(inspected)
      if (!contentId.trim()) {
        setContentId(suggestedWorldIdentifier(inspected.recipe.world.name, inspected.recipeSha256))
      }
      if (!planetId.trim()) setPlanetId(slugWorldName(inspected.recipe.world.name))
      if (receipt) {
        forgetReceipt()
        setReceipt(null)
        setReceiptMetersPerUnit(null)
        setUploadId(null)
        setSession(null)
      }
      setPhase(session ? 'paused' : 'ready')
      if (inspected.ignoredFileCount > 0) {
        enqueueSnackbar(`${inspected.ignoredFileCount} fichier(s) non déclaré(s) seront ignorés.`, {
          variant: 'info',
        })
      } else {
        enqueueSnackbar('Bundle reconnu et prêt pour la publication.', { variant: 'success' })
      }
    } catch (error) {
      showError(error)
    }
  }

  async function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    await prepareFiles(files)
  }

  async function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setDragActive(false)
    if (busy) return
    await prepareFiles(Array.from(event.dataTransfer.files))
  }

  function validatePublicationIdentifiers(): boolean {
    const normalizedContentId = contentId.trim()
    const normalizedPlanetId = planetId.trim()
    const nextIssues: string[] = []
    if (!normalizedContentId || !isSafeWorldIdentifier(normalizedContentId)) {
      nextIssues.push('content_id accepte uniquement lettres ASCII, chiffres, tiret et souligné.')
    }
    if (normalizedPlanetId && !isSafeWorldIdentifier(normalizedPlanetId)) {
      nextIssues.push('planet_id accepte uniquement lettres ASCII, chiffres, tiret et souligné.')
    }
    if (nextIssues.length > 0) {
      setIssues(nextIssues)
      setPhase('error')
      return false
    }
    return true
  }

  async function transfer(remote: WorldRecipeUploadSession) {
    if (!selection) {
      showError(new Error('Resélectionnez le bundle exact avant de reprendre l’envoi.'))
      return
    }

    pauseRequestedRef.current = false
    cancelRequestedRef.current = false
    const controller = new AbortController()
    abortRef.current = controller
    setIssues([])
    setPhase('uploading')

    try {
      let canonical = await apiService.getWorldRecipeUploadStatus(remote.upload_id)
      assertBundleMatchesSession(selection, canonical)
      setSession(canonical)
      rememberSession(canonical)

      for (const asset of selection.assets) {
        if (pauseRequestedRef.current) throw new DOMException('Publication paused', 'AbortError')
        const remoteFile = canonical.files.find((file) => file.file === asset.file.name)
        if (!remoteFile) throw new Error(`${asset.file.name} est absent de la session serveur.`)
        let offset = remoteFile.received_bytes ?? 0

        while (offset < asset.file.size) {
          if (pauseRequestedRef.current) throw new DOMException('Publication paused', 'AbortError')
          const end = Math.min(offset + canonical.max_chunk_bytes, asset.file.size)
          const chunkStart = offset
          const chunk = asset.file.slice(chunkStart, end)
          const accepted = await apiService.uploadWorldRecipeChunk(
            canonical.upload_id,
            asset.file.name,
            chunkStart,
            chunk,
            controller.signal,
            (event) => patchFileProgress(asset.file.name, chunkStart + event.loaded),
          )
          offset = accepted.received_bytes
          patchFileProgress(asset.file.name, offset)
        }

        canonical = await apiService.getWorldRecipeUploadStatus(canonical.upload_id)
        assertBundleMatchesSession(selection, canonical)
        setSession(canonical)
      }

      canonical = await apiService.getWorldRecipeUploadStatus(canonical.upload_id)
      assertBundleMatchesSession(selection, canonical)
      setSession(canonical)
      if (canonical.status !== 'ready_to_finalize') {
        throw new Error('Le serveur indique que le bundle est encore incomplet.')
      }

      setPhase('finalizing')
      const publicationReceipt = await apiService.finalizeWorldRecipeUpload(canonical.upload_id)
      acceptPublicationReceipt(publicationReceipt)
      setSession(null)
      setUploadId(null)
      setResumeId('')
      setPhase('complete')
      forgetSession()
      enqueueSnackbar(
        publicationReceipt.status === 'already_present'
          ? 'Le même contenu était déjà publié.'
          : 'Planète publiée et vérifiée par le serveur.',
        { variant: 'success' },
      )
    } catch (error) {
      if (cancelRequestedRef.current) {
        return
      }
      if (pauseRequestedRef.current || axios.isCancel(error) || (error instanceof DOMException && error.name === 'AbortError')) {
        setPhase('paused')
        setIssues([])
        enqueueSnackbar('Transmission mise en pause. L’offset serveur sera relu à la reprise.', {
          variant: 'info',
        })
      } else {
        showError(error)
      }
    } finally {
      abortRef.current = null
    }
  }

  async function beginPublication() {
    if (!selection) {
      showError(new Error('Sélectionnez d’abord world_recipe.json et tous ses assets.'))
      return
    }
    if (!validatePublicationIdentifiers()) return

    setIssues([])
    forgetReceipt()
    setReceipt(null)
    setReceiptMetersPerUnit(null)
    setPhase('starting')
    try {
      const response = await apiService.beginWorldRecipeUpload(
        contentId.trim(),
        planetId.trim() || null,
        selection.recipeFile,
      )
      if (isPublicationReceipt(response)) {
        acceptPublicationReceipt(response)
        setPhase('complete')
        forgetSession()
        enqueueSnackbar('Ce contenu immuable est déjà présent et valide.', { variant: 'success' })
        return
      }

      assertBundleMatchesSession(selection, response)
      setUploadId(response.upload_id)
      setResumeId(response.upload_id)
      setSession(response)
      rememberSession(response)
      await transfer(response)
    } catch (error) {
      showError(error)
    }
  }

  async function inspectSession() {
    const normalizedId = resumeId.trim().toLowerCase()
    if (!UPLOAD_ID_PATTERN.test(normalizedId)) {
      showError(new Error('Un upload_id valide contient exactement 32 caractères hexadécimaux.'))
      return
    }

    setPhase('inspecting')
    setIssues([])
    try {
      const remote = await apiService.getWorldRecipeUploadStatus(normalizedId)
      if (selection) assertBundleMatchesSession(selection, remote)
      setUploadId(remote.upload_id)
      setSession(remote)
      setContentId(remote.content_id)
      rememberSession(remote)
      setPhase('paused')
      enqueueSnackbar(
        selection
          ? 'Session retrouvée. Le bundle correspond et peut reprendre.'
          : 'Session retrouvée. Resélectionnez maintenant le bundle exact.',
        { variant: 'success' },
      )
    } catch (error) {
      showError(error)
    }
  }

  async function resumePublication() {
    if (!uploadId) {
      await inspectSession()
      return
    }
    try {
      const remote = await apiService.getWorldRecipeUploadStatus(uploadId)
      if (!selection) {
        setSession(remote)
        showError(new Error('Resélectionnez le bundle exact avant de reprendre l’envoi.'))
        return
      }
      assertBundleMatchesSession(selection, remote)
      setSession(remote)
      await transfer(remote)
    } catch (error) {
      showError(error)
    }
  }

  function pausePublication() {
    pauseRequestedRef.current = true
    abortRef.current?.abort()
    setPhase('paused')
  }

  async function cancelPublication() {
    const currentUploadId = uploadId ?? (UPLOAD_ID_PATTERN.test(resumeId.trim()) ? resumeId.trim() : null)
    if (!currentUploadId) return
    if (!window.confirm('Annuler cette session et supprimer tous ses blocs temporaires du serveur ?')) return

    pauseRequestedRef.current = true
    cancelRequestedRef.current = true
    abortRef.current?.abort()
    setIssues([])
    try {
      await apiService.cancelWorldRecipeUpload(currentUploadId)
      setUploadId(null)
      setSession(null)
      setResumeId('')
      setPhase(selection ? 'ready' : 'idle')
      forgetSession()
      enqueueSnackbar('Session annulée et fichiers temporaires supprimés.', { variant: 'success' })
    } catch (error) {
      showError(error)
    }
  }

  async function copyManifestReference() {
    if (!receipt) return
    try {
      await navigator.clipboard.writeText(JSON.stringify(receipt.manifest_reference, null, 2))
      enqueueSnackbar('Référence de manifeste copiée.', { variant: 'success' })
    } catch {
      enqueueSnackbar('Impossible d’accéder au presse-papiers.', { variant: 'error' })
    }
  }

  return (
    <Box className="atlas-publisher">
      <Box className="atlas-grid" aria-hidden="true" />
      <Box className="atlas-orbit" aria-hidden="true">
        <span className="atlas-orbit__ring atlas-orbit__ring--outer" />
        <span className="atlas-orbit__ring atlas-orbit__ring--inner" />
        <span className="atlas-orbit__planet" />
      </Box>

      <Box component="header" className="atlas-header">
        <Box>
          <Typography className="atlas-kicker">ATLAS RELAY · WORLD RECIPE V2</Typography>
          <Typography component="h1" className="atlas-title">
            Publication planétaire
          </Typography>
          <Typography className="atlas-subtitle">
            Des bitmaps auteur au contenu immuable consommé par le système solaire.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} alignItems="center" className="atlas-status-rail">
          <span className={`atlas-status-light atlas-status-light--${phase}`} />
          <Box>
            <Typography className="atlas-status-label">ÉTAT DU RELAIS</Typography>
            <Typography className="atlas-status-value">{phaseLabel(phase)}</Typography>
          </Box>
        </Stack>
      </Box>

      <Box className="atlas-workspace">
        <Box component="section" className="atlas-panel atlas-panel--source" aria-labelledby="source-title">
          <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={2}>
            <Box>
              <Typography className="atlas-section-index">01 / SOURCE</Typography>
              <Typography component="h2" id="source-title" className="atlas-section-title">
                Bundle BasicMapCreator
              </Typography>
            </Box>
            <FolderOpenIcon className="atlas-section-icon" />
          </Stack>

          <Box
            className={`atlas-dropzone${dragActive ? ' atlas-dropzone--active' : ''}`}
            role="button"
            tabIndex={busy ? -1 : 0}
            aria-disabled={busy}
            onClick={() => !busy && fileInputRef.current?.click()}
            onKeyDown={(event) => {
              if (!busy && (event.key === 'Enter' || event.key === ' ')) {
                event.preventDefault()
                fileInputRef.current?.click()
              }
            }}
            onDragEnter={(event) => {
              event.preventDefault()
              if (!busy) setDragActive(true)
            }}
            onDragOver={(event) => event.preventDefault()}
            onDragLeave={() => setDragActive(false)}
            onDrop={onDrop}
          >
            <CloudUploadIcon className="atlas-dropzone__icon" />
            <Typography className="atlas-dropzone__title">
              Déposez la recette et ses cartes
            </Typography>
            <Typography className="atlas-dropzone__copy">
              world_recipe.json + height R16 + albédo PNG + index de biomes PNG
            </Typography>
            <Button
              variant="outlined"
              size="small"
              disabled={busy}
              onClick={(event) => {
                event.stopPropagation()
                directoryInputRef.current?.click()
              }}
              startIcon={<FolderOpenIcon />}
            >
              Choisir le dossier complet
            </Button>
          </Box>
          <input ref={fileInputRef} hidden type="file" multiple onChange={onFileChange} />
          <input
            ref={directoryInputRef}
            hidden
            type="file"
            multiple
            onChange={onFileChange}
            {...directoryInputProps}
          />

          {selection && (
            <Box className="atlas-bundle-card">
              <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
                <Box>
                  <Typography className="atlas-micro-label">MONDE RECONNU</Typography>
                  <Typography className="atlas-bundle-name">{selection.recipe.world.name}</Typography>
                </Box>
                <Chip
                  size="small"
                  label={selection.recipe.world.kind === 'mega_planet' ? 'MÉGA PLANÈTE' : 'PLANÈTE'}
                  className="atlas-kind-chip"
                />
              </Stack>
              <Divider className="atlas-divider" />
              <Box className="atlas-metric-grid">
                <Box>
                  <Typography className="atlas-micro-label">CARTE</Typography>
                  <Typography className="atlas-metric-value">
                    {selection.recipe.quality.dimensions.width} × {selection.recipe.quality.dimensions.height}
                  </Typography>
                </Box>
                <Box>
                  <Typography className="atlas-micro-label">SORTIES</Typography>
                  <Typography className="atlas-metric-value">{selection.assets.length}</Typography>
                </Box>
                <Box>
                  <Typography className="atlas-micro-label">BUNDLE</Typography>
                  <Typography className="atlas-metric-value">{formatBytes(selection.totalSizeBytes)}</Typography>
                </Box>
              </Box>
              <Typography className="atlas-hash">SHA recette · {selection.recipeSha256}</Typography>
            </Box>
          )}

          <Stack spacing={2} className="atlas-identifiers">
            <TextField
              label="content_id immuable"
              value={contentId}
              disabled={busy || Boolean(uploadId)}
              onChange={(event) => setContentId(event.target.value)}
              error={Boolean(contentId) && !isSafeWorldIdentifier(contentId)}
              helperText="Nouvel identifiant pour chaque version d’octets. Aucun chemin serveur."
              fullWidth
            />
            <TextField
              label="planet_id (facultatif)"
              value={planetId}
              disabled={busy || Boolean(uploadId)}
              onChange={(event) => setPlanetId(event.target.value)}
              error={Boolean(planetId) && !isSafeWorldIdentifier(planetId)}
              helperText="Ajouté au reçu pour le manifeste du système solaire."
              fullWidth
            />
          </Stack>

          {!uploadId && !receipt && (
            <Button
              className="atlas-primary-action"
              variant="contained"
              size="large"
              fullWidth
              disabled={!selection || busy}
              onClick={beginPublication}
              startIcon={phase === 'starting' ? <CircularProgress size={18} /> : <CloudUploadIcon />}
            >
              Ouvrir la session et publier
            </Button>
          )}
        </Box>

        <Box component="section" className="atlas-panel atlas-panel--relay" aria-labelledby="relay-title">
          <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={2}>
            <Box>
              <Typography className="atlas-section-index">02 / RELAIS</Typography>
              <Typography component="h2" id="relay-title" className="atlas-section-title">
                Transmission vérifiable
              </Typography>
            </Box>
            <VerifiedUserIcon className="atlas-section-icon" />
          </Stack>

          <Box className="atlas-stage-line" aria-label="Étapes de publication">
            {['Recette', 'Assets', 'Contrôle', 'Activation'].map((label, index) => {
              const activeIndex = receipt ? 4 : phase === 'finalizing' ? 3 : session ? 2 : selection ? 1 : 0
              return (
                <Box key={label} className={`atlas-stage${index < activeIndex ? ' atlas-stage--done' : ''}`}>
                  <span>{String(index + 1).padStart(2, '0')}</span>
                  <Typography>{label}</Typography>
                </Box>
              )
            })}
          </Box>

          {session ? (
            <Box className="atlas-progress-zone">
              <Stack direction="row" justifyContent="space-between" alignItems="flex-end" spacing={2}>
                <Box>
                  <Typography className="atlas-micro-label">PROGRESSION GLOBALE</Typography>
                  <Typography className="atlas-progress-number">{Math.round(overallProgress)}%</Typography>
                </Box>
                <Typography className="atlas-progress-bytes">
                  {formatBytes(totalReceived)} / {formatBytes(totalDeclared)}
                </Typography>
              </Stack>
              <LinearProgress variant="determinate" value={overallProgress} className="atlas-global-progress" />

              <Stack spacing={1.5} className="atlas-file-list">
                {session.files.map((file) => {
                  const received = Math.min(file.received_bytes ?? 0, file.size_bytes)
                  const progress = file.size_bytes > 0 ? (received / file.size_bytes) * 100 : 0
                  return (
                    <Box key={file.file} className="atlas-file-row">
                      <Stack direction="row" justifyContent="space-between" spacing={1}>
                        <Typography className="atlas-file-name">{file.file}</Typography>
                        <Typography className="atlas-file-bytes">
                          {formatBytes(received)} / {formatBytes(file.size_bytes)}
                        </Typography>
                      </Stack>
                      <LinearProgress variant="determinate" value={progress} className="atlas-file-progress" />
                    </Box>
                  )
                })}
              </Stack>

              <Box className="atlas-session-id">
                <Box>
                  <Typography className="atlas-micro-label">UPLOAD_ID OPAQUE</Typography>
                  <Typography>{session.upload_id}</Typography>
                </Box>
                <Tooltip title="Copier l’identifiant">
                  <IconButton
                    size="small"
                    aria-label="Copier l’identifiant de session"
                    onClick={() => navigator.clipboard.writeText(session.upload_id)}
                  >
                    <ContentCopyIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Box>

              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                {phase === 'uploading' ? (
                  <Button variant="outlined" startIcon={<PauseIcon />} onClick={pausePublication}>
                    Mettre en pause
                  </Button>
                ) : (
                  <Button
                    variant="contained"
                    startIcon={<PlayArrowIcon />}
                    disabled={!selection || busy}
                    onClick={resumePublication}
                  >
                    Reprendre depuis le serveur
                  </Button>
                )}
                <Button
                  color="error"
                  variant="text"
                  startIcon={<CancelIcon />}
                  disabled={phase === 'finalizing'}
                  onClick={cancelPublication}
                >
                  Annuler la session
                </Button>
              </Stack>
            </Box>
          ) : receipt ? (
            <Box className="atlas-receipt">
              <CheckCircleIcon className="atlas-receipt__icon" />
              <Typography className="atlas-micro-label">REÇU SERVEUR</Typography>
              <Typography component="h3" className="atlas-receipt__title">
                {receipt.status === 'published' ? 'Activation atomique réussie' : 'Contenu déjà vérifié'}
              </Typography>
              <Typography className="atlas-receipt__copy">
                {receipt.file_count} fichiers · {formatBytes(receipt.bundle_size_bytes)} · aucun remplacement silencieux
              </Typography>
              <Box component="pre" className="atlas-manifest-reference">
                {JSON.stringify(receipt.manifest_reference, null, 2)}
              </Box>
              {!selection && (
                <Alert severity="info" className="atlas-restored-receipt">
                  Dernier reçu vérifié restauré depuis cet appareil. Son bundle reste autoritaire côté serveur.
                </Alert>
              )}
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25}>
                <Button variant="outlined" startIcon={<ContentCopyIcon />} onClick={copyManifestReference}>
                  Copier pour le manifeste solaire
                </Button>
                <Button variant="outlined" startIcon={<FolderOpenIcon />} onClick={prepareAnotherPlanet}>
                  Préparer une autre planète
                </Button>
              </Stack>
              <SolarSystemPreviewPanel
                receipt={receipt}
                suggestedMetersPerUnit={
                  selection?.recipe.world.runtime_scale.meters_per_unit ?? receiptMetersPerUnit
                }
              />
              <SolarManifestIntegrator
                receipt={receipt}
                suggestedMetersPerUnit={
                  selection?.recipe.world.runtime_scale.meters_per_unit ?? receiptMetersPerUnit
                }
              />
            </Box>
          ) : (
            <Box className="atlas-empty-relay">
              <PublicIcon />
              <Typography component="h3">Aucun transfert actif</Typography>
              <Typography>
                Le serveur attribuera un identifiant opaque et suivra l’offset reçu de chaque carte.
              </Typography>
            </Box>
          )}

          <Divider className="atlas-divider" />

          <Box className="atlas-resume-block">
            <Typography className="atlas-micro-label">REPRENDRE APRÈS RECHARGEMENT</Typography>
            <Typography className="atlas-resume-copy">
              Retrouvez d’abord la session, puis resélectionnez le même dossier. La recette est comparée au SHA-256 serveur avant tout nouvel octet.
            </Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
              <TextField
                size="small"
                label="upload_id"
                value={resumeId}
                disabled={busy}
                onChange={(event) => setResumeId(event.target.value)}
                fullWidth
              />
              <Button
                variant="outlined"
                startIcon={phase === 'inspecting' ? <CircularProgress size={16} /> : <RefreshIcon />}
                disabled={busy || !resumeId.trim()}
                onClick={inspectSession}
              >
                Inspecter
              </Button>
            </Stack>
            {savedSession?.savedAt && (
              <Typography className="atlas-saved-at">Session mémorisée localement · {savedSession.savedAt}</Typography>
            )}
          </Box>

          <Alert severity="info" icon={<VerifiedUserIcon />} className="atlas-trust-alert">
            Le navigateur précontrôle les dimensions. Le serveur reste l’autorité pour SHA-256, PNG/R16, quotas, collision immuable et activation finale.
          </Alert>

          {issues.length > 0 && (
            <Alert severity="error" icon={<ErrorOutlineIcon />} className="atlas-issues">
              <Typography component="div" className="atlas-issues__title">
                Publication bloquée
              </Typography>
              <Box component="ul">
                {issues.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </Box>
            </Alert>
          )}
        </Box>
      </Box>
    </Box>
  )
}
