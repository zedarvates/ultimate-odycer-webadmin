import React, { useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  FormControl,
  Grid,
  InputLabel,
  MenuItem,
  Select,
  Snackbar,
  Typography,
} from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { apiService } from '../../services/api'
import type { PlayerBehaviorAnalytics } from '../../types/api'
import { exportChartData } from '../../utils/export'

type TimeRange = '1d' | '7d' | '30d' | '90d'

const RANGE_DAYS: Record<TimeRange, number> = {
  '1d': 1,
  '7d': 7,
  '30d': 30,
  '90d': 90,
}

const formatTimestamp = (timestamp: number) => new Date(timestamp * 1000).toLocaleString('fr-FR', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

const PlayerBehaviorReports: React.FC = () => {
  const [timeRange, setTimeRange] = useState<TimeRange>('7d')
  const [exportMessage, setExportMessage] = useState('')

  const {
    data,
    isLoading,
    isError,
    refetch,
  } = useQuery<PlayerBehaviorAnalytics>({
    queryKey: ['runtime-player-activity', timeRange],
    queryFn: () => {
      const endTimestamp = Math.floor(Date.now() / 1000)
      const startTimestamp = endTimestamp - RANGE_DAYS[timeRange] * 24 * 60 * 60
      return apiService.getPlayerBehaviorAnalytics({ startTimestamp, endTimestamp })
    },
    refetchInterval: 5 * 60 * 1000,
    retry: 1,
  })

  const history = data?.history ?? []
  const levelDistribution = data?.level_distribution ?? []
  const peakOnline = history.reduce(
    (peak, point) => Math.max(peak, point.online_players),
    data?.current_online_players ?? 0,
  )

  const handleExport = () => {
    if (history.length === 0) return
    exportChartData(history, `runtime_player_activity_${timeRange}`)
    setExportMessage('Historique runtime exporté')
  }

  if (isLoading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    )
  }

  return (
    <Box sx={{ p: 3 }}>
      <Box
        display="flex"
        justifyContent="space-between"
        alignItems={{ xs: 'stretch', md: 'center' }}
        flexDirection={{ xs: 'column', md: 'row' }}
        gap={2}
        mb={3}
      >
        <Box>
          <Typography variant="h4" component="h1" fontWeight="700" className="gradient-text">
            Activité des joueurs de l’instance
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Connexions observées depuis le démarrage du processus et distribution ECS actuelle des niveaux.
          </Typography>
        </Box>
        <Box display="flex" flexWrap="wrap" gap={2}>
          <FormControl size="small" sx={{ minWidth: 120 }}>
            <InputLabel>Période</InputLabel>
            <Select
              value={timeRange}
              label="Période"
              onChange={(event) => setTimeRange(event.target.value as TimeRange)}
            >
              <MenuItem value="1d">24 heures</MenuItem>
              <MenuItem value="7d">7 jours</MenuItem>
              <MenuItem value="30d">30 jours</MenuItem>
              <MenuItem value="90d">90 jours</MenuItem>
            </Select>
          </FormControl>
          <Button variant="outlined" onClick={() => refetch()}>
            Actualiser
          </Button>
          <Button variant="outlined" disabled={history.length === 0} onClick={handleExport}>
            Exporter l’historique
          </Button>
        </Box>
      </Box>

      <Alert severity="info" sx={{ mb: 3 }}>
        Cette vue ne prétend pas calculer DAU, MAU, rétention ou churn. L’historique est local au processus et disparaît au redémarrage du serveur.
      </Alert>

      {isError && (
        <Alert severity="error" sx={{ mb: 3 }}>
          La télémétrie runtime des joueurs n’a pas pu être chargée.
        </Alert>
      )}

      {data && (
        <>
          <Grid container spacing={3} sx={{ mb: 3 }}>
            <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
              <Card className="premium-card">
                <CardContent>
                  <Typography color="text.secondary">Joueurs connectés</Typography>
                  <Typography variant="h4" fontWeight="700">
                    {data.current_online_players.toLocaleString('fr-FR')}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
              <Card className="premium-card">
                <CardContent>
                  <Typography color="text.secondary">Joueurs VR actifs</Typography>
                  <Typography variant="h4" fontWeight="700">
                    {data.current_active_vr_players.toLocaleString('fr-FR')}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
              <Card className="premium-card">
                <CardContent>
                  <Typography color="text.secondary">Pic observé</Typography>
                  <Typography variant="h4" fontWeight="700">
                    {peakOnline.toLocaleString('fr-FR')}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
              <Card className="premium-card">
                <CardContent>
                  <Typography color="text.secondary">Échantillons conservés</Typography>
                  <Typography variant="h4" fontWeight="700">
                    {history.length.toLocaleString('fr-FR')}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
          </Grid>

          {history.length > 0 ? (
            <Card className="premium-card" sx={{ mb: 3 }}>
              <CardContent>
                <Typography variant="h6" gutterBottom>
                  Présence observée
                </Typography>
                <Box sx={{ height: 340, width: '100%' }}>
                  <ResponsiveContainer>
                    <AreaChart data={history}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                      <XAxis
                        dataKey="timestamp"
                        stroke="rgba(255,255,255,0.5)"
                        tickFormatter={(value) => formatTimestamp(Number(value))}
                      />
                      <YAxis allowDecimals={false} stroke="rgba(255,255,255,0.5)" />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#1a1a1c', borderColor: '#333' }}
                        labelFormatter={(value) => formatTimestamp(Number(value))}
                      />
                      <Area
                        type="monotone"
                        dataKey="online_players"
                        name="Joueurs connectés"
                        stroke="#8884d8"
                        fill="#8884d8"
                        fillOpacity={0.25}
                      />
                      <Line
                        type="monotone"
                        dataKey="active_npcs"
                        name="PNJ actifs"
                        stroke="#82ca9d"
                        dot={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </Box>
              </CardContent>
            </Card>
          ) : (
            <Alert severity="info" sx={{ mb: 3 }}>
              Aucun échantillon runtime n’est encore disponible pour cette période.
            </Alert>
          )}

          <Card className="premium-card">
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Distribution actuelle des niveaux
              </Typography>
              {levelDistribution.length > 0 ? (
                <Box sx={{ height: 320, width: '100%' }}>
                  <ResponsiveContainer>
                    <BarChart data={levelDistribution}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                      <XAxis dataKey="level" stroke="rgba(255,255,255,0.5)" />
                      <YAxis allowDecimals={false} stroke="rgba(255,255,255,0.5)" />
                      <Tooltip contentStyle={{ backgroundColor: '#1a1a1c', borderColor: '#333' }} />
                      <Bar dataKey="players" name="Joueurs" fill="#82ca9d" />
                    </BarChart>
                  </ResponsiveContainer>
                </Box>
              ) : (
                <Typography color="text.secondary">
                  Aucun composant de niveau joueur n’est actuellement monté dans l’ECS.
                </Typography>
              )}
            </CardContent>
          </Card>

          <Typography variant="caption" color="text.secondary" display="block" mt={2}>
            Source : {data.source} · portée : {data.scope} · généré le{' '}
            {new Date(data.generated_at * 1000).toLocaleString('fr-FR')}
          </Typography>
        </>
      )}

      <Snackbar
        open={exportMessage.length > 0}
        autoHideDuration={6000}
        onClose={() => setExportMessage('')}
      >
        <Alert severity="success">{exportMessage}</Alert>
      </Snackbar>
    </Box>
  )
}

export default PlayerBehaviorReports
