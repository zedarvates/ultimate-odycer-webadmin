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
import { VisibilityOff, Inventory2, Speed, Shield, Refresh, CheckCircle } from '@mui/icons-material';

interface ResourceNode {
  id: number;
  type: string;
  maxYield: number;
  currentYield: number;
  status: string;
  location: string;
}

export const ResourceVisibilityMonitor: React.FC = () => {
  const [nodes, setNodes] = useState<ResourceNode[]>([
    {
      id: 501,
      type: 'Filon de Mithril',
      maxYield: 10,
      currentYield: 10,
      status: 'Abondant (100%)',
      location: '(120.4, 45.0, -88.2) [Montagne Nord]',
    },
    {
      id: 502,
      type: 'Fleur d’Aether',
      maxYield: 8,
      currentYield: 0,
      status: 'Épuisé (Recharge 45s)',
      location: '(42.0, 12.0, 15.5) [Plaines]',
    },
    {
      id: 503,
      type: 'Cristal d’Ombre',
      maxYield: 5,
      currentYield: 2,
      status: 'Récolte partielle (40%)',
      location: '(-200.0, 5.0, 310.0) [Caverne]',
    },
  ]);

  return (
    <Card className="premium-card" sx={{ p: 2, bgcolor: 'rgba(15, 23, 42, 0.85)', borderRadius: 2 }}>
      <CardContent>
        <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
          <Stack direction="row" spacing={1} alignItems="center">
            <VisibilityOff color="secondary" />
            <Typography variant="h6" fontWeight="bold">
              Occultation Anti-ESP Serveur & Restitution des Ressources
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
                Taux d'Occultation AOI Anti-Wallhack
              </Typography>
              <Typography variant="h4" fontWeight="bold" color="#38bdf8">
                68.4%
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Paquets de position masqués côté serveur pour les entités derrière le relief (0% de fuite réseau aux cheateurs).
              </Typography>
            </Paper>
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <Paper sx={{ p: 2, bgcolor: 'rgba(5, 10, 25, 0.6)', borderRadius: 2 }}>
              <Typography variant="subtitle2" color="text.secondary" gutterBottom>
                Nœuds de Ressources Actifs & Régénération
              </Typography>
              <Typography variant="h4" fontWeight="bold" color="#00ff88">
                1 420 gisements
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Restitution dynamique accélérée dans les biomes sauvages à fort score d'hospitalité.
              </Typography>
            </Paper>
          </Grid>
        </Grid>

        <TableContainer component={Paper} sx={{ bgcolor: 'rgba(5, 10, 25, 0.6)', borderRadius: 2 }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>ID Nœud</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Type de Ressource</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Rendement</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Localisation</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Statut Régénération</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {nodes.map((row) => (
                <TableRow key={row.id} hover>
                  <TableCell sx={{ color: '#cbd5e1', fontWeight: 'bold' }}>#{row.id}</TableCell>
                  <TableCell sx={{ color: '#f8fafc', fontWeight: 'bold' }}>{row.type}</TableCell>
                  <TableCell sx={{ width: 140 }}>
                    <Box display="flex" alignItems="center" gap={1}>
                      <LinearProgress
                        variant="determinate"
                        value={(row.currentYield / row.maxYield) * 100}
                        color={row.currentYield === 0 ? 'error' : row.currentYield < row.maxYield ? 'warning' : 'success'}
                        sx={{ flexGrow: 1, height: 6, borderRadius: 3 }}
                      />
                      <Typography variant="caption" color="text.secondary">
                        {row.currentYield}/{row.maxYield}
                      </Typography>
                    </Box>
                  </TableCell>
                  <TableCell sx={{ color: '#94a3b8', fontFamily: 'monospace', fontSize: '0.75rem' }}>{row.location}</TableCell>
                  <TableCell>
                    <Chip
                      icon={<CheckCircle style={{ fontSize: 14 }} />}
                      label={row.status}
                      size="small"
                      color={row.currentYield === 0 ? 'error' : row.currentYield < row.maxYield ? 'warning' : 'success'}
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
