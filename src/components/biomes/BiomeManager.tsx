import React, { useState, useEffect, useCallback } from 'react'
import { PRIVATE_PILOT } from '../../config/runtime.config'
import {
  Box,
  Card,
  CardContent,
  Typography,
  Grid,
  Chip,
  Button,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Alert,
  CircularProgress,
  Fab,
  Avatar,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
  Divider,
  Paper,
} from '@mui/material'
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  PlayArrow as GenerateIcon,
  Terrain as BiomeIcon,
  Whatshot as VolcanoIcon,
  Park as ForestIcon,
  AcUnit as TundraIcon,
  Waves as OceanIcon,
  Brightness5 as CelestialIcon,
  Brightness6 as MysticIcon,
  Brightness7 as CaveIcon,
  Brightness4 as DesertIcon,
} from '@mui/icons-material'
import { useApi } from '../../hooks/useApi'
import { API_ENDPOINTS } from '../../config/api.config'
import { useAuth } from '../../contexts/AuthContext'
import BiomeEditor from './BiomeEditor'
import BiomeViewer from './BiomeViewer'

import { USER_ROLES, type BiomeTemplate } from '../../types/api'

interface BiomeRecord {
  templateKey: string
  biome: BiomeTemplate
}

interface BiomeInstance {
  biome_id: string
  instance_id: string
  position: { x: number; y: number; z: number }
  size: { width: number; height: number }
  active_entities: number
  last_updated: string
}

