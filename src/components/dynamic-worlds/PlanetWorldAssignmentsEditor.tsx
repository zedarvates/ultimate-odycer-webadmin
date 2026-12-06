import { useState, type FormEvent } from 'react'
import { Close } from '@mui/icons-material'
import {
  Box,
  Button,
  Chip,
  Grid,
  IconButton,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import type { PlanetWorldAssignments } from '../../utils/planetBinding'

interface PlanetWorldAssignmentsEditorProps {
  cities: string[]
  dungeons: string[]
  onChange: (update: PlanetWorldAssignments) => void
}

export function PlanetWorldAssignmentsEditor({
  cities,
  dungeons,
  onChange,
}: PlanetWorldAssignmentsEditorProps) {
  return (
    <Box sx={{ mt: 2 }}>
      <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>
        Affectations du monde
      </Typography>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 6 }}>
          <AssignmentList
            title="Villes"
            singular="ville"
            values={cities}
            onChange={values => onChange({ cities: values })}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <AssignmentList
            title="Donjons"
            singular="donjon"
            values={dungeons}
            onChange={values => onChange({ dungeons: values })}
          />
        </Grid>
      </Grid>
    </Box>
  )
}

interface AssignmentListProps {
  title: string
  singular: 'ville' | 'donjon'
  values: string[]
  onChange: (values: string[]) => void
}

function AssignmentList({ title, singular, values, onChange }: AssignmentListProps) {
  const [candidate, setCandidate] = useState('')

  const addValue = (event: FormEvent) => {
    event.preventDefault()
    if (!candidate.trim()) return
    onChange([...values, candidate])
    setCandidate('')
  }

  return (
    <Box>
      <Typography variant="caption" color="text.secondary">
        {title}
      </Typography>
      <Stack useFlexGap gap={0.75} sx={{ my: 1 }}>
        {values.length === 0 && (
          <Typography variant="body2" color="text.secondary">
            Aucun {singular}
          </Typography>
        )}
        {values.map(value => (
          <Stack key={value} direction="row" alignItems="center" gap={0.25}>
            <Chip label={value} size="small" />
            <IconButton
              size="small"
              aria-label={`Supprimer ${singular} ${value}`}
              onClick={() => onChange(values.filter(item => item !== value))}
            >
              <Close fontSize="inherit" />
            </IconButton>
          </Stack>
        ))}
      </Stack>
      <Box component="form" onSubmit={addValue} display="flex" gap={1}>
        <TextField
          fullWidth
          size="small"
          label={`Ajouter ${singular === 'ville' ? 'une ville' : 'un donjon'}`}
          value={candidate}
          onChange={event => setCandidate(event.target.value)}
        />
        <Button
          type="submit"
          variant="outlined"
          aria-label={`Ajouter ${singular}`}
          disabled={!candidate.trim()}
        >
          Ajouter
        </Button>
      </Box>
    </Box>
  )
}
