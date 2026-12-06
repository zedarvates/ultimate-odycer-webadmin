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
import type { PlanetCreaturePool } from '../../utils/planetBinding'

interface PlanetCreaturePoolEditorProps {
  pool: PlanetCreaturePool
  onChange: (update: Partial<PlanetCreaturePool>) => void
}

export function PlanetCreaturePoolEditor({ pool, onChange }: PlanetCreaturePoolEditorProps) {
  return (
    <Box sx={{ mt: 2 }}>
      <Typography variant="subtitle2" fontWeight="bold">
        Pool de créatures
      </Typography>
      <Typography variant="caption" color="text.secondary">
        Identifiant exact, préfixe terminé par * ou * pour toutes les espèces. Les exclusions sont prioritaires.
      </Typography>
      <Grid container spacing={2} sx={{ mt: 0.25 }}>
        <Grid size={{ xs: 12, md: 6 }}>
          <PatternList
            title="Incluses"
            kind="inclusion"
            values={pool.include}
            onChange={include => onChange({ include })}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <PatternList
            title="Exclues"
            kind="exclusion"
            values={pool.exclude}
            onChange={exclude => onChange({ exclude })}
          />
        </Grid>
      </Grid>
    </Box>
  )
}

interface PatternListProps {
  title: string
  kind: 'inclusion' | 'exclusion'
  values: string[]
  onChange: (values: string[]) => void
}

function PatternList({ title, kind, values, onChange }: PatternListProps) {
  const [candidate, setCandidate] = useState('')

  const addPattern = (event: FormEvent) => {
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
            Aucune {kind}
          </Typography>
        )}
        {values.map(value => (
          <Stack key={value} direction="row" alignItems="center" gap={0.25}>
            <Chip label={value} size="small" />
            <IconButton
              size="small"
              aria-label={`Supprimer ${kind} ${value}`}
              onClick={() => onChange(values.filter(item => item !== value))}
            >
              <Close fontSize="inherit" />
            </IconButton>
          </Stack>
        ))}
      </Stack>
      <Box component="form" onSubmit={addPattern} display="flex" gap={1}>
        <TextField
          fullWidth
          size="small"
          label={`Ajouter un motif ${kind === 'inclusion' ? 'inclus' : 'exclu'}`}
          value={candidate}
          onChange={event => setCandidate(event.target.value)}
        />
        <Button
          type="submit"
          variant="outlined"
          aria-label={`Ajouter ${kind}`}
          disabled={!candidate.trim()}
        >
          Ajouter
        </Button>
      </Box>
    </Box>
  )
}