const BiomeManager: React.FC = () => {
  const [biomes, setBiomes] = useState<BiomeRecord[]>([])
  const [instances, setInstances] = useState<BiomeInstance[] | null>(null)
  const [instancesUnavailable, setInstancesUnavailable] = useState(PRIVATE_PILOT)
  const [selectedBiome, setSelectedBiome] = useState<BiomeRecord | null>(null)
  const [editorOpen, setEditorOpen] = useState(false)
  const [viewerOpen, setViewerOpen] = useState(false)
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [newBiomeId, setNewBiomeId] = useState('')
  const [newBiomeName, setNewBiomeName] = useState('')
  const [newBiomeCategory, setNewBiomeCategory] = useState('natural')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const { apiCall } = useApi()
  const { hasPermission } = useAuth()
  const canManage = hasPermission(USER_ROLES.ADMIN)

  const readBiome = useCallback(async (id: string) => {
    const { biome } = await apiCall<{ biome: BiomeTemplate | string }>(`/biomes/get/${encodeURIComponent(id)}`)
    const template: BiomeTemplate = typeof biome === 'string' ? JSON.parse(biome) : biome
    if (!template?.id || !template.name || !template.level_range ||
        !Array.isArray(template.resources) || !Array.isArray(template.monsters) || !Array.isArray(template.npcs)) {
      throw new Error('Modèle de biome invalide')
    }
    return { templateKey: id, biome: template }
  }, [apiCall])

  const loadBiomes = useCallback(async () => {
    try {
      setLoading(true)
      const { biomes: ids } = await apiCall<{ biomes: string[] }>('/biomes/list')
      const loaded = await Promise.allSettled(ids.map(readBiome))
      const catalog = loaded.flatMap(result => result.status === 'fulfilled' ? [result.value] : [])
      setBiomes(catalog)
      setError(catalog.length === ids.length ? null : `${ids.length - catalog.length} modèle(s) de biome indisponible(s)`)
    } catch (err) {
      setError('Erreur lors du chargement des biomes')
      console.error('Error loading biomes:', err)
    } finally {
      setLoading(false)
    }
  }, [apiCall, readBiome])

  const loadInstances = useCallback(async () => {
    try {
      const response = await apiCall<{ instances: BiomeInstance[] }>('/biomes/get_instances')
      if (!Array.isArray(response.instances)) throw new Error('Liste des instances invalide')
      setInstances(response.instances)
      setInstancesUnavailable(false)
    } catch {
      setInstances(null)
      setInstancesUnavailable(true)
    }
  }, [apiCall])

  useEffect(() => {
    void loadBiomes()
    if (!PRIVATE_PILOT) void loadInstances()
  }, [loadBiomes, loadInstances])

  const handleCreateBiome = async () => {
    const id = newBiomeId.trim()
    const name = newBiomeName.trim()
    if (!canManage || !id || !name || creating) return
    if (biomes.some(record => record.templateKey === id || record.biome.id === id)) {
      setError('Cet identifiant de biome existe déjà.')
      return
    }

    setCreating(true)
    setError(null)
    try {
      const baseBiome: BiomeTemplate = {
        template_type: 'biome',
        id,
        name,
        description: `Biome ${name} - Description à personnaliser`,
        category: newBiomeCategory,
        level_range: { min: 1, max: 25 },
        difficulty: 'easy',
        size: 'medium',
        climate: 'temperate',
        terrain_types: ['grass', 'trees'],
        resources: [],
        monsters: [],
        npcs: [],
        environmental_effects: [],
        visual_theme: {
          sky_color: '#87CEEB',
          ground_texture: 'grass',
          ambient_light: 0.8,
          fog_density: 0.05,
          particle_effects: []
        },
        audio_theme: {
          background_music: 'forest_ambient',
          ambient_sounds: [],
          footstep_sounds: 'grass'
        },
        exploration_points: [],
        weather_patterns: [],
        day_night_cycle: {
          day_duration_hours: 12,
          night_duration_hours: 12,
          dawn_dusk_duration_minutes: 30,
          night_effects: []
        }
      }

      await apiCall('/biomes/create', 'POST', baseBiome)

      setSuccess(`Biome "${name}" créé avec succès`)
      setCreateDialogOpen(false)
      setNewBiomeId('')
      setNewBiomeName('')
      setNewBiomeCategory('natural')
      try {
        const saved = await readBiome(baseBiome.id)
        setBiomes(current => [...current.filter(record => record.templateKey !== saved.templateKey), saved])
      } catch {
        setError('Le biome a été créé. Actualisez la page pour recharger le catalogue.')
      }
    } catch (err) {
      setError('Erreur lors de la création du biome')
      console.error('Error creating biome:', err)
    } finally {
      setCreating(false)
    }
  }

  const handleDeleteBiome = async ({ templateKey, biome }: BiomeRecord) => {
    if (!canManage || deleting || !window.confirm(`Supprimer le modèle « ${biome.name} » ?`)) return

    setDeleting(templateKey)
    setError(null)
    try {
      const endpoint = API_ENDPOINTS.TEMPLATES.DELETE.replace(':type', 'biomes')
        .replace(':id', encodeURIComponent(templateKey))
      await apiCall(endpoint, 'DELETE')
      setBiomes(current => current.filter(record => record.templateKey !== templateKey))
      setSuccess(`Biome "${biome.name}" supprimé avec succès`)
    } catch (err) {
      setError('Erreur lors de la suppression du biome')
      console.error('Error deleting biome:', err)
    } finally {
      setDeleting(null)
    }
  }

  const getBiomeIcon = (biomeId: string) => {
    switch (biomeId.toLowerCase()) {
      case 'forest':
        return <ForestIcon />
      case 'volcano':
        return <VolcanoIcon />
      case 'cave':
        return <CaveIcon />
      case 'tundra':
        return <TundraIcon />
      case 'desert':
        return <DesertIcon />
      case 'ocean':
        return <OceanIcon />
      case 'mystic':
        return <MysticIcon />
      case 'celestial':
        return <CelestialIcon />
      default:
        return <BiomeIcon />
    }
  }

  const getDifficultyColor = (difficulty: string) => {
    switch (difficulty.toLowerCase()) {
      case 'easy':
        return 'success'
      case 'medium':
        return 'warning'
      case 'hard':
        return 'error'
      default:
        return 'default'
    }
  }

  const getCategoryColor = (category: string) => {
    switch (category.toLowerCase()) {
      case 'natural':
        return '#4caf50'
      case 'dangerous':
        return '#f44336'
      case 'magical':
        return '#9c27b0'
      default:
        return '#2196f3'
    }
  }

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    )
  }

  return (
    <Box className="page-transition">
      {/* Header */}
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4" component="h1" className="gradient-text">
          Gestion des Biomes
        </Typography>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          disabled={!canManage}
          onClick={() => setCreateDialogOpen(true)}
          className="shimmer-bg"
          sx={{ borderRadius: 2 }}
        >
          Nouveau Biome
        </Button>
      </Box>

      {/* Alerts */}
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}
      {success && (
        <Alert severity="success" sx={{ mb: 2 }}>
          {success}
        </Alert>
      )}

      {/* Statistics */}
      {instancesUnavailable && <Alert severity="info" sx={{ mb: 2 }}>
        Les données des instances actives sont indisponibles. La génération de contenu nécessite un service de jeu raccordé.
      </Alert>}
      <Grid container spacing={3} mb={3}>
        <Grid size={{ xs: 12, md: 3 }} key="total-biomes">
          <Card className="premium-card">
            <CardContent>
              <Typography color="textSecondary" gutterBottom>Total Biomes</Typography>
              <Typography variant="h4" fontWeight="bold" className="primary-gradient-text">{biomes.length}</Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, md: 3 }} key="active-instances">
          <Card className="premium-card">
            <CardContent>
              <Box display="flex" justifyContent="space-between" alignItems="center">
                <Typography color="textSecondary" gutterBottom>Instances Actives</Typography>
                {instances !== null && <Box className="status-pulse" />}
              </Box>
              <Typography variant="h4" fontWeight="bold" color="success">{instances?.length ?? '—'}</Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, md: 3 }} key="total-entities">
          <Card className="premium-card">
            <CardContent>
              <Typography color="textSecondary" gutterBottom>Entités Totales</Typography>
              <Typography variant="h4" fontWeight="bold" sx={{ color: '#00d2ff' }}>
                {instances?.reduce((sum, instance) => sum + instance.active_entities, 0) ?? '—'}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, md: 3 }} key="categories">
          <Card className="premium-card">
            <CardContent>
              <Typography color="textSecondary" gutterBottom>Catégories</Typography>
              <Typography variant="h4" fontWeight="bold">
                {new Set(biomes.map(record => record.biome.category)).size}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Biome Grid */}
      <Grid container spacing={3}>
        {biomes.map(({ biome, templateKey }) => (
          <Grid size={{ xs: 12, md: 6, lg: 4 }} key={templateKey}>
            <Card className="premium-card" sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
              <CardContent sx={{ flexGrow: 1 }}>
                <Box display="flex" alignItems="center" mb={2}>
                  <Avatar sx={{ mr: 2, bgcolor: getCategoryColor(biome.category), border: '2px solid rgba(255,255,255,0.1)' }}>
                    {getBiomeIcon(biome.id)}
                  </Avatar>
                  <Box>
                    <Typography variant="h6" fontWeight="bold">
                      {biome.name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {biome.id}
                    </Typography>
                  </Box>
                </Box>

                <Typography variant="body2" color="text.secondary" mb={2}>
                  {biome.description}
                </Typography>

                <Box display="flex" gap={1} mb={2}>
                  <Chip
                    label={`Niveau ${biome.level_range.min}-${biome.level_range.max}`}
                    size="small"
                    variant="outlined"
                  />
                  <Chip
                    label={biome.difficulty}
                    size="small"
                    color={getDifficultyColor(biome.difficulty)}
                  />
                </Box>

                <Box mb={2}>
                  <Typography variant="body2" color="text.secondary">
                    Ressources: {biome.resources.length}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Monstres: {biome.monsters.length}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    PNJs: {biome.npcs.length}
                  </Typography>
                </Box>

                <Box display="flex" gap={1}>
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => {
                      setSelectedBiome({ biome, templateKey })
                      setViewerOpen(true)
                    }}
                  >
                    Voir
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<EditIcon />}
                    disabled={!canManage || deleting !== null}
                    onClick={() => {
                      setSelectedBiome({ biome, templateKey })
                      setEditorOpen(true)
                    }}
                  >
                    Éditer
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<GenerateIcon />}
                    disabled
                  >
                    Générer
                  </Button>
                  <IconButton
                    size="small"
                    color="error"
                    aria-label={`Supprimer ${biome.name}`}
                    disabled={!canManage || deleting !== null}
                    onClick={() => void handleDeleteBiome({ biome, templateKey })}
                  >
                    <DeleteIcon />
                  </IconButton>
                </Box>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* Active Instances */}
      {instances && instances.length > 0 && (
        <Paper sx={{ mt: 4, p: 2 }}>
          <Typography variant="h6" mb={2}>
            Instances Actives
          </Typography>
          <List>
            {instances.map((instance, index) => (
              <React.Fragment key={instance.instance_id}>
                {index > 0 && <Divider />}
                <ListItem>
                  <ListItemText
                    primary={`${instance.biome_id} - ${instance.instance_id}`}
                    secondary={`Position: (${instance.position.x}, ${instance.position.y}, ${instance.position.z}) | Taille: ${instance.size.width}x${instance.size.height} | Entités: ${instance.active_entities}`}
                  />
                  <ListItemSecondaryAction>
                    <Typography variant="body2" color="text.secondary">
                      {new Date(instance.last_updated).toLocaleString()}
                    </Typography>
                  </ListItemSecondaryAction>
                </ListItem>
              </React.Fragment>
            ))}
          </List>
        </Paper>
      )}

      {/* Floating Action Button */}
      <Fab
        color="primary"
        aria-label="Créer un biome"
        disabled={!canManage}
        sx={{ position: 'fixed', bottom: 16, right: 16 }}
        onClick={() => setCreateDialogOpen(true)}
      >
        <AddIcon />
      </Fab>

      {/* Create Biome Dialog */}
      <Dialog open={createDialogOpen} onClose={() => setCreateDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Créer un Nouveau Biome</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            margin="dense"
            label="ID du Biome"
            fullWidth
            variant="outlined"
            value={newBiomeId}
            onChange={(e) => setNewBiomeId(e.target.value)}
            helperText="Identifiant unique (ex: my_custom_biome)"
          />
          <TextField
            margin="dense"
            label="Nom du Biome"
            fullWidth
            variant="outlined"
            value={newBiomeName}
            onChange={(e) => setNewBiomeName(e.target.value)}
            helperText="Nom affiché (ex: Forêt Mystérieuse)"
          />
          <FormControl fullWidth margin="dense">
            <InputLabel>Catégorie</InputLabel>
            <Select
              value={newBiomeCategory}
              label="Catégorie"
              onChange={(e) => setNewBiomeCategory(e.target.value)}
            >
              <MenuItem value="natural">Naturel</MenuItem>
              <MenuItem value="dangerous">Dangereux</MenuItem>
              <MenuItem value="magical">Magique</MenuItem>
            </Select>
          </FormControl>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreateDialogOpen(false)}>Annuler</Button>
          <Button
            onClick={handleCreateBiome}
            variant="contained"
            disabled={!canManage || creating || !newBiomeId.trim() || !newBiomeName.trim()}
          >
            Créer
          </Button>
        </DialogActions>
      </Dialog>

      {/* Biome Viewer Dialog */}
      {selectedBiome && viewerOpen && (
        <BiomeViewer
          biome={selectedBiome.biome}
          open={viewerOpen}
          onClose={() => {
            setViewerOpen(false)
            setSelectedBiome(null)
          }}
        />
      )}

      {/* Biome Editor Dialog */}
      {selectedBiome && editorOpen && (
        <BiomeEditor
          biome={selectedBiome.biome}
          templateKey={selectedBiome.templateKey}
          open={editorOpen}
          onClose={() => {
            setEditorOpen(false)
            setSelectedBiome(null)
          }}
          onSave={updated => {
            const { templateKey } = selectedBiome
            setBiomes(current => current.map(record =>
              record.templateKey === templateKey ? { templateKey, biome: updated } : record))
            setSuccess('Biome modifié avec succès')
          }}
        />
      )}
    </Box>
  )
}

export default BiomeManager
