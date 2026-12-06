import { useState, type FormEvent } from 'react'
import { Close } from '@mui/icons-material'
import { Box, Button, Chip, IconButton, Stack, TextField, Typography } from '@mui/material'

interface PlanetBiomeEditorProps {
  biomes: string[]
  onChange: (biomes: string[]) => void
}

export function PlanetBiomeEditor({ biomes, onChange }: PlanetBiomeEditorProps) {
  const [candidate, setCandidate] = useState('')

  const addBiome = (event: FormEvent) => {
    event.preventDefault()
    if (!candidate.trim()) return
    onChange([...biomes, candidate])
    setCandidate('')
  }

  return (
    <Box sx={{ mt: 2 }}>
      <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>
        Biomes affectés à la planète
      </Typography>
      <Stack direction="row" useFlexGap flexWrap="wrap" gap={1} sx={{ mb: 1.5 }}>
        {biomes.length === 0 && (
          <Typography variant="body2" color="text.secondary">
            Aucun biome affecté
          </Typography>
        )}
        {biomes.map(biome => (
          <Stack key={biome} direction="row" alignItems="center" gap={0.25}>
            <Chip label={biome} size="small" />
            <IconButton
              size="small"
              aria-label={`Supprimer ${biome}`}
              onClick={() => onChange(biomes.filter(value => value !== biome))}
            >
              <Close fontSize="inherit" />
            </IconButton>
          </Stack>
        ))}
      </Stack>
      <Box component="form" onSubmit={addBiome} display="flex" gap={1}>
        <TextField
          fullWidth
          size="small"
          label="Ajouter un biome"
          value={candidate}
          onChange={event => setCandidate(event.target.value)}
        />
        <Button type="submit" variant="outlined" disabled={!candidate.trim()}>
          Ajouter
        </Button>
      </Box>
    </Box>
  )
}
