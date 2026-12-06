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
} from '@mui/material';
import { Security, BugReport, Shield, Warning, Refresh, Gavel } from '@mui/icons-material';

interface HoneyTileBreachRecord {
  id: string;
  entityId: number;
  playerName: string;
  honeyTileId: number;
  location: string;
  timestamp: string;
  sanctionStatus: string;
}

export const HoneyTileMonitor: React.FC = () => {
  const [breaches, setBreaches] = useState<HoneyTileBreachRecord[]>([
    {
      id: 'br-101',
      entityId: 9901,
      playerName: 'ShadowCheater99',
      honeyTileId: 9001,
      location: '(51.2, 10.0, 50.1) [Rocher Géant Nord]',
      timestamp: '2026-08-01 10:55:12',
      sanctionStatus: 'Sanction Niveau 3 (Quarantaine)',
    },
    {
      id: 'br-102',
      entityId: 9904,
      playerName: 'NoclipMaster',
      honeyTileId: 9005,
      location: '(-12.4, -4.5, 120.0) [Mur Donjon 2]',
      timestamp: '2026-08-01 11:02:40',
      sanctionStatus: 'Sanction Niveau 3 (Bannissement Auto)',
    },
  ]);

  return (
    <Card className="premium-card" sx={{ p: 2, bgcolor: 'rgba(15, 23, 42, 0.85)', borderRadius: 2 }}>
      <CardContent>
        <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
          <Stack direction="row" spacing={1} alignItems="center">
            <Security color="error" />
            <Typography variant="h6" fontWeight="bold">
              Moniteur Anti-Triche HoneyTiles & Pièges Infaillibles
            </Typography>
          </Stack>
          <Button
            size="small"
            variant="outlined"
            color="primary"
            startIcon={<Refresh />}
            onClick={() => {
              // Refresh action
            }}
          >
            Actualiser
          </Button>
        </Box>

        <Alert severity="info" sx={{ mb: 2, bgcolor: 'rgba(2, 132, 199, 0.15)', color: '#38bdf8' }}>
          Les <strong>HoneyTiles</strong> sont des volumes pièges invisibles serveur-side intégrés au milieu des décors solides. Tout franchissement déclenche immédiatement une sanction serveur irréfutable (Sanction Niveau 3 / Phasing de Quarantaine).
        </Alert>

        <TableContainer component={Paper} sx={{ bgcolor: 'rgba(5, 10, 25, 0.6)', borderRadius: 2 }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Horodatage</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Joueur (EntityId)</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Piège Touché</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Position Noclip</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Statut Sanction</TableCell>
                <TableCell align="right" sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Action</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {breaches.map((row) => (
                <TableRow key={row.id} hover>
                  <TableCell sx={{ color: '#cbd5e1', fontSize: '0.8rem' }}>{row.timestamp}</TableCell>
                  <TableCell sx={{ color: '#f8fafc', fontWeight: 'bold' }}>
                    {row.playerName} <Typography component="span" variant="caption" color="text.secondary">({row.entityId})</Typography>
                  </TableCell>
                  <TableCell sx={{ color: '#f43f5e' }}>HoneyTile #{row.honeyTileId}</TableCell>
                  <TableCell sx={{ color: '#cbd5e1', fontFamily: 'monospace', fontSize: '0.75rem' }}>{row.location}</TableCell>
                  <TableCell>
                    <Chip
                      icon={<Gavel style={{ fontSize: 14 }} />}
                      label={row.sanctionStatus}
                      size="small"
                      color="error"
                      variant="outlined"
                    />
                  </TableCell>
                  <TableCell align="right">
                    <Button size="small" color="error" variant="contained">
                      Inspecter
                    </Button>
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
