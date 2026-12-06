import { useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import {
  AccountTree as AccountTreeIcon,
  AddCircleOutline as AddCircleOutlineIcon,
  CheckCircle as CheckCircleIcon,
  DeleteOutline as DeleteOutlineIcon,
  LockClock as LockClockIcon,
  Refresh as RefreshIcon,
  RocketLaunch as RocketLaunchIcon,
} from '@mui/icons-material'
import { useSnackbar } from 'notistack'
import {
  analyzeSolarManifestBatch,
  clearSolarManifestDraft,
  getSolarSystemManifest,
  linkWorldRecipesToSolarSystem,
  listSolarSystems,
  loadSolarManifestDraft,
  rebaseSolarManifestDraft,
  removeSolarManifestDraftReference,
  saveSolarManifestDraft,
  upsertSolarManifestDraft,
} from '../../services/solarSystemManifest'
import type {
  SolarManifestDraft,
  SolarManifestLinkReceipt,
  SolarManifestReference,
  SolarSystemListItem,
  SolarSystemManifestSummary,
} from '../../types/solarSystemManifest'
import type { WorldRecipePublicationReceipt } from '../../types/worldRecipe'

interface SolarManifestIntegratorProps {
  receipt: WorldRecipePublicationReceipt
  suggestedMetersPerUnit: number | null
}

function apiErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data
    if (typeof data === 'object' && data !== null && 'error' in data && typeof data.error === 'string') {
      return data.error
    }
    if (error.response?.status === 409) return 'Le manifeste a changé. Rechargez-le pour rebaser le brouillon local.'
    if (error.message) return error.message
  }
  return error instanceof Error ? error.message : 'Impossible d’activer le brouillon solaire.'
}

function strictReference(receipt: WorldRecipePublicationReceipt): SolarManifestReference | null {
  const planetId = receipt.manifest_reference.planet_id
  if (!planetId) return null
  return { ...receipt.manifest_reference, planet_id: planetId }
}

