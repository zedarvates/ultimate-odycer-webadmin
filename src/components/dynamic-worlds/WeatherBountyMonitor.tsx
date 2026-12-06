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
  Alert,
  Grid,
} from '@mui/material';
import { Thunderstorm, MonetizationOn, Security, Shield, Gavel, Refresh, CheckCircle, Warning } from '@mui/icons-material';

interface BountyAlertRecord {
  id: string;
  killerName: string;
  victimName: string;
  bountyAmount: number;
  reason: string;
  timestamp: string;
  status: string;
}

export const WeatherBountyMonitor: React.FC = () => {
  const [bountyAlerts, setBountyAlerts] = useState<BountyAlertRecord[]>([
    {
      id: 'ba-501',
      killerName: 'AltAccount123',
      victimName: 'MainPlayer99',
      bountyAmount: 50000,
      reason: 'Même adresse IP (127.0.0.1)',
      timestamp: '2026-08-01 11:08:15',
      status: 'Bloqué & Prime Annulée',
    },
    {
      id: 'ba-502',
      killerName: 'GuildFriendA',
      victimName: 'GuildFriendB',
      bountyAmount: 25000,
      reason: 'Même Guilde (#55 OdycerGuard)',
      timestamp: '2026-08-01 11:12:02',
      status: 'Bloqué & Prime Annulée',
    },
  ]);

  return (
    <Card className="premium-card" sx={{ p: 2, bgcolor: 'rgba(15, 23, 42, 0.85)', borderRadius: 2 }}>
      <CardContent>
        <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
          <Stack direction="row" spacing={1} alignItems="center">
            <MonetizationOn color="warning" />
            <Typography variant="h6" fontWeight="bold">
              Sécurité des Primes PvP & Climat Volumétrique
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
                Tempêtes Volumétriques Synchros (AOI)
              </Typography>
              <Typography variant="h4" fontWeight="bold" color="#38bdf8">
                3 Cellules
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Diffusion spatiale déterministe des foudres et pluies acides aux clients proches.
              </Typography>
            </Paper>
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <Paper sx={{ p: 2, bgcolor: 'rgba(5, 10, 25, 0.6)', borderRadius: 2 }}>
              <Typography variant="subtitle2" color="text.secondary" gutterBottom>
                Tentatives de Collusion Bloquées (24h)
              </Typography>
              <Typography variant="h4" fontWeight="bold" color="#f43f5e">
                14 Rejets
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Farm d'or entre rerolls/amis bloqué par vérification d'IP, guilde et historique d'échanges.
              </Typography>
            </Paper>
          </Grid>
        </Grid>

        <Typography variant="subtitle2" fontWeight="bold" gutterBottom mt={2}>
          Journal des Collusions de Primes Interceptées :
        </Typography>

        <TableContainer component={Paper} sx={{ bgcolor: 'rgba(5, 10, 25, 0.6)', borderRadius: 2 }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Horodatage</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Tueur</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Victime</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Montant Prime</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Motif de Rejet Anti-Collusion</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Action Serveur</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {bountyAlerts.map((row) => (
                <TableRow key={row.id} hover>
                  <TableCell sx={{ color: '#cbd5e1', fontSize: '0.8rem' }}>{row.timestamp}</TableCell>
                  <TableCell sx={{ color: '#f8fafc', fontWeight: 'bold' }}>{row.killerName}</TableCell>
                  <TableCell sx={{ color: '#f8fafc' }}>{row.victimName}</TableCell>
                  <TableCell sx={{ color: '#eab308', fontWeight: 'bold' }}>{row.bountyAmount.toLocaleString()} PO</TableCell>
                  <TableCell sx={{ color: '#f43f5e', fontSize: '0.8rem' }}>{row.reason}</TableCell>
                  <TableCell>
                    <Chip
                      icon={<Shield style={{ fontSize: 14 }} />}
                      label={row.status}
                      size="small"
                      color="error"
                      variant="outlined"
                    />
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
