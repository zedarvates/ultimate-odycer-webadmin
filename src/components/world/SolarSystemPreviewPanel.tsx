import { useMemo, useState } from 'react'
import axios from 'axios'
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  FormControlLabel,
  IconButton,
  Stack,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import {
  AddCircleOutline as AddCircleOutlineIcon,
  CompareArrows as CompareArrowsIcon,
  DeleteOutline as DeleteOutlineIcon,
  Download as DownloadIcon,
  Save as SaveIcon,
  TravelExplore as TravelExploreIcon,
} from '@mui/icons-material'
import { useSnackbar } from 'notistack'
import {
  analyzeSolarSystemPreview,
  buildSolarSystemPreviewRequest,
  buildSolarSystemPersistRequest,
  incrementCanonicalSeedU64,
  loadSolarPreviewLibrary,
  persistSolarSystemV2,
  previewSolarSystemV2,
  removeSolarPreviewLibraryEntry,
  saveSolarPreviewLibrary,
  solarPreviewDownloadName,
  toSolarPreviewComparisonRow,
  upsertSolarPreviewLibraryEntry,
} from '../../services/solarSystemManifest'
import type {
  SolarPreviewComparisonRow,
  SolarPreviewLibrary,
  SolarSystemPreviewResponse,
  SolarSystemPersistReceipt,
  SolarSystemPreviewRequest,
} from '../../types/solarSystemManifest'
import type { WorldRecipePublicationReceipt } from '../../types/worldRecipe'

interface SolarSystemPreviewPanelProps {
  receipt: WorldRecipePublicationReceipt
  suggestedMetersPerUnit: number | null
}

function apiErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data
    if (typeof data === 'object' && data !== null && 'error' in data && typeof data.error === 'string') {
      return data.error
    }
    if (error.response?.status === 409) return 'Un recu publie est manquant ou invalide. Republiez le bundle avant de previsualiser.'
    if (error.message) return error.message
  }
  return error instanceof Error ? error.message : 'Impossible de previsualiser le systeme solaire.'
}

