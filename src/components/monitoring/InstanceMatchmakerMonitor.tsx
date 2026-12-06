import React, { useState, useEffect } from 'react';
import { Box, Paper, Typography, Chip, Button, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, LinearProgress, Grid } from '@mui/material';
import ShieldIcon from '@mui/icons-material/Shield';
import LocalHospitalIcon from '@mui/icons-material/LocalHospital';
import FlashOnIcon from '@mui/icons-material/FlashOn';
import GroupsIcon from '@mui/icons-material/Groups';

interface QueueTicket {
  playerId: number;
  name: string;
  role: 'Tank' | 'Healer' | 'DPS';
  itemLevel: number;
  waitTimeSec: number;
}

interface FormedGroup {
  id: number;
  tankName: string;
  healerName: string;
  dpsNames: string[];
  avgItemLevel: number;
}

export const InstanceMatchmakerMonitor: React.FC = () => {
  const [tickets] = useState<QueueTicket[]>([
    { playerId: 101, name: 'Paladin Arthur', role: 'Tank', itemLevel: 845, waitTimeSec: 12 },
    { playerId: 102, name: 'Prêtresse Yseria', role: 'Healer', itemLevel: 850, waitTimeSec: 8 },
    { playerId: 103, name: 'Chasseur Vane', role: 'DPS', itemLevel: 838, waitTimeSec: 45 },
    { playerId: 104, name: 'Mage Kael', role: 'DPS', itemLevel: 860, waitTimeSec: 32 },
    { playerId: 105, name: 'Voleur Shadow', role: 'DPS', itemLevel: 840, waitTimeSec: 50 },
  ]);

  const [formedGroups, setFormedGroups] = useState<FormedGroup[]>([
    { id: 9001, tankName: 'Paladin Arthur', healerName: 'Prêtresse Yseria', dpsNames: ['Chasseur Vane', 'Mage Kael', 'Voleur Shadow'], avgItemLevel: 846 },
  ]);

  return (
    <Paper sx={{ p: 2.5, bgcolor: 'rgba(15, 23, 42, 0.85)', borderRadius: 3, border: '1px solid rgba(168, 85, 247, 0.3)' }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
        <Box display="flex" alignItems="center" gap={1.5}>
          <GroupsIcon sx={{ color: '#a855f7' }} />
          <Typography variant="h6" fontWeight="bold" color="#fff">
            Moteur de Matchmaking Donjons 5 Joueurs (`InstanceMatchmaker`)
          </Typography>
        </Box>
        <Chip label="Matchmaking O(1) Composition Sainte Trinité" size="small" sx={{ bgcolor: 'rgba(168,85,247,0.15)', color: '#a855f7', border: '1px solid #a855f7' }} />
      </Box>

      {/* Role Counts Header */}
      <Grid container spacing={2} mb={2}>
        <Grid size={{ xs: 4 }}>
          <Paper sx={{ p: 1.5, bgcolor: 'rgba(2, 6, 16, 0.6)', border: '1px solid rgba(56,189,248,0.2)', textAlign: 'center' }}>
            <ShieldIcon sx={{ color: '#38bdf8' }} />
            <Typography variant="body2" color="#fff" fontWeight="bold">Tanks en File: 1</Typography>
          </Paper>
        </Grid>
        <Grid size={{ xs: 4 }}>
          <Paper sx={{ p: 1.5, bgcolor: 'rgba(2, 6, 16, 0.6)', border: '1px solid rgba(16,185,129,0.2)', textAlign: 'center' }}>
            <LocalHospitalIcon sx={{ color: '#10b981' }} />
            <Typography variant="body2" color="#fff" fontWeight="bold">Healers en File: 1</Typography>
          </Paper>
        </Grid>
        <Grid size={{ xs: 4 }}>
          <Paper sx={{ p: 1.5, bgcolor: 'rgba(2, 6, 16, 0.6)', border: '1px solid rgba(239,68,68,0.2)', textAlign: 'center' }}>
            <FlashOnIcon sx={{ color: '#ef4444' }} />
            <Typography variant="body2" color="#fff" fontWeight="bold">DPS en File: 3</Typography>
          </Paper>
        </Grid>
      </Grid>

      {/* Formed Groups List */}
      <Typography variant="subtitle2" color="gray" mb={1}>
        Groupes de Donjon 5-Man Formés Récessifs:
      </Typography>
      <TableContainer component={Paper} sx={{ bgcolor: 'rgba(2, 6, 16, 0.6)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: 2 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>ID Groupe</TableCell>
              <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Tank (1)</TableCell>
              <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Soigneur (1)</TableCell>
              <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>DPS (3)</TableCell>
              <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Niveau d'Objet Moyen</TableCell>
              <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Statut Instance</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {formedGroups.map((grp) => (
              <TableRow key={grp.id}>
                <TableCell sx={{ color: '#fff', fontWeight: 'bold' }}>#{grp.id}</TableCell>
                <TableCell sx={{ color: '#38bdf8' }}>{grp.tankName}</TableCell>
                <TableCell sx={{ color: '#10b981' }}>{grp.healerName}</TableCell>
                <TableCell sx={{ color: '#ef4444' }}>{grp.dpsNames.join(', ')}</TableCell>
                <TableCell sx={{ color: '#f59e0b', fontWeight: 'bold' }}>iLvl {grp.avgItemLevel}</TableCell>
                <TableCell>
                  <Chip label="Prêt pour Téléportation" size="small" sx={{ bgcolor: 'rgba(16,185,129,0.15)', color: '#10b981' }} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  );
};

export default InstanceMatchmakerMonitor;
