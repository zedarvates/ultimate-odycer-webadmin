import React from 'react'
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Typography,
  Grid,
  Card,
  CardContent,
  Chip,
  Box,
  Avatar,
  List,
  ListItem,
  ListItemText,
  Paper,
} from '@mui/material'
import {
  Terrain as BiomeIcon,
  Whatshot as VolcanoIcon,
  Park as ForestIcon,
  AcUnit as TundraIcon,
  Waves as OceanIcon,
  Brightness5 as CelestialIcon,
  Brightness6 as MysticIcon,
  Brightness7 as CaveIcon,
  Brightness4 as DesertIcon,
  Grass as TerrainIcon,
  MusicNote as AudioIcon,
  MonetizationOn as ResourceIcon,
  BugReport as MonsterIcon,
  Person as NpcIcon,
  LocationOn as LocationIcon,
  Cloud as WeatherIcon,
  WbSunny as DayIcon,
  NightsStay as NightIcon,
  Healing as EffectIcon,
} from '@mui/icons-material'

import type { BiomeTemplate } from '../../types/api'

interface BiomeViewerProps {
  biome: BiomeTemplate | null
  open: boolean
  onClose: () => void
}

const getRequirementLevel = (requirements: unknown): string | number | null => {
  if (!requirements || typeof requirements !== 'object') return null
  const level = (requirements as { level?: unknown }).level
  return typeof level === 'string' || typeof level === 'number' ? level : null
}

