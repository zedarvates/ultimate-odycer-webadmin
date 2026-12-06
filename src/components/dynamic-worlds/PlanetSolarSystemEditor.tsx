import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  Alert,
  Box,
  Button,
  Checkbox,
  CircularProgress,
  FormControl,
  FormControlLabel,
  InputLabel,
  NativeSelect,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import type { OrbitMembershipResponse } from '../../types/cosmicOrbits'
import {
  ORBIT_REASSIGN_CONFLICT_MESSAGE,
  orbitStateForBody,
  validateOrbitForm,
  type OrbitFormInput,
} from '../../utils/cosmicOrbitMembership'

export interface PlanetSolarSystemEditorProps {
  planetId: string
  memberships: OrbitMembershipResponse
  loading: boolean
  onReassign: (input: OrbitFormInput) => Promise<void>
  onReload: () => Promise<void>
}

interface EditableOrbitValues {
  targetSystemId: string
  distanceAu: string
  periodDays: string
}

export function PlanetSolarSystemEditor({
  planetId,
  memberships,
  loading,
  onReassign,
  onReload,
}: PlanetSolarSystemEditorProps) {
  const orbitState = useMemo(
    () => orbitStateForBody(memberships, planetId),
    [memberships, planetId],
  )
  const conflict = memberships.conflicts.find(candidate => candidate.body_id === planetId)
  const [values, setValues] = useState<EditableOrbitValues>(() => editableValues(orbitState))
  const [confirmed, setConfirmed] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [reloading, setReloading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setValues(editableValues(orbitState))
    setConfirmed(false)
    setError(null)
  }, [orbitState])

  const formInput: OrbitFormInput = {
    body_id: planetId,
    target_system_id: values.targetSystemId,
    distance_au: parseEditableNumber(values.distanceAu),
    period_days: parseEditableNumber(values.periodDays),
  }
  const validationErrors = validateOrbitForm(formInput)
  const locked = loading || submitting || reloading
  const cannotSubmit = locked
    || error === ORBIT_REASSIGN_CONFLICT_MESSAGE
    || orbitState.kind === 'conflicted'
    || orbitState.kind === 'unknown'
    || !memberships.systems.some(system => system.id === values.targetSystemId)
    || validationErrors.length > 0
    || !confirmed

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (cannotSubmit) return
    setSubmitting(true)
    setError(null)
    try {
      await onReassign(formInput)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'La réaffectation orbitale a échoué.')
    } finally {
      setSubmitting(false)
    }
  }

  const reload = async () => {
    setReloading(true)
    try {
      await onReload()
      setError(null)
    } finally {
      setReloading(false)
    }
  }

  const parentName = orbitState.source_system_id
    ? memberships.systems.find(system => system.id === orbitState.source_system_id)?.name ?? orbitState.source_system_id
    : null
  const targetName = memberships.systems.find(system => system.id === values.targetSystemId)?.name ?? values.targetSystemId
  const previewSource = parentName ?? 'Non assignée'
  const previewDistance = parseEditableNumber(values.distanceAu)
  const previewPeriod = parseEditableNumber(values.periodDays)

  return (
    <Box component="section" aria-labelledby={`orbit-editor-${planetId}`} sx={{ mt: 3 }}>
      <Typography id={`orbit-editor-${planetId}`} variant="subtitle1" fontWeight="bold" gutterBottom>
        Appartenance au système solaire
      </Typography>

      {parentName
        ? <Typography variant="body2" sx={{ mb: 2 }}>Parent orbital actuel : {parentName}</Typography>
        : orbitState.kind === 'unassigned'
          ? <Alert severity="info" sx={{ mb: 2 }}>Non assignée</Alert>
          : null}

      {conflict && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          Conflit d’appartenance détecté par l’API : {conflict.kind}
        </Alert>
      )}
      {orbitState.kind === 'unknown' && (
        <Alert severity="error" sx={{ mb: 2 }}>
          Cette planète est absente de l’instantané orbital chargé.
        </Alert>
      )}
      {error && (
        <Alert
          severity="error"
          sx={{ mb: 2 }}
          action={error === ORBIT_REASSIGN_CONFLICT_MESSAGE
            ? (
                <Button
                  color="inherit"
                  size="small"
                  aria-label="Recharger les appartenances orbitales"
                  onClick={() => void reload()}
                  disabled={locked}
                >
                  Recharger
                </Button>
              )
            : undefined}
        >
          {error}
        </Alert>
      )}

      <Box component="form" onSubmit={event => void submit(event)} noValidate>
        <Stack spacing={2}>
          <FormControl fullWidth size="small" disabled={locked || orbitState.kind === 'conflicted' || orbitState.kind === 'unknown'}>
            <InputLabel variant="standard" htmlFor={`orbit-system-${planetId}`}>
              Système solaire cible
            </InputLabel>
            <NativeSelect
              value={values.targetSystemId}
              onChange={event => {
                setValues(current => ({ ...current, targetSystemId: event.target.value }))
                setConfirmed(false)
              }}
              inputProps={{
                id: `orbit-system-${planetId}`,
                'aria-label': 'Système solaire cible',
              }}
            >
              <option value="">Sélectionner un système</option>
              {memberships.systems.map(system => (
                <option key={system.id} value={system.id}>{system.name}</option>
              ))}
            </NativeSelect>
          </FormControl>

          <TextField
            fullWidth
            size="small"
            type="number"
            label="Distance orbitale (UA)"
            value={values.distanceAu}
            onChange={event => {
              setValues(current => ({ ...current, distanceAu: event.target.value }))
              setConfirmed(false)
            }}
            slotProps={{ htmlInput: { step: 'any', min: '0' } }}
            disabled={locked || orbitState.kind === 'conflicted' || orbitState.kind === 'unknown'}
            error={validationErrors.includes('La distance orbitale doit être un nombre fini strictement positif.')}
            helperText={validationErrors.find(message => message.startsWith('La distance'))}
          />

          <TextField
            fullWidth
            size="small"
            type="number"
            label="Période orbitale (jours)"
            value={values.periodDays}
            onChange={event => {
              setValues(current => ({ ...current, periodDays: event.target.value }))
              setConfirmed(false)
            }}
            slotProps={{ htmlInput: { step: 'any', min: '0' } }}
            disabled={locked || orbitState.kind === 'conflicted' || orbitState.kind === 'unknown'}
            error={validationErrors.includes('La période orbitale doit être un nombre fini strictement positif.')}
            helperText={validationErrors.find(message => message.startsWith('La période'))}
          />

          <Typography variant="body2" aria-label="Aperçu de la réaffectation orbitale">
            {previewSource} → {targetName || 'Aucune cible'} · {Number.isFinite(previewDistance) ? previewDistance : '—'} UA · {Number.isFinite(previewPeriod) ? previewPeriod : '—'} jours
          </Typography>

          <FormControlLabel
            control={(
              <Checkbox
                checked={confirmed}
                onChange={event => setConfirmed(event.target.checked)}
                disabled={locked || orbitState.kind === 'conflicted' || orbitState.kind === 'unknown'}
                inputProps={{ 'aria-label': 'Confirmer la réaffectation orbitale' }}
              />
            )}
            label="Je confirme cette réaffectation orbitale explicite"
          />

          <Button
            type="submit"
            variant="contained"
            disabled={cannotSubmit}
            startIcon={submitting ? <CircularProgress size={16} /> : undefined}
          >
            Réaffecter l’orbite
          </Button>
        </Stack>
      </Box>
    </Box>
  )
}

function editableValues(state: ReturnType<typeof orbitStateForBody>): EditableOrbitValues {
  return {
    targetSystemId: state.source_system_id ?? '',
    distanceAu: state.distance_au?.toString() ?? '',
    periodDays: state.period_days?.toString() ?? '',
  }
}

function parseEditableNumber(value: string): number {
  return value.trim() === '' ? Number.NaN : Number(value)
}
