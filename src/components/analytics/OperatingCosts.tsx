import React from 'react'

import {
  Alert,
  Box,
  Card,
  CardContent,
  CircularProgress,
  Grid,
  Typography,
} from '@mui/material'

import { useQuery } from '@tanstack/react-query'

import { apiService } from '../../services/api'

const formatMinor = (amountMinor: number, currency: string) => {
  try {
    return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: currency.toUpperCase() }).format(amountMinor / 100)
  } catch {
    return `${amountMinor / 100} ${currency.toUpperCase()}`
  }
}

/**
 * Compta d'exploitation du serveur par rapport aux joueurs :
 * revenus des ventes (gem_purchase_ledger, hors remboursements) croisés avec
 * l'activité de l'instance (joueurs online / nouveaux aujourd'hui) pour obtenir
 * un revenu par joueur.
 *
 * [Partiel] Les coûts d'infrastructure (hébergement, bande passante, licence B2B
 * du serveur) ne sont pas encore remontés par le serveur Zig — la marge réelle
 * ne peut pas être calculée tant que /admin/instance-stats ne les expose pas.
 */
const OperatingCosts: React.FC = () => {
  const statsQuery = useQuery({
    queryKey: ['admin-stats-operating'],
    queryFn: () => apiService.getAdminStats(),
    refetchInterval: 30000,
  })

  const revenueQuery = useQuery({
    queryKey: ['revenue-operating-30d'],
    queryFn: () => {
      const now = Date.now()
      return apiService.getRevenueAnalytics({ startTimestamp: now - 30 * 24 * 3600 * 1000, endTimestamp: now })
    },
    refetchInterval: 60000,
  })

  const loading = statsQuery.isLoading || revenueQuery.isLoading

  const online = statsQuery.data?.players.online ?? 0
  const newToday = statsQuery.data?.players.new_today ?? 0
  const revenue = revenueQuery.data
  const totals = revenue?.totals_by_currency ?? []
  const mainCurrency = totals[0]
  const revenueTotalMinor = mainCurrency?.amount_minor ?? 0
  const payingPlayers = mainCurrency?.paying_players ?? 0
  const revenuePerPlayer = online > 0 && revenueTotalMinor > 0 ? revenueTotalMinor / 100 / online : null

  return (
    <Box>
      <Typography variant="h4" component="h1" className="gradient-text" mb={3}>
        Compta d'exploitation (serveur vs joueurs)
      </Typography>

      <Alert severity="warning" sx={{ mb: 2 }}>
        [Partiel] Le serveur remonte les revenus (hors remboursements) et l'activité joueurs,
        mais pas encore les <strong>coûts d'exploitation</strong> (hébergement, bande passante,
        licence B2B). La marge nette par joueur sera calculable quand
        <code> /admin/instance-stats </code> exposera ces coûts.
      </Alert>

      {loading ? (
        <Box display="flex" justifyContent="center" p={4}><CircularProgress /></Box>
      ) : (
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Card className="premium-card"><CardContent>
              <Typography variant="caption" color="text.secondary">Joueurs en ligne</Typography>
              <Typography variant="h5">{online}</Typography>
            </CardContent></Card>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Card className="premium-card"><CardContent>
              <Typography variant="caption" color="text.secondary">Nouveaux comptes aujourd'hui</Typography>
              <Typography variant="h5">{newToday}</Typography>
            </CardContent></Card>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Card className="premium-card"><CardContent>
              <Typography variant="caption" color="text.secondary">Revenus 30j {mainCurrency ? `(${mainCurrency.currency.toUpperCase()})` : ''}</Typography>
              <Typography variant="h5">{mainCurrency ? formatMinor(revenueTotalMinor, mainCurrency.currency) : '—'}</Typography>
              <Typography variant="caption" color="text.secondary">{payingPlayers} acheteurs</Typography>
            </CardContent></Card>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Card className="premium-card"><CardContent>
              <Typography variant="caption" color="text.secondary">Revenu moyen / joueur en ligne</Typography>
              <Typography variant="h5">
                {revenuePerPlayer !== null && mainCurrency ? formatMinor(Math.round(revenuePerPlayer * 100), mainCurrency.currency) : '—'}
              </Typography>
              <Typography variant="caption" color="text.secondary">30 derniers jours</Typography>
            </CardContent></Card>
          </Grid>
        </Grid>
      )}
    </Box>
  )
}

export default OperatingCosts