const BiomeViewer: React.FC<BiomeViewerProps> = ({ biome, open, onClose }) => {
  if (!biome) return null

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

  const getRarityColor = (rarity: string) => {
    switch (rarity.toLowerCase()) {
      case 'common':
        return '#9e9e9e'
      case 'uncommon':
        return '#4caf50'
      case 'rare':
        return '#2196f3'
      case 'epic':
        return '#9c27b0'
      case 'legendary':
        return '#ff9800'
      default:
        return '#757575'
    }
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="lg" fullWidth>
      <DialogTitle>
        <Box display="flex" alignItems="center" gap={2}>
          <Avatar sx={{ bgcolor: '#4caf50' }}>
            {getBiomeIcon(biome.id)}
          </Avatar>
          <Box>
            <Typography variant="h5" component="div">
              {biome.name}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {biome.id} • {biome.category} • {biome.climate}
            </Typography>
          </Box>
        </Box>
      </DialogTitle>

      <DialogContent dividers sx={{ maxHeight: '70vh', overflow: 'auto' }}>
        <Grid container spacing={3}>
          {/* Basic Information */}
          <Grid size={{ xs: 12 }}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom>
                  Informations Générales
                </Typography>
                <Typography variant="body1" paragraph>
                  {biome.description}
                </Typography>

                <Box display="flex" gap={2} flexWrap="wrap" mb={2}>
                  <Chip
                    label={`Niveau ${biome.level_range.min}-${biome.level_range.max}`}
                    variant="outlined"
                  />
                  <Chip
                    label={biome.difficulty}
                    color={getDifficultyColor(biome.difficulty)}
                  />
                  <Chip
                    label={biome.size}
                    variant="outlined"
                  />
                  <Chip
                    label={biome.category}
                    variant="filled"
                    sx={{ bgcolor: '#4caf50', color: 'white' }}
                  />
                </Box>

                <Typography variant="body2" color="text.secondary">
                  <strong>Terrains:</strong> {biome.terrain_types.join(', ')}
                </Typography>
              </CardContent>
            </Card>
          </Grid>

          {/* Visual & Audio Theme */}
          <Grid size={{ xs: 12, md: 6 }}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom display="flex" alignItems="center" gap={1}>
                  <TerrainIcon />
                  Thème Visuel
                </Typography>

                <Box display="flex" flexDirection="column" gap={1}>
                  <Box display="flex" justifyContent="space-between">
                    <Typography variant="body2">Couleur du ciel:</Typography>
                    <Box
                      sx={{
                        width: 20,
                        height: 20,
                        bgcolor: biome.visual_theme.sky_color,
                        borderRadius: 1,
                        border: '1px solid #ccc'
                      }}
                    />
                  </Box>

                  <Box display="flex" justifyContent="space-between">
                    <Typography variant="body2">Texture du sol:</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {biome.visual_theme.ground_texture}
                    </Typography>
                  </Box>

                  <Box display="flex" justifyContent="space-between">
                    <Typography variant="body2">Lumière ambiante:</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {(biome.visual_theme.ambient_light * 100).toFixed(0)}%
                    </Typography>
                  </Box>

                  <Box display="flex" justifyContent="space-between">
                    <Typography variant="body2">Densité du brouillard:</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {(biome.visual_theme.fog_density * 100).toFixed(0)}%
                    </Typography>
                  </Box>

                  <Box>
                    <Typography variant="body2" gutterBottom>
                      Effets de particules:
                    </Typography>
                    <Box display="flex" gap={1} flexWrap="wrap">
                      {biome.visual_theme.particle_effects.map((effect, index) => (
                        <Chip key={index} label={effect} size="small" variant="outlined" />
                      ))}
                    </Box>
                  </Box>
                </Box>
              </CardContent>
            </Card>
          </Grid>

          <Grid size={{ xs: 12, md: 6 }}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom display="flex" alignItems="center" gap={1}>
                  <AudioIcon />
                  Thème Audio
                </Typography>

                <Box display="flex" flexDirection="column" gap={1}>
                  <Box display="flex" justifyContent="space-between">
                    <Typography variant="body2">Musique de fond:</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {biome.audio_theme.background_music}
                    </Typography>
                  </Box>

                  <Box>
                    <Typography variant="body2" gutterBottom>
                      Sons ambiants:
                    </Typography>
                    <Box display="flex" gap={1} flexWrap="wrap">
                      {biome.audio_theme.ambient_sounds.map((sound, index) => (
                        <Chip key={index} label={sound} size="small" variant="outlined" />
                      ))}
                    </Box>
                  </Box>

                  <Box display="flex" justifyContent="space-between">
                    <Typography variant="body2">Sons de pas:</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {biome.audio_theme.footstep_sounds}
                    </Typography>
                  </Box>
                </Box>
              </CardContent>
            </Card>
          </Grid>

          {/* Resources */}
          <Grid size={{ xs: 12, md: 6 }}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom display="flex" alignItems="center" gap={1}>
                  <ResourceIcon />
                  Ressources ({biome.resources.length})
                </Typography>

                <List dense>
                  {biome.resources.map((resource, index) => (
                    <ListItem key={index}>
                      <ListItemText
                        primary={resource.type}
                        secondary={
                          <Box display="flex" gap={1} mt={0.5}>
                            <Chip
                              label={resource.rarity}
                              size="small"
                              sx={{
                                bgcolor: getRarityColor(resource.rarity),
                                color: 'white',
                                fontSize: '0.7rem'
                              }}
                            />
                            <Typography variant="caption" color="text.secondary">
                              Respawn: {Math.floor(resource.respawn_time / 60)}min • Max: {resource.max_per_area}
                            </Typography>
                          </Box>
                        }
                      />
                    </ListItem>
                  ))}
                </List>
              </CardContent>
            </Card>
          </Grid>

          {/* Monsters */}
          <Grid size={{ xs: 12, md: 6 }}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom display="flex" alignItems="center" gap={1}>
                  <MonsterIcon />
                  Monstres ({biome.monsters.length})
                </Typography>

                <List dense>
                  {biome.monsters.map((monster, index) => (
                    <ListItem key={index}>
                      <ListItemText
                        primary={monster.template_id}
                        secondary={
                          <Typography variant="caption" color="text.secondary">
                            Taux: {(monster.spawn_rate * 100).toFixed(1)}% • Max: {monster.max_count} • Niveau: {monster.level_range[0]}-{monster.level_range[1]}
                          </Typography>
                        }
                      />
                    </ListItem>
                  ))}
                </List>
              </CardContent>
            </Card>
          </Grid>

          {/* NPCs */}
          <Grid size={{ xs: 12, md: 6 }}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom display="flex" alignItems="center" gap={1}>
                  <NpcIcon />
                  PNJs ({biome.npcs.length})
                </Typography>

                <List dense>
                  {biome.npcs.map((npc, index) => (
                    <ListItem key={index}>
                      <ListItemText
                        primary={npc.template_id}
                        secondary={
                          <Typography variant="caption" color="text.secondary">
                            Points: {npc.spawn_points.join(', ')} • Horaire: {npc.schedule}
                          </Typography>
                        }
                      />
                    </ListItem>
                  ))}
                </List>
              </CardContent>
            </Card>
          </Grid>

          {/* Environmental Effects */}
          <Grid size={{ xs: 12, md: 6 }}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom display="flex" alignItems="center" gap={1}>
                  <EffectIcon />
                  Effets Environnementaux ({biome.environmental_effects.length})
                </Typography>

                <List dense>
                  {biome.environmental_effects.map((effect, index) => (
                    <ListItem key={index}>
                      <ListItemText
                        primary={effect.type}
                        secondary={
                          <Typography variant="caption" color="text.secondary">
                            Force: {(effect.strength * 100).toFixed(0)}% {effect.radius ? `• Rayon: ${effect.radius}m` : ''}
                          </Typography>
                        }
                      />
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                        {effect.description}
                      </Typography>
                    </ListItem>
                  ))}
                </List>
              </CardContent>
            </Card>
          </Grid>

          {/* Exploration Points */}
          <Grid size={{ xs: 12 }}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom display="flex" alignItems="center" gap={1}>
                  <LocationIcon />
                  Points d'Exploration ({biome.exploration_points.length})
                </Typography>

                <Grid container spacing={2}>
                  {biome.exploration_points.map((point, index) => (
                    <Grid size={{ xs: 12, md: 6 }} key={index}>
                      <Paper variant="outlined" sx={{ p: 2 }}>
                        <Typography variant="subtitle2" gutterBottom>
                          {point.id} ({point.type})
                        </Typography>
                        <Typography variant="body2" color="text.secondary" paragraph>
                          {point.description}
                        </Typography>
                        {point.rewards && (
                          <Box mb={1}>
                            <Typography variant="caption" color="text.secondary">
                              Récompenses:
                            </Typography>
                            <Box display="flex" gap={1} flexWrap="wrap" mt={0.5}>
                              {point.rewards.map((reward, rewardIndex) => (
                                <Chip key={rewardIndex} label={reward} size="small" variant="outlined" />
                              ))}
                            </Box>
                          </Box>
                        )}
                        {getRequirementLevel(point.requirements) !== null && (
                          <Typography variant="caption" color="text.secondary">
                            Prérequis: Niveau {getRequirementLevel(point.requirements)}
                          </Typography>
                        )}
                      </Paper>
                    </Grid>
                  ))}
                </Grid>
              </CardContent>
            </Card>
          </Grid>

          {/* Weather Patterns */}
          <Grid size={{ xs: 12, md: 6 }}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom display="flex" alignItems="center" gap={1}>
                  <WeatherIcon />
                  Patterns Météo ({biome.weather_patterns.length})
                </Typography>

                <List dense>
                  {biome.weather_patterns.map((pattern, index) => (
                    <ListItem key={index}>
                      <ListItemText
                        primary={pattern.type}
                        secondary={
                          <Typography variant="caption" color="text.secondary">
                            Probabilité: {(pattern.probability * 100).toFixed(1)}% • Durée: {pattern.duration_hours}h
                          </Typography>
                        }
                      />
                      <Box display="flex" gap={1} flexWrap="wrap" mt={0.5}>
                        {pattern.effects?.map((effect, effectIndex) => (
                          <Chip key={effectIndex} label={effect} size="small" variant="outlined" />
                        ))}
                      </Box>
                    </ListItem>
                  ))}
                </List>
              </CardContent>
            </Card>
          </Grid>

          {/* Day/Night Cycle */}
          <Grid size={{ xs: 12, md: 6 }}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom display="flex" alignItems="center" gap={1}>
                  <DayIcon />
                  <NightIcon />
                  Cycle Jour/Nuit
                </Typography>

                <Box display="flex" flexDirection="column" gap={1}>
                  <Box display="flex" justifyContent="space-between">
                    <Typography variant="body2">Durée du jour:</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {biome.day_night_cycle.day_duration_hours}h
                    </Typography>
                  </Box>

                  <Box display="flex" justifyContent="space-between">
                    <Typography variant="body2">Durée de la nuit:</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {biome.day_night_cycle.night_duration_hours}h
                    </Typography>
                  </Box>

                  <Box display="flex" justifyContent="space-between">
                    <Typography variant="body2">Transition aube/coucher:</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {biome.day_night_cycle.dawn_dusk_duration_minutes}min
                    </Typography>
                  </Box>

                  <Box>
                    <Typography variant="body2" gutterBottom>
                      Effets nocturnes:
                    </Typography>
                    <Box display="flex" gap={1} flexWrap="wrap">
                      {biome.day_night_cycle.night_effects.map((effect, index) => (
                        <Chip key={index} label={effect} size="small" variant="outlined" />
                      ))}
                    </Box>
                  </Box>
                </Box>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose}>Fermer</Button>
      </DialogActions>
    </Dialog>
  )
}

export default BiomeViewer
