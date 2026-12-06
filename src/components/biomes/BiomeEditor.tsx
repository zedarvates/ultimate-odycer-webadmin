import React, { useState, useEffect } from 'react'
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Box,
  Typography,
  Alert,
  CircularProgress,
} from '@mui/material'
import { useApi } from '../../hooks/useApi'
import { API_ENDPOINTS } from '../../config/api.config'
import type { BiomeTemplate } from '../../types/api'

interface BiomeEditorProps {
  biome: BiomeTemplate | null
  templateKey: string
  open: boolean
  onClose: () => void
  onSave: (biome: BiomeTemplate) => void
}

const BiomeEditor: React.FC<BiomeEditorProps> = ({ biome, templateKey, open, onClose, onSave }) => {
  const [editedBiome, setEditedBiome] = useState<BiomeTemplate | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const { apiCall } = useApi()

  useEffect(() => {
    if (biome && open) {
      // Create a deep copy for editing
      setEditedBiome(JSON.parse(JSON.stringify(biome)))
    }
  }, [biome, open])

  const handleSave = async () => {
    if (!editedBiome || saving) return

    try {
      setSaving(true)
      setError(null)

      const endpoint = API_ENDPOINTS.TEMPLATES.UPDATE.replace(':type', 'biomes')
        .replace(':id', encodeURIComponent(templateKey))
      await apiCall(endpoint, 'PUT', editedBiome)
      onSave(editedBiome)
      onClose()
    } catch (err) {
      setError('Erreur lors de la sauvegarde du biome')
      console.error('Error saving biome:', err)
    } finally {
      setSaving(false)
    }
  }

  const updateField = (field: string, value: unknown) => {
    if (!editedBiome) return

    const keys = field.split('.')
    const updatedBiome = structuredClone(editedBiome)

    let current = updatedBiome as unknown as Record<string, unknown>
    for (let i = 0; i < keys.length - 1; i++) {
      const key = keys[i]
      const next = current[key]
      if (!next || typeof next !== 'object' || Array.isArray(next)) {
        current[key] = {}
      }
      current = current[key] as Record<string, unknown>
    }
    current[keys[keys.length - 1]] = value

    setEditedBiome(updatedBiome)
  }

  if (!editedBiome) return null

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} maxWidth="md" fullWidth>
      <DialogTitle>
        Éditer le Biome: {editedBiome.name}
      </DialogTitle>

      <DialogContent dividers sx={{ maxHeight: '70vh', overflow: 'auto' }}>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        <Box display="flex" flexDirection="column" gap={3}>
          {/* Basic Information */}
          <Box>
            <Typography variant="h6" gutterBottom>
              Informations Générales
            </Typography>

            <Box display="flex" gap={2} mb={2}>
              <TextField
                label="Nom"
                value={editedBiome.name}
                onChange={(e) => updateField('name', e.target.value)}
                fullWidth
              />
              <FormControl sx={{ minWidth: 120 }}>
                <InputLabel>Difficulté</InputLabel>
                <Select
                  value={editedBiome.difficulty}
                  label="Difficulté"
                  onChange={(e) => updateField('difficulty', e.target.value)}
                >
                  <MenuItem value="easy">Facile</MenuItem>
                  <MenuItem value="medium">Moyen</MenuItem>
                  <MenuItem value="hard">Difficile</MenuItem>
                </Select>
              </FormControl>
            </Box>

            <TextField
              label="Description"
              value={editedBiome.description}
              onChange={(e) => updateField('description', e.target.value)}
              multiline
              rows={3}
              fullWidth
              sx={{ mb: 2 }}
            />

            <Box display="flex" gap={2}>
              <TextField
                label="Niveau Min"
                type="number"
                value={editedBiome.level_range.min}
                onChange={(e) => updateField('level_range.min', parseInt(e.target.value) || 1)}
                sx={{ width: 120 }}
              />
              <TextField
                label="Niveau Max"
                type="number"
                value={editedBiome.level_range.max}
                onChange={(e) => updateField('level_range.max', parseInt(e.target.value) || 50)}
                sx={{ width: 120 }}
              />
              <FormControl sx={{ minWidth: 120 }}>
                <InputLabel>Taille</InputLabel>
                <Select
                  value={editedBiome.size}
                  label="Taille"
                  onChange={(e) => updateField('size', e.target.value)}
                >
                  <MenuItem value="small">Petit</MenuItem>
                  <MenuItem value="medium">Moyen</MenuItem>
                  <MenuItem value="large">Large</MenuItem>
                </Select>
              </FormControl>
            </Box>
          </Box>

          {/* Visual Theme */}
          <Box>
            <Typography variant="h6" gutterBottom>
              Thème Visuel
            </Typography>

            <Box display="flex" gap={2} mb={2}>
              <TextField
                label="Couleur du Ciel"
                value={editedBiome.visual_theme.sky_color}
                onChange={(e) => updateField('visual_theme.sky_color', e.target.value)}
                sx={{ width: 150 }}
              />
              <TextField
                label="Texture du Sol"
                value={editedBiome.visual_theme.ground_texture}
                onChange={(e) => updateField('visual_theme.ground_texture', e.target.value)}
                sx={{ flex: 1 }}
              />
            </Box>

            <Box display="flex" gap={2}>
              <TextField
                label="Lumière Ambiante"
                type="number"
                inputProps={{ min: 0, max: 1, step: 0.1 }}
                value={editedBiome.visual_theme.ambient_light}
                onChange={(e) => updateField('visual_theme.ambient_light', parseFloat(e.target.value) || 0)}
                sx={{ width: 150 }}
              />
              <TextField
                label="Densité Brouillard"
                type="number"
                inputProps={{ min: 0, max: 1, step: 0.1 }}
                value={editedBiome.visual_theme.fog_density}
                onChange={(e) => updateField('visual_theme.fog_density', parseFloat(e.target.value) || 0)}
                sx={{ width: 150 }}
              />
            </Box>
          </Box>

          {/* Audio Theme */}
          <Box>
            <Typography variant="h6" gutterBottom>
              Thème Audio
            </Typography>

            <TextField
              label="Musique de Fond"
              value={editedBiome.audio_theme.background_music}
              onChange={(e) => updateField('audio_theme.background_music', e.target.value)}
              fullWidth
              sx={{ mb: 2 }}
            />

            <TextField
              label="Sons de Pas"
              value={editedBiome.audio_theme.footstep_sounds}
              onChange={(e) => updateField('audio_theme.footstep_sounds', e.target.value)}
              fullWidth
            />
          </Box>

          {/* Resources Preview */}
          <Box>
            <Typography variant="h6" gutterBottom>
              Aperçu des Ressources ({editedBiome.resources.length})
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Les ressources peuvent être modifiées dans le fichier JSON directement.
              Utilisez l'API pour des modifications avancées.
            </Typography>
          </Box>

          {/* Monsters Preview */}
          <Box>
            <Typography variant="h6" gutterBottom>
              Aperçu des Monstres ({editedBiome.monsters.length})
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Les monstres peuvent être modifiés dans le fichier JSON directement.
              Utilisez l'API pour des modifications avancées.
            </Typography>
          </Box>
        </Box>
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose} disabled={saving}>
          Annuler
        </Button>
        <Button
          onClick={handleSave}
          variant="contained"
          disabled={saving}
          startIcon={saving ? <CircularProgress size={20} /> : null}
        >
          {saving ? 'Sauvegarde...' : 'Sauvegarder'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default BiomeEditor
