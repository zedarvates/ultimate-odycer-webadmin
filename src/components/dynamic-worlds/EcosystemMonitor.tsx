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
} from '@mui/material';
import { Pets, CompareArrows, WbSunny, Opacity, Refresh, Landscape } from '@mui/icons-material';

interface BiomeStatus {
  id: string;
  name: string;
  temperatureK: number;
  humidity: number;
  hospitalityScore: number;
  population: number;
  migratingStatus: string;
}

export const EcosystemMonitor: React.FC = () => {
  const [biomes, setBiomes] = useState<BiomeStatus[]>([
    {
      id: 'b-01',
      name: 'Plaines Tempérées',
      temperatureK: 294.5,
      humidity: 0.55,
      hospitalityScore: 0.95,
      population: 420,
      migratingStatus: 'Stable (Accueil de troupeaux)',
    },
    {
      id: 'b-02',
      name: 'Désert d’Ash',
      temperatureK: 382.0,
      humidity: 0.04,
      hospitalityScore: 0.05,
      population: 15,
      migratingStatus: 'Migration vers Plaines Tempérées (-50/min)',
    },
    {
      id: 'b-03',
      name: 'Toundra Glaciale',
      temperatureK: 215.0,
      humidity: 0.30,
      hospitalityScore: 0.20,
      population: 40,
      migratingStatus: 'Migration vers Forêt Boréale (-25/min)',
    },
  ]);

  return (
    <Card className="premium-card" sx={{ p: 2, bgcolor: 'rgba(15, 23, 42, 0.85)', borderRadius: 2 }}>
      <CardContent>
        <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
          <Stack direction="row" spacing={1} alignItems="center">
            <Pets color="primary" />
            <Typography variant="h6" fontWeight="bold">
              Moniteur d’Écosystème & Migrations Dynamiques
            </Typography>
          </Stack>
          <Button
            size="small"
            variant="outlined"
            color="primary"
            startIcon={<Refresh />}
            onClick={() => {
              // Refresh ecosystem data
            }}
          >
            Actualiser
          </Button>
        </Box>

        <TableContainer component={Paper} sx={{ bgcolor: 'rgba(5, 10, 25, 0.6)', borderRadius: 2 }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Biome</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Température</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Humidité</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Hospitalité</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Population</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Flux de Migration</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {biomes.map((row) => (
                <TableRow key={row.id} hover>
                  <TableCell sx={{ color: '#f8fafc', fontWeight: 'bold' }}>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Landscape style={{ fontSize: 16, color: '#38bdf8' }} />
                      <Typography variant="body2">{row.name}</Typography>
                    </Stack>
                  </TableCell>
                  <TableCell sx={{ color: row.temperatureK > 350 ? '#f43f5e' : row.temperatureK < 230 ? '#38bdf8' : '#cbd5e1' }}>
                    {row.temperatureK.toFixed(1)} K
                  </TableCell>
                  <TableCell sx={{ color: '#cbd5e1' }}>{(row.humidity * 100).toFixed(0)}%</TableCell>
                  <TableCell sx={{ width: 140 }}>
                    <Box display="flex" alignItems="center" gap={1}>
                      <LinearProgress
                        variant="determinate"
                        value={row.hospitalityScore * 100}
                        color={row.hospitalityScore > 0.6 ? 'success' : row.hospitalityScore > 0.3 ? 'warning' : 'error'}
                        sx={{ flexGrow: 1, height: 6, borderRadius: 3 }}
                      />
                      <Typography variant="caption" color="text.secondary">
                        {(row.hospitalityScore * 100).toFixed(0)}%
                      </Typography>
                    </Box>
                  </TableCell>
                  <TableCell sx={{ color: '#f8fafc', fontWeight: 'bold' }}>{row.population} individus</TableCell>
                  <TableCell>
                    <Chip
                      icon={<CompareArrows style={{ fontSize: 14 }} />}
                      label={row.migratingStatus}
                      size="small"
                      color={row.hospitalityScore < 0.3 ? 'warning' : 'success'}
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
