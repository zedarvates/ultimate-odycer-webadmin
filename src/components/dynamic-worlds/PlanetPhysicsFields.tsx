import { useEffect, useState } from 'react'
import { Grid, TextField, Typography } from '@mui/material'
import {
  gravityGToMs2,
  gravityMs2ToG,
  type PlanetInputs,
} from '../../utils/planetBinding'

interface PlanetPhysicsFieldsProps {
  planetId: string
  inputs: PlanetInputs
  onChange: (update: Partial<PlanetInputs>) => void
}

type EditableInput = Exclude<keyof PlanetInputs, 'seed'>

export function PlanetPhysicsFields({ planetId, inputs, onChange }: PlanetPhysicsFieldsProps) {
  const [values, setValues] = useState(() => displayValues(inputs))

  useEffect(() => {
    setValues(displayValues(inputs))
  }, [planetId, inputs])

  const edit = (field: EditableInput, value: string) => {
    setValues(current => ({ ...current, [field]: value }))
  }

  const commit = (field: EditableInput) => {
    const parsed = Number(values[field])
    if (!Number.isFinite(parsed) || values[field].trim() === '') {
      setValues(displayValues(inputs))
      return
    }
    onChange({ [field]: field === 'gravity_ms2' ? gravityGToMs2(parsed) : parsed })
  }

  return (
    <>
      <Typography variant="subtitle2" fontWeight="bold" sx={{ mt: 2, mb: 1 }}>
        Physique planétaire autoritative
      </Typography>
      <Grid container spacing={1.5}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField fullWidth size="small" label="Seed" value={inputs.seed} disabled />
        </Grid>
        <PhysicsField label="Gravité (G)" value={values.gravity_ms2} onEdit={value => edit('gravity_ms2', value)} onCommit={() => commit('gravity_ms2')} />
        <PhysicsField label="Oxygène (0–1)" value={values.oxygen_fraction} onEdit={value => edit('oxygen_fraction', value)} onCommit={() => commit('oxygen_fraction')} />
        <PhysicsField label="Pression (atm)" value={values.pressure_atm} onEdit={value => edit('pressure_atm', value)} onCommit={() => commit('pressure_atm')} />
        <PhysicsField label="Température (K)" value={values.temperature_k} onEdit={value => edit('temperature_k', value)} onCommit={() => commit('temperature_k')} />
        <PhysicsField label="Luminosité stellaire" value={values.star_luminosity} onEdit={value => edit('star_luminosity', value)} onCommit={() => commit('star_luminosity')} />
      </Grid>
    </>
  )
}

function displayValues(inputs: PlanetInputs): Record<EditableInput, string> {
  return {
    gravity_ms2: Number(gravityMs2ToG(inputs.gravity_ms2).toFixed(4)).toString(),
    oxygen_fraction: inputs.oxygen_fraction.toString(),
    pressure_atm: inputs.pressure_atm.toString(),
    temperature_k: inputs.temperature_k.toString(),
    star_luminosity: inputs.star_luminosity.toString(),
  }
}

interface PhysicsFieldProps {
  label: string
  value: string
  onEdit: (value: string) => void
  onCommit: () => void
}

function PhysicsField({ label, value, onEdit, onCommit }: PhysicsFieldProps) {
  return (
    <Grid size={{ xs: 12, sm: 6 }}>
      <TextField
        fullWidth
        size="small"
        type="number"
        label={label}
        value={value}
        onChange={event => onEdit(event.target.value)}
        onBlur={onCommit}
      />
    </Grid>
  )
}
