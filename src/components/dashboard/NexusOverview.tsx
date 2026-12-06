import React from 'react'
import { Box, Typography, Grid, Card, CardContent, Chip, Paper } from '@mui/material'
import {
  Dns as ServerIcon,
  People as PeopleIcon,
  Public as WorldIcon,
  Circle as StatusIcon,
} from '@mui/icons-material'
import { useServer } from '../../contexts/ServerContext'

const statusColor = (status: string) => {
  if (status === 'online') return '#4caf50'
  if (status === 'offline') return '#f44336'
  return '#ffb300'
}

const statusLabel = (status: string) => {
  if (status === 'online') return 'En ligne'
  if (status === 'offline') return 'Hors ligne'
  if (status === 'starting') return 'Démarrage'
  if (status === 'stopping') return 'Arrêt en cours'
  return 'Non vérifié'
}

const NexusOverview: React.FC = () => {
  const { activeServer } = useServer()
  const activeStatus = activeServer.status ?? 'unknown'
  const color = statusColor(activeStatus)

  return (
    <Box sx={{ mb: 4 }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Box>
          <Typography variant="h5" fontWeight="bold" className="gradient-text">
            Instance courante
          </Typography>
          <Typography variant="body2" color="text.secondary">
            État du serveur sélectionné lors de la connexion, vérifié par son API.
          </Typography>
        </Box>
        <Paper
          sx={{
            px: 2,
            py: 1,
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            bgcolor: 'rgba(106, 0, 255, 0.1)',
            border: '1px solid rgba(106, 0, 255, 0.2)',
          }}
        >
          <PeopleIcon color="primary" fontSize="small" />
          <Typography variant="body2" fontWeight="bold">
            {activeServer.player_count ?? '—'} joueurs rapportés
          </Typography>
        </Paper>
      </Box>

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 8, lg: 6 }}>
          <Card className="premium-card">
            <CardContent>
              <Box display="flex" justifyContent="space-between" alignItems="flex-start" mb={2}>
                <Box display="flex" alignItems="center" gap={1.5}>
                  <Box
                    sx={{
                      p: 1,
                      borderRadius: 2,
                      bgcolor: `${color}1a`,
                      display: 'flex',
                      border: '1px solid rgba(255,255,255,0.05)',
                    }}
                  >
                    <WorldIcon sx={{ color }} />
                  </Box>
                  <Box>
                    <Typography variant="subtitle1" fontWeight="bold">
                      {activeServer.name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {activeServer.url}
                    </Typography>
                  </Box>
                </Box>
                <Chip
                  icon={<StatusIcon sx={{ color: `${color} !important`, fontSize: 12 }} />}
                  label={statusLabel(activeStatus)}
                  size="small"
                  variant="outlined"
                />
              </Box>

              <Grid container spacing={2}>
                <Grid size={{ xs: 6 }}>
                  <Box sx={{ p: 1.5, bgcolor: 'rgba(255,255,255,0.02)', borderRadius: 2 }}>
                    <Typography variant="caption" color="text.secondary">
                      JOUEURS RAPPORTÉS
                    </Typography>
                    <Typography variant="h6" fontWeight="bold">
                      {activeServer.player_count ?? '—'}
                    </Typography>
                  </Box>
                </Grid>
                <Grid size={{ xs: 6 }}>
                  <Box sx={{ p: 1.5, bgcolor: 'rgba(255,255,255,0.02)', borderRadius: 2 }}>
                    <Typography variant="caption" color="text.secondary">
                      VERSION RAPPORTÉE
                    </Typography>
                    <Typography variant="h6" fontWeight="bold" sx={{ fontSize: '0.9rem', pt: 0.5 }}>
                      {activeServer.version ?? '—'}
                    </Typography>
                  </Box>
                </Grid>
              </Grid>

              <Box display="flex" alignItems="center" gap={1} mt={2} color="text.secondary">
                <ServerIcon fontSize="small" />
                <Typography variant="caption">
                  État actualisé automatiquement toutes les 15 secondes.
                </Typography>
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  )
}

export default NexusOverview
