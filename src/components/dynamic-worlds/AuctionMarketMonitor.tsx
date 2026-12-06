import React, { useState } from 'react';
import {
  Card,
  CardContent,
  Typography,
  Box,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Button,
  Stack,
  Grid,
} from '@mui/material';
import { Storefront, MonetizationOn, AccessTime, Security, Refresh, CheckCircle, Warning } from '@mui/icons-material';

interface AuctionRecord {
  id: number;
  itemName: string;
  sellerName: string;
  highestBidder: string;
  currentBidGold: number;
  remainingTime: string;
  antiSnipeCount: number;
}

export const AuctionMarketMonitor: React.FC = () => {
  const [auctions, setAuctions] = useState<AuctionRecord[]>([
    {
      id: 1001,
      itemName: 'Épée d’Aether Légendaire (+10)',
      sellerName: 'VanguardTrader',
      highestBidder: 'RichPlayer88',
      currentBidGold: 250000,
      remainingTime: '2m 45s (Anti-Snipe +3m)',
      antiSnipeCount: 2,
    },
    {
      id: 1002,
      itemName: 'Minerai de Mithril Pur x100',
      sellerName: 'MinerPro',
      highestBidder: 'CraftMaster',
      currentBidGold: 45000,
      remainingTime: '18m 10s',
      antiSnipeCount: 0,
    },
    {
      id: 1003,
      itemName: 'Recette: Élixir de Vitalité',
      sellerName: 'AlchemyGuild',
      highestBidder: 'Aucune enchère',
      currentBidGold: 10000,
      remainingTime: '1h 05m',
      antiSnipeCount: 0,
    },
  ]);

  return (
    <Card className="premium-card" sx={{ p: 2, bgcolor: 'rgba(15, 23, 42, 0.85)', borderRadius: 2 }}>
      <CardContent>
        <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
          <Stack direction="row" spacing={1} alignItems="center">
            <Storefront color="warning" />
            <Typography variant="h6" fontWeight="bold">
              Hôtel des Ventes - Anti-Snipe & Keyset Pagination
            </Typography>
          </Stack>
          <Button
            size="small"
            variant="outlined"
            color="primary"
            startIcon={<Refresh />}
            onClick={() => {
              // Refresh monitoring
            }}
          >
            Actualiser
          </Button>
        </Box>

        <Grid container spacing={2} mb={2}>
          <Grid size={{ xs: 12, md: 6 }}>
            <Paper sx={{ p: 2, bgcolor: 'rgba(5, 10, 25, 0.6)', borderRadius: 2 }}>
              <Typography variant="subtitle2" color="text.secondary" gutterBottom>
                Prolongations Anti-Snipe Actives
              </Typography>
              <Typography variant="h4" fontWeight="bold" color="#eab308">
                8 Enchères Prolongées
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Prolongation automatique de 3 min lors des enchères de dernière minute (Anti-bot sniper).
              </Typography>
            </Paper>
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <Paper sx={{ p: 2, bgcolor: 'rgba(5, 10, 25, 0.6)', borderRadius: 2 }}>
              <Typography variant="subtitle2" color="text.secondary" gutterBottom>
                Performance Requêtes (Keyset Pagination)
              </Typography>
              <Typography variant="h4" fontWeight="bold" color="#00ff88">
                0.4 ms / page
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Parcours O(1) indexé par curseur (aucun `OFFSET` en base de données).
              </Typography>
            </Paper>
          </Grid>
        </Grid>

        <Typography variant="subtitle2" fontWeight="bold" gutterBottom mt={2}>
          Enchères Haute Volumétrie en Cours :
        </Typography>

        <TableContainer component={Paper} sx={{ bgcolor: 'rgba(5, 10, 25, 0.6)', borderRadius: 2 }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>ID Enchère</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Objet mis en vente</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Vendeur</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Meilleur Enchérisseur</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Montant Enchère</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Temps Restant</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Extensions Anti-Snipe</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {auctions.map((row) => (
                <TableRow key={row.id} hover>
                  <TableCell sx={{ color: '#cbd5e1', fontWeight: 'bold' }}>#{row.id}</TableCell>
                  <TableCell sx={{ color: '#f8fafc', fontWeight: 'bold' }}>{row.itemName}</TableCell>
                  <TableCell sx={{ color: '#94a3b8' }}>{row.sellerName}</TableCell>
                  <TableCell sx={{ color: '#38bdf8' }}>{row.highestBidder}</TableCell>
                  <TableCell sx={{ color: '#eab308', fontWeight: 'bold' }}>{row.currentBidGold.toLocaleString()} PO</TableCell>
                  <TableCell sx={{ color: row.antiSnipeCount > 0 ? '#eab308' : '#cbd5e1', fontSize: '0.85rem' }}>
                    {row.remainingTime}
                  </TableCell>
                  <TableCell>
                    {row.antiSnipeCount > 0 ? (
                      <Chip
                        icon={<AccessTime style={{ fontSize: 14 }} />}
                        label={`${row.antiSnipeCount} extension(s) (+${row.antiSnipeCount * 3}m)`}
                        size="small"
                        color="warning"
                        variant="outlined"
                      />
                    ) : (
                      <Chip label="Standard" size="small" variant="outlined" sx={{ color: '#64748b' }} />
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </CardContent>
    </Card>
  );
};
