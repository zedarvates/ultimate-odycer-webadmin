import React, { useState } from 'react';
import { Box, Paper, Typography, Chip, Button, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Grid } from '@mui/material';
import CloudSyncIcon from '@mui/icons-material/CloudSync';
import StormIcon from '@mui/icons-material/Storm';
import SportsKabaddiIcon from '@mui/icons-material/SportsKabaddi';

interface EventFrame {
  type: 'thunderstorm' | 'sandstorm' | 'blizzard' | 'zone_invasion' | 'world_boss_spawn';
  zoneId: number;
  intensityPct: number;
  hexFrame: string;
}

export const WorldEventSyncMonitor: React.FC = () => {
  const [frames] = useState<EventFrame[]>([
    { type: 'sandstorm', zoneId: 402, intensityPct: 85, hexFrame: '02-01-92-55' },
    { type: 'zone_invasion', zoneId: 105, intensityPct: 100, hexFrame: '04-00-69-64' },
    { type: 'world_boss_spawn', zoneId: 777, intensityPct: 90, hexFrame: '05-03-09-5a' },
  ]);

  return (
    <Paper sx={{ p: 2.5, bgcolor: 'rgba(15, 23, 42, 0.85)', borderRadius: 3, border: '1px solid rgba(245, 158, 11, 0.3)' }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
        <Box display="flex" alignItems="center" gap={1.5}>
          <CloudSyncIcon sx={{ color: '#f59e0b' }} />
          <Typography variant="h6" fontWeight="bold" color="#fff">
            Synchronisation Compacte des Événements Mondiaux (`WorldEventSync` - 4-Byte Packed Frame)
          </Typography>
        </Box>
        <Chip label="Bande Passante Zéro-Gaspillage (32-bits UDP)" size="small" sx={{ bgcolor: 'rgba(245,158,11,0.15)', color: '#f59e0b', border: '1px solid #f59e0b' }} />
      </Box>

      {/* Frame Table */}
      <TableContainer component={Paper} sx={{ bgcolor: 'rgba(2, 6, 16, 0.6)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: 2 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Type Événement</TableCell>
              <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>ID Zone Cible</TableCell>
              <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Intensité (%)</TableCell>
              <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>TRAME BINAIRE PACKED (4-Bytes Hex)</TableCell>
              <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Statut Diffusion</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {frames.map((f, idx) => (
              <TableRow key={idx}>
                <TableCell sx={{ color: '#fff', fontWeight: 'bold' }}>{f.type.toUpperCase()}</TableCell>
                <TableCell sx={{ color: '#38bdf8' }}>Zone #{f.zoneId}</TableCell>
                <TableCell sx={{ color: '#f59e0b', fontWeight: 'bold' }}>{f.intensityPct}%</TableCell>
                <TableCell sx={{ color: '#10b981', fontFamily: 'monospace', fontWeight: 'bold' }}>[{f.hexFrame}]</TableCell>
                <TableCell>
                  <Chip label="UDP Broadcast OK" size="small" sx={{ bgcolor: 'rgba(16,185,129,0.15)', color: '#10b981' }} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  );
};

export default WorldEventSyncMonitor;
