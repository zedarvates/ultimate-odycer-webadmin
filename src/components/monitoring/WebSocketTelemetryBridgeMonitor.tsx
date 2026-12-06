import React, { useState, useEffect } from 'react';
import { Box, Paper, Typography, Chip, Button, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Grid } from '@mui/material';
import CellTowerIcon from '@mui/icons-material/CellTower';
import ElectricalServicesIcon from '@mui/icons-material/ElectricalServices';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';

interface TelemetryFrame {
  id: number;
  eventType: 'Combat Log' | 'Anti-Cheat Alert' | 'Instance Event' | 'Boss Phase Change';
  timestamp: string;
  payload: string;
}

export const WebSocketTelemetryBridgeMonitor: React.FC = () => {
  const [connectedClients, setConnectedClients] = useState<number>(3);
  const [frames, setFrames] = useState<TelemetryFrame[]>([
    { id: 1, eventType: 'Anti-Cheat Alert', timestamp: '15:13:02', payload: '{"entity_id": 9901, "anomaly": "speed_hack", "speed": 45.2}' },
    { id: 2, eventType: 'Boss Phase Change', timestamp: '15:13:10', payload: '{"boss_id": 7001, "phase": 2, "health_pct": 75.0}' },
    { id: 3, eventType: 'Instance Event', timestamp: '15:13:25', payload: '{"instance_id": 105, "event": "dungeon_cleared", "reward_tier": "gold"}' },
  ]);

  useEffect(() => {
    const timer = setInterval(() => {
      const types: TelemetryFrame['eventType'][] = ['Combat Log', 'Anti-Cheat Alert', 'Instance Event', 'Boss Phase Change'];
      const newType = types[Math.floor(Math.random() * types.length)];
      const now = new Date();
      const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`;

      setFrames((prev) => [
        { id: Date.now(), eventType: newType, timestamp: timeStr, payload: `{"tick": ${Math.floor(Math.random() * 5000)}, "event": "${newType}"}` },
        ...prev.slice(0, 7),
      ]);
    }, 3000);

    return () => clearInterval(timer);
  }, []);

  return (
    <Paper sx={{ p: 2.5, bgcolor: 'rgba(15, 23, 42, 0.85)', borderRadius: 3, border: '1px solid rgba(56, 189, 248, 0.3)' }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
        <Box display="flex" alignItems="center" gap={1.5}>
          <CellTowerIcon sx={{ color: '#38bdf8' }} />
          <Typography variant="h6" fontWeight="bold" color="#fff">
            Pont Réseau WebSocket Télémétrie Temps Réel (`WebSocketTelemetryBridge`)
          </Typography>
        </Box>
        <Chip
          icon={<ElectricalServicesIcon />}
          label={`${connectedClients} Clients WebAdmin Connectés (:5174 WS)`}
          size="small"
          sx={{ bgcolor: 'rgba(56,189,248,0.15)', color: '#38bdf8', border: '1px solid #38bdf8' }}
        />
      </Box>

      {/* Frame Table */}
      <TableContainer component={Paper} sx={{ bgcolor: 'rgba(2, 6, 16, 0.6)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: 2 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Horodatage</TableCell>
              <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Type d'Événement</TableCell>
              <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Contenu JSON du Message (Payload)</TableCell>
              <TableCell sx={{ color: '#94a3b8', fontWeight: 'bold' }}>Diffusion</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {frames.map((frame) => (
              <TableRow key={frame.id} hover>
                <TableCell sx={{ color: 'gray', fontFamily: 'monospace' }}>{frame.timestamp}</TableCell>
                <TableCell>
                  <Chip
                    label={frame.eventType}
                    size="small"
                    sx={{
                      bgcolor: frame.eventType === 'Anti-Cheat Alert' ? 'rgba(239,68,68,0.15)' : frame.eventType === 'Boss Phase Change' ? 'rgba(245,158,11,0.15)' : 'rgba(16,185,129,0.15)',
                      color: frame.eventType === 'Anti-Cheat Alert' ? '#ef4444' : frame.eventType === 'Boss Phase Change' ? '#f59e0b' : '#10b981',
                    }}
                  />
                </TableCell>
                <TableCell sx={{ color: '#38bdf8', fontFamily: 'monospace' }}>{frame.payload}</TableCell>
                <TableCell>
                  <Chip label="Dispatched WS" size="small" variant="outlined" sx={{ color: '#10b981', borderColor: 'rgba(16,185,129,0.3)' }} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  );
};

export default WebSocketTelemetryBridgeMonitor;