export default function SolarManifestIntegrator({
  receipt,
  suggestedMetersPerUnit,
}: SolarManifestIntegratorProps) {
  const { enqueueSnackbar } = useSnackbar()
  const [systems, setSystems] = useState<SolarSystemListItem[]>([])
  const [selectedSystemId, setSelectedSystemId] = useState('')
  const [summary, setSummary] = useState<SolarSystemManifestSummary | null>(null)
  const [draft, setDraft] = useState<SolarManifestDraft | null>(null)
  const [scaleInput, setScaleInput] = useState(
    suggestedMetersPerUnit === null ? '' : String(suggestedMetersPerUnit),
  )
  const [loadingSystems, setLoadingSystems] = useState(true)
  const [loadingManifest, setLoadingManifest] = useState(false)
  const [activating, setActivating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [rebaseNotice, setRebaseNotice] = useState<string | null>(null)
  const [linkReceipt, setLinkReceipt] = useState<SolarManifestLinkReceipt | null>(null)

  const currentReference = useMemo(() => strictReference(receipt), [receipt])

  useEffect(() => {
    let active = true
    setLoadingSystems(true)
    setError(null)
    listSolarSystems()
      .then((response) => {
        if (active) setSystems(response.systems)
      })
      .catch((requestError) => {
        if (active) setError(apiErrorMessage(requestError))
      })
      .finally(() => {
        if (active) setLoadingSystems(false)
      })
    return () => {
      active = false
    }
  }, [receipt.content_id])

  const proposedScale = useMemo(() => {
    if (!scaleInput.trim()) return null
    const parsed = Number(scaleInput)
    return Number.isFinite(parsed) ? parsed : null
  }, [scaleInput])

  const readiness = useMemo(
    () => (summary && draft ? analyzeSolarManifestBatch(summary, draft.manifest_references, proposedScale) : null),
    [draft, proposedScale, summary],
  )

  const currentReceiptStatus = useMemo(() => {
    if (!summary || !draft || !currentReference) return 'invalid' as const
    if (!summary.orbits.some((orbit) => orbit.planet_id === currentReference.planet_id)) return 'outside' as const
    const staged = draft.manifest_references.find(
      (reference) => reference.planet_id === currentReference.planet_id,
    )
    if (
      staged?.content_id === currentReference.content_id &&
      staged.sha256.toLowerCase() === currentReference.sha256.toLowerCase()
    ) {
      return 'staged' as const
    }
    const active = summary.world_recipes.find(
      (reference) => reference.planet_id === currentReference.planet_id,
    )
    if (
      active?.content_id === currentReference.content_id &&
      active.recipe_schema === currentReference.recipe_schema &&
      active.sha256.toLowerCase() === currentReference.sha256.toLowerCase()
    ) {
      return 'active' as const
    }
    return staged ? ('replacement' as const) : ('available' as const)
  }, [currentReference, draft, summary])

  const activeCoverageComplete = Boolean(
    readiness && readiness.missingPlanetIds.length === 0 && draft?.manifest_references.length === 0,
  )

  async function loadManifest(systemId: string) {
    setSelectedSystemId(systemId)
    setSummary(null)
    setDraft(null)
    setLinkReceipt(null)
    setError(null)
    setRebaseNotice(null)
    if (!systemId) return
    setLoadingManifest(true)
    try {
      const loaded = await getSolarSystemManifest(systemId)
      const stored = loadSolarManifestDraft(systemId)
      const rebased = rebaseSolarManifestDraft(stored, loaded, suggestedMetersPerUnit)
      setSummary(loaded)
      setDraft(rebased)
      if (stored) saveSolarManifestDraft(rebased)
      if (stored && stored.manifest_references.length > 0 && stored.expected_version !== loaded.version) {
        setRebaseNotice(
          `Brouillon rebasé de v${stored.expected_version} vers v${loaded.version}. Les reçus déjà actifs ont été retirés.`,
        )
      }
      const scale = loaded.render_scale_meters_per_unit ?? rebased.render_scale_meters_per_unit
      setScaleInput(scale === null ? '' : String(scale))
    } catch (requestError) {
      setError(apiErrorMessage(requestError))
    } finally {
      setLoadingManifest(false)
    }
  }

  function updateScale(value: string) {
    setScaleInput(value)
    const parsed = value.trim() ? Number(value) : null
    const nextScale =
      typeof parsed === 'number' && Number.isFinite(parsed) && parsed >= 1 && parsed <= 1e12 ? parsed : null
    setDraft((current) => {
      if (!current) return current
      const next = { ...current, render_scale_meters_per_unit: nextScale, updated_at: new Date().toISOString() }
      saveSolarManifestDraft(next)
      return next
    })
  }

  function addCurrentReceipt() {
    if (!draft || !currentReference || !summary || currentReceiptStatus === 'outside') return
    const next = upsertSolarManifestDraft(
      draft,
      currentReference,
      summary.render_scale_meters_per_unit ?? proposedScale,
    )
    setDraft(next)
    if (!saveSolarManifestDraft(next)) {
      setError('Le navigateur n’a pas pu conserver le brouillon local.')
      return
    }
    setError(null)
    enqueueSnackbar(`Reçu ${currentReference.planet_id} ajouté au brouillon local.`, { variant: 'info' })
  }

  function removeDraftReference(planetId: string) {
    if (!draft) return
    const next = removeSolarManifestDraftReference(draft, planetId)
    setDraft(next)
    saveSolarManifestDraft(next)
  }

  async function activateManifest() {
    if (!summary || !draft || !readiness?.canActivate) return
    const changed = new Set(readiness.changedPlanetIds)
    const references = draft.manifest_references.filter((reference) => changed.has(reference.planet_id))
    setActivating(true)
    setError(null)
    try {
      const linked = await linkWorldRecipesToSolarSystem(
        summary,
        references,
        readiness.effectiveRenderScale,
      )
      clearSolarManifestDraft(summary.system_id)
      const refreshed = await getSolarSystemManifest(summary.system_id)
      const emptyDraft = rebaseSolarManifestDraft(null, refreshed, suggestedMetersPerUnit)
      setLinkReceipt(linked)
      setSummary(refreshed)
      setDraft(emptyDraft)
      setRebaseNotice(null)
      enqueueSnackbar(
        `${linked.linked_planet_ids?.length ?? references.length} recette(s) activée(s) dans ${refreshed.name} v${refreshed.version}.`,
        { variant: 'success' },
      )
    } catch (requestError) {
      const message = apiErrorMessage(requestError)
      setError(message)
      enqueueSnackbar(message, { variant: 'error' })
    } finally {
      setActivating(false)
    }
  }

  return (
    <Box className="atlas-manifest-linker">
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={2}>
        <Box>
          <Typography className="atlas-section-index">03 / MANIFESTE</Typography>
          <Typography component="h4" className="atlas-manifest-linker__title">
            Composer le système solaire
          </Typography>
          <Typography className="atlas-manifest-linker__intro">
            Accumulez les reçus sur cet appareil, puis activez toutes les planètes en une transaction serveur.
          </Typography>
        </Box>
        <AccountTreeIcon className="atlas-manifest-linker__icon" />
      </Stack>

      <Divider className="atlas-divider" />

      {loadingSystems ? (
        <Stack direction="row" alignItems="center" spacing={1.5} className="atlas-inline-loading">
          <CircularProgress size={18} />
          <Typography>Lecture des systèmes publiables…</Typography>
        </Stack>
      ) : systems.length === 0 ? (
        <Alert severity="warning">Aucun système solaire persistant n’est disponible dans PostgreSQL.</Alert>
      ) : (
        <TextField
          select
          fullWidth
          size="small"
          label="Système solaire cible"
          value={selectedSystemId}
          onChange={(event) => void loadManifest(event.target.value)}
          disabled={activating}
        >
          <MenuItem value="">Sélectionner un système…</MenuItem>
          {systems.map((system) => (
            <MenuItem key={system.id} value={system.id}>
              {system.name} · ID {system.id} · v{system.version}
            </MenuItem>
          ))}
        </TextField>
      )}

      {loadingManifest && (
        <Stack direction="row" alignItems="center" spacing={1.5} className="atlas-inline-loading">
          <CircularProgress size={18} />
          <Typography>Validation et rebase du manifeste actif…</Typography>
        </Stack>
      )}

      {summary && draft && readiness && (
        <Box className="atlas-manifest-contract">
          <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" spacing={1.5}>
            <Box>
              <Typography className="atlas-micro-label">MANIFESTE ACTIF</Typography>
              <Typography className="atlas-manifest-contract__name">
                {summary.name} <span>v{summary.version}</span>
              </Typography>
            </Box>
            <Stack direction="row" spacing={1} alignItems="center">
              <Chip
                size="small"
                label={`${draft.manifest_references.length} reçu(s) local(aux)`}
                className="atlas-draft-count-chip"
              />
              <Chip
                size="small"
                icon={<LockClockIcon />}
                label={`verrou v${summary.version}`}
                className="atlas-version-chip"
              />
              <Tooltip title="Recharger et rebaser le brouillon">
                <IconButton
                  size="small"
                  onClick={() => void loadManifest(summary.system_id)}
                  disabled={activating || loadingManifest}
                  className="atlas-rebase-action"
                >
                  <RefreshIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </Stack>
          </Stack>

          {rebaseNotice && <Alert severity="info">{rebaseNotice}</Alert>}

          <Box className="atlas-orbit-coverage">
            {summary.orbits.map((orbit) => {
              const staged = draft.manifest_references.some(
                (reference) => reference.planet_id === orbit.planet_id,
              )
              const active = summary.world_recipes.some(
                (reference) => reference.planet_id === orbit.planet_id,
              )
              const available = currentReference?.planet_id === orbit.planet_id
              const state = staged ? 'draft' : active ? 'active' : available ? 'available' : 'missing'
              const label = {
                draft: 'brouillon local',
                active: 'recette active',
                available: 'reçu disponible',
                missing: 'recette manquante',
              }[state]
              return (
                <Box
                  key={orbit.planet_id}
                  className={`atlas-orbit-coverage__item atlas-orbit-coverage__item--${state}`}
                >
                  <span className="atlas-orbit-coverage__dot" />
                  <Box>
                    <Typography>{orbit.planet_id}</Typography>
                    <Typography>{label}</Typography>
                  </Box>
                </Box>
              )
            })}
          </Box>

          <Box className="atlas-receipt-intake">
            <Box>
              <Typography className="atlas-micro-label">REÇU COURANT</Typography>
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
              disabled={
                !currentReference ||
                currentReceiptStatus === 'outside' ||
                currentReceiptStatus === 'staged' ||
                currentReceiptStatus === 'active' ||
                activating
              }
            >
              {currentReceiptStatus === 'staged'
                ? 'Déjà dans le brouillon'
                : currentReceiptStatus === 'active'
                  ? 'Déjà active'
                  : currentReceiptStatus === 'replacement'
                    ? 'Remplacer le reçu local'
                    : 'Ajouter au brouillon'}
            </Button>
          </Box>

          {currentReceiptStatus === 'outside' && (
            <Alert severity="warning">
              La planète {currentReference?.planet_id} n’existe pas dans ce système solaire.
            </Alert>
          )}

          {draft.manifest_references.length > 0 && (
            <Box className="atlas-draft-ledger">
              <Typography className="atlas-micro-label">LOT LOCAL À ACTIVER</Typography>
              {draft.manifest_references.map((reference, index) => (
                <Box key={reference.planet_id} className="atlas-draft-ledger__item">
                  <span className="atlas-draft-ledger__index">{String(index + 1).padStart(2, '0')}</span>
                  <Box className="atlas-draft-ledger__identity">
                    <Typography>{reference.planet_id}</Typography>
                    <Typography>{reference.content_id}</Typography>
                  </Box>
                  <Typography className="atlas-draft-ledger__sha">{reference.sha256.slice(0, 12)}…</Typography>
                  <Tooltip title={`Retirer ${reference.planet_id} du brouillon`}>
                    <IconButton
                      size="small"
                      onClick={() => removeDraftReference(reference.planet_id)}
                      disabled={activating}
                    >
                      <DeleteOutlineIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </Box>
              ))}
            </Box>
          )}

          {summary.render_scale_meters_per_unit === null ? (
            <TextField
              fullWidth
              size="small"
              type="number"
              label="Échelle commune · mètres par unité"
              value={scaleInput}
              onChange={(event) => updateScale(event.target.value)}
              helperText="Conservée dans le brouillon local, puis verrouillée lors de la première activation."
              slotProps={{ htmlInput: { min: 1, max: 1e12, step: 1 } }}
            />
          ) : (
            <Box className="atlas-active-scale">
              <Typography className="atlas-micro-label">ÉCHELLE VERROUILLÉE</Typography>
              <Typography>{summary.render_scale_meters_per_unit.toLocaleString('fr-FR')} m / unité</Typography>
            </Box>
          )}

          {readiness.issues.length > 0 && !readiness.alreadyActive && (
            <Alert severity="warning" className="atlas-manifest-warning">
              {readiness.issues.map((issue) => (
                <Typography key={issue}>• {issue}</Typography>
              ))}
              {readiness.missingPlanetIds.length > 0 && (
                <Stack direction="row" flexWrap="wrap" gap={0.75} mt={1}>
                  {readiness.missingPlanetIds.map((planetId) => (
                    <Chip key={planetId} size="small" label={planetId} />
                  ))}
                </Stack>
              )}
            </Alert>
          )}

          {readiness.alreadyActive && (
            <Alert severity="success" className="atlas-manifest-linked">
              Tous les reçus du brouillon sont déjà actifs ; aucune nouvelle version ne sera créée.
            </Alert>
          )}

          {activeCoverageComplete && !linkReceipt && (
            <Alert severity="success" className="atlas-manifest-linked">
              Toutes les orbites possèdent une recette active. Ajoutez un nouveau reçu uniquement pour remplacer une planète.
            </Alert>
          )}

          <Button
            fullWidth
            variant="contained"
            startIcon={activating ? <CircularProgress size={17} /> : <RocketLaunchIcon />}
            disabled={!readiness.canActivate || activating}
            onClick={activateManifest}
            className="atlas-link-action"
          >
            {readiness.canActivate
              ? `Activer ${readiness.changedPlanetIds.length} recette(s) atomiquement`
              : activeCoverageComplete
                ? `Système couvert ${summary.orbits.length}/${summary.orbits.length}`
                : `Couverture ${summary.orbits.length - readiness.missingPlanetIds.length}/${summary.orbits.length}`}
          </Button>
        </Box>
      )}

      {linkReceipt && (
        <Alert severity="success" icon={<CheckCircleIcon />} className="atlas-manifest-linked">
          Manifeste v{linkReceipt.version} activé · {linkReceipt.linked_planet_ids?.length ?? 1} planète(s) · SHA{' '}
          {linkReceipt.descriptor_sha256.slice(0, 16)}… · le prochain opcode 523 utilisera ce lot.
        </Alert>
      )}
      {error && <Alert severity="error">{error}</Alert>}
    </Box>
  )
}
