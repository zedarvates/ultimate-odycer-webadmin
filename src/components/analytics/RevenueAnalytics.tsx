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
  Paper,
  Select,
  Snackbar,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { apiService } from '../../services/api'
import type { RevenueAnalytics as RevenueAnalyticsData } from '../../types/api'
import { exportChartData } from '../../utils/export'

type TimeRange = '7d' | '30d' | '90d' | '1y'

const RANGE_DAYS: Record<TimeRange, number> = {
  '7d': 7,
  '30d': 30,
  '90d': 90,
  '1y': 365,
}

const formatMinorAmount = (amountMinor: number, currency: string) => {
  const normalizedCurrency = currency.toUpperCase()
  try {
    return new Intl.NumberFormat('fr-FR', {
      style: 'currency',
      currency: normalizedCurrency,
    }).format(amountMinor / 100)
  } catch {
    return `${(amountMinor / 100).toFixed(2)} ${normalizedCurrency}`
  }
}

const RevenueAnalytics: React.FC = () => {
  const [timeRange, setTimeRange] = useState<TimeRange>('30d')
  const [selectedCurrency, setSelectedCurrency] = useState('')
  const [exportMessage, setExportMessage] = useState('')

  const {
    data: analyticsData,
    isLoading,
    isError,
  } = useQuery<RevenueAnalyticsData>({
    queryKey: ['paid-gem-revenue', timeRange],
    queryFn: () => {
      const endTimestamp = Math.floor(Date.now() / 1000)
      const startTimestamp = endTimestamp - RANGE_DAYS[timeRange] * 24 * 60 * 60
      return apiService.getRevenueAnalytics({ startTimestamp, endTimestamp })
    },
    refetchInterval: 5 * 60 * 1000,
  })

  const currencies = analyticsData?.totals_by_currency.map((total) => total.currency) ?? []
  const activeCurrency = currencies.includes(selectedCurrency)
    ? selectedCurrency
    : (currencies[0] ?? '')
  const activeTotal = analyticsData?.totals_by_currency.find(
    (total) => total.currency === activeCurrency,
  )
  const dailyRevenue = analyticsData?.daily_revenue.filter(
    (point) => point.currency === activeCurrency,
  ) ?? []
  const packageBreakdown = analyticsData?.package_breakdown.filter(
    (entry) => entry.currency === activeCurrency,
  ) ?? []

  const handleExport = (format: 'csv' | 'json') => {
    if (!analyticsData || dailyRevenue.length === 0) return
    exportChartData(
      dailyRevenue,
      `paid_gem_revenue_${activeCurrency}_${timeRange}.${format}`,
      format,
    )
    setExportMessage(`Données ${activeCurrency.toUpperCase()} exportées en ${format.toUpperCase()}`)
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
          <Typography variant="h4" fontWeight="700" className="gradient-text">
            Revenus des achats de gemmes
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Transactions fournisseur confirmées, persistées par cette instance et hors remboursements.
          </Typography>
        </Box>
        <Box display="flex" flexWrap="wrap" gap={2}>
          <FormControl size="small" sx={{ minWidth: 140 }}>
            <InputLabel>Période</InputLabel>
            <Select
              value={timeRange}
              label="Période"
              onChange={(event) => setTimeRange(event.target.value as TimeRange)}
            >
              <MenuItem value="7d">7 jours</MenuItem>
              <MenuItem value="30d">30 jours</MenuItem>
              <MenuItem value="90d">90 jours</MenuItem>
              <MenuItem value="1y">1 an</MenuItem>
            </Select>
          </FormControl>
          <FormControl size="small" sx={{ minWidth: 120 }} disabled={currencies.length === 0}>
            <InputLabel>Devise</InputLabel>
            <Select
              value={activeCurrency}
              label="Devise"
              onChange={(event) => setSelectedCurrency(event.target.value)}
            >
              {currencies.map((currency) => (
                <MenuItem key={currency} value={currency}>
                  {currency.toUpperCase()}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <Button
            variant="outlined"
            disabled={dailyRevenue.length === 0}
            onClick={() => handleExport('csv')}
          >
            Exporter CSV
          </Button>
          <Button
            variant="outlined"
            disabled={dailyRevenue.length === 0}
            onClick={() => handleExport('json')}
          >
            Exporter JSON
          </Button>
        </Box>
      </Box>

      {isError && (
        <Alert severity="error" sx={{ mb: 3 }}>
          Le rapport n’a pas pu être chargé depuis le registre de paiements de l’instance.
        </Alert>
      )}

      {!isError && !activeTotal && (
        <Alert severity="info" sx={{ mb: 3 }}>
          Aucun achat fournisseur confirmé sur cette période. Les attributions manuelles de gemmes ne sont pas comptées comme revenu.
        </Alert>
      )}

      {activeTotal && (
        <>
          <Grid container spacing={3} sx={{ mb: 3 }}>
            <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
              <Card className="premium-card">
                <CardContent>
                  <Typography color="text.secondary">Montant confirmé</Typography>
                  <Typography variant="h4" fontWeight="700">
                    {formatMinorAmount(activeTotal.amount_minor, activeTotal.currency)}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
              <Card className="premium-card">
                <CardContent>
                  <Typography color="text.secondary">Transactions</Typography>
                  <Typography variant="h4" fontWeight="700">
                    {activeTotal.transactions.toLocaleString('fr-FR')}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
              <Card className="premium-card">
                <CardContent>
                  <Typography color="text.secondary">Joueurs payeurs</Typography>
                  <Typography variant="h4" fontWeight="700">
                    {activeTotal.paying_players.toLocaleString('fr-FR')}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
              <Card className="premium-card">
                <CardContent>
                  <Typography color="text.secondary">Gemmes attribuées</Typography>
                  <Typography variant="h4" fontWeight="700">
                    {activeTotal.gems_added.toLocaleString('fr-FR')}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
          </Grid>

          <Card className="premium-card" sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Montants confirmés par jour — {activeCurrency.toUpperCase()}
              </Typography>
              <Box sx={{ height: 320, width: '100%' }}>
                <ResponsiveContainer>
                  <AreaChart data={dailyRevenue}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                    <XAxis dataKey="date" stroke="rgba(255,255,255,0.5)" />
                    <YAxis
                      stroke="rgba(255,255,255,0.5)"
                      tickFormatter={(value) => formatMinorAmount(Number(value), activeCurrency)}
                    />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1a1a1c', borderColor: '#333' }}
                      formatter={(value) => formatMinorAmount(Number(value), activeCurrency)}
                    />
                    <Area
                      type="monotone"
                      dataKey="amount_minor"
                      name="Montant"
                      stroke="#8884d8"
                      fill="#8884d8"
                      fillOpacity={0.25}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </Box>
            </CardContent>
          </Card>

          <TableContainer component={Paper} elevation={0}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Package serveur</TableCell>
                  <TableCell align="right">Montant confirmé</TableCell>
                  <TableCell align="right">Transactions</TableCell>
                  <TableCell align="right">Panier moyen</TableCell>
                  <TableCell align="right">Gemmes attribuées</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {packageBreakdown.map((entry) => (
                  <TableRow key={`${entry.package_id}-${entry.currency}`}>
                    <TableCell>{entry.package_id}</TableCell>
                    <TableCell align="right">
                      {formatMinorAmount(entry.amount_minor, entry.currency)}
                    </TableCell>
                    <TableCell align="right">{entry.transactions.toLocaleString('fr-FR')}</TableCell>
                    <TableCell align="right">
                      {formatMinorAmount(
                        entry.transactions > 0 ? entry.amount_minor / entry.transactions : 0,
                        entry.currency,
                      )}
                    </TableCell>
                    <TableCell align="right">{entry.gems_added.toLocaleString('fr-FR')}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </>
      )}

      {analyticsData && (
        <Typography variant="caption" color="text.secondary" display="block" mt={2}>
          Source : {analyticsData.source} · généré le{' '}
          {new Date(analyticsData.generated_at * 1000).toLocaleString('fr-FR')}
        </Typography>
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

export default RevenueAnalytics
