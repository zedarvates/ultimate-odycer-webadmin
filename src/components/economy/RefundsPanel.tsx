import React, { useState } from 'react'

import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material'

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'

import { useSnackbar } from 'notistack'

import { apiService } from '../../services/api'

import type { GemRefund } from '../../types/api'

const formatMinor = (amountMinor: number, currency: string) => {
  try {
    return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: currency.toUpperCase() }).format(amountMinor / 100)
  } catch {
    return `${amountMinor / 100} ${currency.toUpperCase()}`
  }
}

const RefundsPanel: React.FC = () => {
  const { enqueueSnackbar } = useSnackbar()
  const queryClient = useQueryClient()
  const [processingId, setProcessingId] = useState<string | null>(null)

  // Vrai endpoint serveur : GET /gems/refunds (admin) — grand livre des achats de gemmes avec refunded_at
  const { data, isLoading, error } = useQuery<GemRefund[]>({
    queryKey: ['gem-refunds'],
    queryFn: () => apiService.getGemRefunds(),
    refetchInterval: 15000,
  })

  const refundMutation = useMutation({
    mutationFn: (transactionId: string) => apiService.processGemRefund(transactionId),
    onSuccess: (_data, transactionId) => {
      enqueueSnackbar(`Remboursement traité pour la transaction ${transactionId}`, { variant: 'success' })
      queryClient.invalidateQueries({ queryKey: ['gem-refunds'] })
    },
    onError: () => enqueueSnackbar('Échec du remboursement', { variant: 'error' }),
    onSettled: () => setProcessingId(null),
  })

  const handleRefund = (transactionId: string) => {
    setProcessingId(transactionId)
    refundMutation.mutate(transactionId)
  }

  const refunds = data ?? []
  const pending = refunds.filter((r) => r.status !== 'refunded' && !r.refunded_at)
  const done = refunds.filter((r) => r.status === 'refunded' || r.refunded_at)

  return (
    <Box>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4" component="h1" className="gradient-text">
          Remboursements &amp; ventes annulées
        </Typography>
        <Chip
          label={`${pending.length} en attente · ${done.length} remboursées`}
          color={pending.length > 0 ? 'warning' : 'success'}
          variant="outlined"
        />
      </Box>

      <Alert severity="info" sx={{ mb: 2 }}>
        Les revenus affichés dans « Revenus des ventes » excluent les transactions remboursées
        (<code>refunded_at IS NULL</code> côté serveur). Cette page pilote les renoncés aux ventes :
        liste <code>/gems/refunds</code> et traitement <code>/gems/process_refund/:id</code>.
      </Alert>

      <Card className="premium-card">
        <CardContent>
          {isLoading ? (
            <Box display="flex" justifyContent="center" p={4}><CircularProgress /></Box>
          ) : error ? (
            <Alert severity="error">Impossible de charger les remboursements : {(error as Error).message}</Alert>
          ) : refunds.length === 0 ? (
            <Alert severity="success">Aucune vente en attente de remboursement.</Alert>
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Transaction</TableCell>
                    <TableCell>Joueur</TableCell>
                    <TableCell>Montant</TableCell>
                    <TableCell>Statut</TableCell>
                    <TableCell>Remboursé le</TableCell>
                    <TableCell align="right">Action</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {refunds.map((r) => {
                    const isRefunded = r.status === 'refunded' || Boolean(r.refunded_at)
                    return (
                      <TableRow key={r.transaction_id}>
                        <TableCell><code>{r.transaction_id}</code></TableCell>
                        <TableCell>{r.player_id ?? '—'}</TableCell>
                        <TableCell>{formatMinor(r.amount_minor, r.currency)}</TableCell>
                        <TableCell>
                          <Chip size="small" label={isRefunded ? 'remboursée' : r.status} color={isRefunded ? 'success' : 'warning'} />
                        </TableCell>
                        <TableCell>{r.refunded_at ? new Date(r.refunded_at).toLocaleString('fr-FR') : '—'}</TableCell>
                        <TableCell align="right">
                          <Button
                            size="small"
                            variant="outlined"
                            color="warning"
                            disabled={isRefunded || processingId === r.transaction_id}
                            onClick={() => handleRefund(r.transaction_id)}
                          >
                            {processingId === r.transaction_id ? 'Traitement…' : 'Rembourser'}
                          </Button>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>
    </Box>
  )
}

export default RefundsPanel
