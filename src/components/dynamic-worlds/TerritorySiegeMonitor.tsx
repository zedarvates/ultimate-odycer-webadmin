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
  LinearProgress,
  Grid,
} from '@mui/material';
import { Castle, Shield, MonetizationOn, Timer, Refresh, CheckCircle, Warning } from '@mui/icons-material';

interface TerritoryRecord {
  id: number;
  name: string;
  guildName: string;
  status: string;
  captureProgress: number;
  taxRate: number;
  accumulatedTax: number;
}

export const TerritorySiegeMonitor: React.FC = () => {
  const [territories, setTerritories] = useState<TerritoryRecord[]>([
    {
      id: 701,
      name: 'Forteresse de la Vallée',
      guildName: 'OdycerGuard (#99)',
      status: 'Protégé',
      captureProgress: 0,
      taxRate: 10,
      accumulatedTax: 145000,
    },
    {
      id: 702,
      name: 'Avant-Poste du Désert',
      guildName: 'Vanguard (#12)',
      status: 'En Siège / Conteste',
      captureProgress: 60,
      taxRate: 8,
      accumulatedTax: 89000,
    },
    {
      id: 703,
      name: 'Bastion des Cimes',
      guildName: 'Libre / Non Revendiqué',
      status: 'Vulnérable (Capture ouverte)',
      captureProgress: 25,
      taxRate: 5,
      accumulatedTax: 0,
    },
  ]);

  return (
    <Card className="premium-card" sx={{ p: 2, bgcolor: 'rgba(15, 23, 42, 0.85)', borderRadius: 2 }}>
      <CardContent>
        <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
          <Stack direction="row" spacing={1} alignItems="center">
            <Castle color="primary" />
            <Typography variant="h6" fontWeight="bold">
              Guerre de Guildes & Contrôle Territorial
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
                Territoires Revendiqués par les Guildes
              </Typography>
              <Typography variant="h4" fontWeight="bold" color="#38bdf8">
                18 Zones
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Prélèvement automatique des taxes de guilde sur le commerce local.
              </Typography>
            </Paper>
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <Paper sx={{ p: 2, bgcolor: 'rgba(5, 10, 25, 0.6)', borderRadius: 2 }}>
              <Typography variant="subtitle2" color="text.secondary" gutterBottom>
                Fenêtre de Sièges Actives (Vulnérabilité)
              </Typography>
              <Typography variant="h4" fontWeight="bold" color="#eab308">
                2 Zones sous Siège
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Points de contrôle contestés par les armées d'attaquants.
              </Typography>
            </Paper>
          </Grid>
        </Grid>

        <TableContainer component={Paper} sx={{ bgcolor: 'rgba(5, 10, 25, 0.6)', borderRadius: 2 }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>ID</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Territoire</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Guilde Souveraine</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Statut de Zone</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Progression Capture</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Taux Taxe / Trésor</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {territories.map((row) => (
                <TableRow key={row.id} hover>
                  <TableCell sx={{ color: '#cbd5e1', fontWeight: 'bold' }}>#{row.id}</TableCell>
                  <TableCell sx={{ color: '#f8fafc', fontWeight: 'bold' }}>{row.name}</TableCell>
                  <TableCell sx={{ color: '#38bdf8' }}>{row.guildName}</TableCell>
                  <TableCell>
                    <Chip
                      icon={row.status.includes('Conteste') ? <Warning style={{ fontSize: 14 }} /> : <Shield style={{ fontSize: 14 }} />}
                      label={row.status}
                      size="small"
                      color={row.status.includes('Protégé') ? 'success' : row.status.includes('Conteste') ? 'error' : 'warning'}
                      variant="outlined"
                    />
                  </TableCell>
                  <TableCell sx={{ width: 140 }}>
                    <Box display="flex" alignItems="center" gap={1}>
                      <LinearProgress
                        variant="determinate"
                        value={row.captureProgress}
                        color={row.captureProgress > 50 ? 'error' : 'warning'}
                        sx={{ flexGrow: 1, height: 6, borderRadius: 3 }}
                      />
                      <Typography variant="caption" color="text.secondary">
                        {row.captureProgress}%
                      </Typography>
                    </Box>
                  </TableCell>
                  <TableCell sx={{ color: '#eab308', fontWeight: 'bold', fontSize: '0.85rem' }}>
                    {row.taxRate}% ({row.accumulatedTax.toLocaleString()} PO)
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