function downloadExactManifest(preview: SolarSystemPreviewResponse) {
  const blob = new Blob([preview.manifest_json], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = solarPreviewDownloadName(preview)
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

export default function SolarSystemPreviewPanel({
  receipt,
  suggestedMetersPerUnit,
}: SolarSystemPreviewPanelProps) {
  const { enqueueSnackbar } = useSnackbar()
  const [library, setLibrary] = useState<SolarPreviewLibrary>(() => loadSolarPreviewLibrary())
  const [name, setName] = useState('Preview Atlas')
  const [systemId, setSystemId] = useState('preview-atlas')
  const [seed, setSeed] = useState('18446744073709551615')
  const [scaleInput, setScaleInput] = useState(
    suggestedMetersPerUnit === null ? '10000000' : String(suggestedMetersPerUnit),
  )
  const [previewing, setPreviewing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [latest, setLatest] = useState<SolarSystemPreviewResponse | null>(null)
  const [comparisons, setComparisons] = useState<SolarPreviewComparisonRow[]>([])
  const [latestRequest, setLatestRequest] = useState<SolarSystemPreviewRequest | null>(null)
  const [confirmPersist, setConfirmPersist] = useState(false)
  const [persisting, setPersisting] = useState(false)
  const [receiptPersist, setReceiptPersist] = useState<SolarSystemPersistReceipt | null>(null)

  const currentReference = receipt.manifest_reference.planet_id
    ? { ...receipt.manifest_reference, planet_id: receipt.manifest_reference.planet_id }
    : null

  const proposedScale = useMemo(() => {
    const parsed = Number(scaleInput)
    return Number.isFinite(parsed) ? parsed : null
  }, [scaleInput])

  const readiness = useMemo(
    () => analyzeSolarSystemPreview(library.entries, proposedScale, name, seed, systemId || undefined),
    [library.entries, name, proposedScale, seed, systemId],
  )

  function persistLibrary(next: SolarPreviewLibrary) {
    setLibrary(next)
    if (!saveSolarPreviewLibrary(next)) {
      setError('Le navigateur n a pas pu conserver la bibliotheque locale de previsualisation.')
    }
  }

  function addCurrentReceipt() {
    if (!currentReference) return
    persistLibrary(upsertSolarPreviewLibraryEntry(library, currentReference))
    setError(null)
    enqueueSnackbar(`Recu ${currentReference.planet_id} ajoute a la previsualisation locale.`, { variant: 'info' })
  }

  async function runPreview() {
    const request = buildSolarSystemPreviewRequest(
      name,
      seed,
      library.entries,
      proposedScale ?? Number.NaN,
      systemId || undefined,
    )
    if (!request) return
    setPreviewing(true)
    setError(null)
    try {
      const preview = await previewSolarSystemV2(request)
      setLatest(preview)
      setLatestRequest(request)
      setConfirmPersist(false)
      setReceiptPersist(null)
      setComparisons((current) => {
        const row = toSolarPreviewComparisonRow(preview)
        return [row, ...current.filter((item) => item.seed_u64 !== row.seed_u64)].slice(0, 4)
      })
      enqueueSnackbar(`Previsualisation ${preview.seed_u64} prete, non persistee.`, { variant: 'success' })
    } catch (requestError) {
      const message = apiErrorMessage(requestError)
      setError(message)
      enqueueSnackbar(message, { variant: 'error' })
    } finally {
      setPreviewing(false)
    }
  }

  async function runPersist() {
    if (!latest || !latestRequest) return
    const request = buildSolarSystemPersistRequest(latestRequest, latest.descriptor_sha256, confirmPersist)
    if (!request) return
    setPersisting(true)
    setError(null)
    try {
      const persisted = await persistSolarSystemV2(request)
      setReceiptPersist(persisted)
      enqueueSnackbar(`Systeme ${persisted.system_id} persiste v${persisted.version}, SHA identique.`, {
        variant: 'success',
      })
    } catch (requestError) {
      const message = apiErrorMessage(requestError)
      setError(message)
      enqueueSnackbar(message, { variant: 'error' })
    } finally {
      setPersisting(false)
    }
  }

  return (
    <Box className="atlas-manifest-linker atlas-solar-preview">
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={2}>
        <Box>
          <Typography className="atlas-section-index">04 / PREVISUALISATION</Typography>
          <Typography component="h4" className="atlas-manifest-linker__title">
            Comparer des seeds sans ecrire
          </Typography>
          <Typography className="atlas-manifest-linker__intro">
            Composez 6 a 10 recus publies, comparez les orbites, puis telechargez le manifeste exact.
            L activation persistante reste une action separee plus bas.
          </Typography>
        </Box>
        <TravelExploreIcon className="atlas-manifest-linker__icon" />
      </Stack>

      <Box className="atlas-receipt-intake">
        <Box>
          <Typography className="atlas-micro-label">RECU COURANT</Typography>
          <Typography className="atlas-receipt-intake__planet">
            {currentReference?.planet_id ?? 'planet_id absent'}
          </Typography>
          <Typography className="atlas-receipt-intake__content">
            {receipt.content_id} · {receipt.recipe_sha256.slice(0, 12)}…
          </Typography>
        </Box>
        <Button
          variant="outlined"
          startIcon={<AddCircleOutlineIcon />}
          onClick={addCurrentReceipt}
          disabled={!currentReference || previewing}
        >
          Ajouter a la previsualisation
        </Button>
      </Box>

      {library.entries.length > 0 && (
        <Box className="atlas-draft-ledger">
          <Typography className="atlas-micro-label">LOT LOCAL A PREVISUALISER</Typography>
          {library.entries.map((reference, index) => (
            <Box key={reference.planet_id} className="atlas-draft-ledger__item">
              <span className="atlas-draft-ledger__index">{String(index + 1).padStart(2, '0')}</span>
              <Box className="atlas-draft-ledger__identity">
                <Typography>{reference.planet_id}</Typography>
                <Typography>{reference.content_id}</Typography>
              </Box>
              <Typography className="atlas-draft-ledger__sha">{reference.sha256.slice(0, 12)}…</Typography>
              <Tooltip title={`Retirer ${reference.planet_id}`}>
                <IconButton
                  size="small"
                  onClick={() => persistLibrary(removeSolarPreviewLibraryEntry(library, reference.planet_id))}
                  disabled={previewing}
                >
                  <DeleteOutlineIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </Box>
          ))}
        </Box>
      )}

      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.25}>
        <TextField size="small" fullWidth label="Nom du systeme" value={name} onChange={(event) => setName(event.target.value)} />
        <TextField size="small" fullWidth label="Identifiant optionnel" value={systemId} onChange={(event) => setSystemId(event.target.value)} />
      </Stack>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.25}>
        <TextField
          size="small"
          fullWidth
          label="Seed u64 canonique"
          value={seed}
          onChange={(event) => setSeed(event.target.value)}
          helperText="Chaine decimale exacte, y compris 18446744073709551615."
        />
        <TextField
          size="small"
          fullWidth
          label="Echelle · metres par unite"
          value={scaleInput}
          onChange={(event) => setScaleInput(event.target.value)}
        />
      </Stack>

      {readiness.issues.length > 0 && (
        <Alert severity="warning" className="atlas-manifest-warning">
          {readiness.issues.map((issue) => (
            <Typography key={issue}>• {issue}</Typography>
          ))}
        </Alert>
      )}

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25}>
        <Button
          fullWidth
          variant="contained"
          startIcon={previewing ? <CircularProgress size={17} /> : <CompareArrowsIcon />}
          disabled={!readiness.canPreview || previewing}
          onClick={() => void runPreview()}
          className="atlas-link-action"
        >
          Previsualiser {readiness.planetCount} planete(s)
        </Button>
        <Button
          fullWidth
          variant="outlined"
          disabled={!incrementCanonicalSeedU64(seed) || previewing}
          onClick={() => {
            const next = incrementCanonicalSeedU64(seed)
            if (next) setSeed(next)
          }}
        >
          Seed suivant
        </Button>
      </Stack>

      {latest && (
        <Box className="atlas-manifest-contract">
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Box>
              <Typography className="atlas-micro-label">MANIFESTE NON PERSISTE</Typography>
              <Typography className="atlas-manifest-contract__name">
                seed {latest.seed_u64} <span>{latest.descriptor_sha256.slice(0, 16)}</span>
              </Typography>
            </Box>
            <Chip size="small" label="persisted=false" className="atlas-draft-count-chip" />
          </Stack>
          <Box className="atlas-orbit-coverage">
            {[
              ['hot', latest.metrics.interior_hot],
              ['chevauche', latest.metrics.overlaps],
              ['contenu', latest.metrics.contained],
              ['froid', latest.metrics.exterior_cold],
            ].map(([label, count]) => (
              <Box key={String(label)} className="atlas-orbit-coverage__item atlas-orbit-coverage__item--draft">
                <span className="atlas-orbit-coverage__dot" />
                <Box>
                  <Typography>{count}</Typography>
                  <Typography>{label}</Typography>
                </Box>
              </Box>
            ))}
          </Box>
          <Typography className="atlas-receipt-intake__content">
            Marge radiale minimale {latest.metrics.min_radial_clearance_ratio.toFixed(3)} · {latest.metrics.planet_count} orbites · climat {latest.metrics.climate_consistent}/{latest.metrics.climate_mismatch}/{latest.metrics.climate_unresolved}
          </Typography>
          <Button variant="outlined" startIcon={<DownloadIcon />} onClick={() => downloadExactManifest(latest)}>
            Telecharger le manifeste exact
          </Button>
          <FormControlLabel
            control={
              <Switch
                checked={confirmPersist}
                onChange={(event) => setConfirmPersist(event.target.checked)}
                disabled={persisting || Boolean(receiptPersist)}
              />
            }
            label="Je confirme persister ce SHA previsualise"
          />
          <Button
            variant="contained"
            color="warning"
            startIcon={persisting ? <CircularProgress size={17} /> : <SaveIcon />}
            disabled={!confirmPersist || persisting || Boolean(receiptPersist) || !latestRequest}
            onClick={() => void runPersist()}
          >
            Persister le manifeste confirme
          </Button>
          {receiptPersist && (
            <Alert severity="success">
              Persiste id {receiptPersist.system_id} v{receiptPersist.version} · SHA {receiptPersist.descriptor_sha256.slice(0, 16)}…
            </Alert>
          )}
        </Box>
      )}

      {comparisons.length > 1 && (
        <Box className="atlas-draft-ledger">
          <Typography className="atlas-micro-label">COMPARAISON LOCALE DE SEEDS</Typography>
          {comparisons.map((row) => (
            <Box key={row.seed_u64} className="atlas-draft-ledger__item">
              <span className="atlas-draft-ledger__index">{row.persisted ? 'DB' : 'NO'}</span>
              <Box className="atlas-draft-ledger__identity">
                <Typography>{row.seed_u64}</Typography>
                <Typography>
                  {row.interior_hot}/{row.overlaps}/{row.contained}/{row.exterior_cold} · {row.min_radial_clearance_ratio.toFixed(3)} · climat {row.climate_consistent}/{row.climate_mismatch}/{row.climate_unresolved}
                </Typography>
              </Box>
              <Typography className="atlas-draft-ledger__sha">{row.descriptor_sha256.slice(0, 12)}…</Typography>
            </Box>
          ))}
        </Box>
      )}

      {error && <Alert severity="error">{error}</Alert>}
    </Box>
  )
}
