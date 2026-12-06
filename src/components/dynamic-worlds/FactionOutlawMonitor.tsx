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
import { LocalPolice, Group, Warning, Shield, Refresh, CheckCircle } from '@mui/icons-material';

interface OutlawPresenceRecord {
  id: number;
  playerName: string;
  factionName: string;
  points: number;
  standing: string;
  location: string;
  guardResponse: string;
}

export const FactionOutlawMonitor: React.FC = () => {
  const [outlaws, setOutlaws] = useState<OutlawPresenceRecord[]>([
    {
      id: 901,
      playerName: 'ShadowPirate99',
      factionName: 'Cartel des Cendres',
      points: -4500,
      standing: 'Hors-la-loi (Outlaw)',
      location: 'Port Neutre d’Aethel [Quai 4]',
      guardResponse: 'Attaque immédiate par les gardes',
    },
    {
      id: 902,
      playerName: 'RedBlade_V',
      factionName: 'Guilde des Marchands',
      points: -1200,
      standing: 'Hostile',
      location: 'Outpost Sud [Entrée]',
      guardResponse: 'Surveillance & Mise en garde',
    },
    {
      id: 903,
      playerName: 'Paladin_Hero',
      factionName: 'Ordre Céleste',
      points: 7500,
      standing: 'Honoré (Honored)',
      location: 'Capitale d’Odycer',
      guardResponse: 'Accès privilégié aux marchands',
    },
  ]);

  return (
    <Card className="premium-card" sx={{ p: 2, bgcolor: 'rgba(15, 23, 42, 0.85)', borderRadius: 2 }}>
      <CardContent>
        <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
          <Stack direction="row" spacing={1} alignItems="center">
            <LocalPolice color="error" />
            <Typography variant="h6" fontWeight="bold">
              Réputation de Factions & Gardes Neutres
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
                Distribution des Réputations Joueurs
              </Typography>
              <Typography variant="h4" fontWeight="bold" color="#38bdf8">
                82% Neutre / Honoré
              </Typography>
              <Typography variant="caption" color="text.secondary">
                18% de joueurs au statut Hostile ou Hors-la-loi traqués par les gardes d'avant-postes.
              </Typography>
            </Paper>
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <Paper sx={{ p: 2, bgcolor: 'rgba(5, 10, 25, 0.6)', borderRadius: 2 }}>
              <Typography variant="subtitle2" color="text.secondary" gutterBottom>
                Interventions de Gardes Neutres (24h)
              </Typography>
              <Typography variant="h4" fontWeight="bold" color="#f43f5e">
                34 Interceptions
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Riposte automatique des gardes contre les intrus Outlaw dans les ports neutres.
              </Typography>
            </Paper>
          </Grid>
        </Grid>

        <Typography variant="subtitle2" fontWeight="bold" gutterBottom mt={2}>
          Joueurs Détectés Près des Avant-Postes Neutres :
        </Typography>

        <TableContainer component={Paper} sx={{ bgcolor: 'rgba(5, 10, 25, 0.6)', borderRadius: 2 }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>ID</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Nom Joueur</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Faction Principale</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Points de Réputation</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Statut de Réputation</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Localisation</TableCell>
                <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Réaction des Gardes</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {outlaws.map((row) => (
                <TableRow key={row.id} hover>
                  <TableCell sx={{ color: '#cbd5e1', fontWeight: 'bold' }}>#{row.id}</TableCell>
                  <TableCell sx={{ color: '#f8fafc', fontWeight: 'bold' }}>{row.playerName}</TableCell>
                  <TableCell sx={{ color: '#38bdf8' }}>{row.factionName}</TableCell>
                  <TableCell sx={{ color: row.points < 0 ? '#f43f5e' : '#00ff88', fontWeight: 'bold' }}>
                    {row.points > 0 ? `+${row.points}` : row.points} pts
                  </TableCell>
                  <TableCell>
                    <Chip
                      icon={row.points < -3000 ? <Warning style={{ fontSize: 14 }} /> : <Shield style={{ fontSize: 14 }} />}
                      label={row.standing}
                      size="small"
                      color={row.points < -3000 ? 'error' : row.points < 0 ? 'warning' : 'success'}
                      variant="outlined"
                    />
                  </TableCell>
                  <TableCell sx={{ color: '#94a3b8', fontSize: '0.8rem' }}>{row.location}</TableCell>
                  <TableCell sx={{ color: row.points < -3000 ? '#f43f5e' : '#cbd5e1', fontWeight: row.points < -3000 ? 'bold' : 'normal', fontSize: '0.8rem' }}>
                    {row.guardResponse}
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
