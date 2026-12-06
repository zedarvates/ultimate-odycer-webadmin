import React, { useState, useEffect } from 'react';
import { Box, Paper, Typography, Chip, Button, Stack, Grid, LinearProgress, Alert } from '@mui/material';
import SpeedIcon from '@mui/icons-material/Speed';
import HourglassTopIcon from '@mui/icons-material/HourglassTop';
import BlurOnIcon from '@mui/icons-material/BlurOn';
import MailOutlineIcon from '@mui/icons-material/MailOutline';
import HistoryIcon from '@mui/icons-material/History';

export const Phase6EngineAdvancedTelemetry: React.FC = () => {
  // 1. Time Dilation Engine State
  const [tidiFactor, setTidiFactor] = useState<number>(1.0);
  const [tickMs, setTickMs] = useState<number>(42.0);

  // 2. Spatial Ghost Replication State
  const [ghostEntitiesCount, setGhostEntitiesCount] = useState<number>(18);
  const [borderDistanceM, setBorderDistanceM] = useState<number>(34.2);

  // 3. Lockless Actor Mailbox State
  const [mailboxCount, setMailboxCount] = useState<number>(128);

  // 4. Rollback Prediction State
  const [rollbackTick, setRollbackTick] = useState<number>(1420);
  const [reconciledLatencyMs, setReconciledLatencyMs] = useState<number>(16.4);

  useEffect(() => {
    const interval = setInterval(() => {
      // Simulate slight dynamic variation
      const randomTick = 40 + Math.random() * 15;
      setTickMs(randomTick);
      if (randomTick > 48.0) {
        setTidiFactor(Math.max(0.4, 0.85 / (randomTick / 50.0)));
      } else {
        setTidiFactor((prev) => Math.min(1.0, prev + 0.02));
      }
      setMailboxCount((prev) => (prev + Math.floor(Math.random() * 10) - 4) % 1024);
      setRollbackTick((prev) => prev + 1);
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  return (
    <Paper sx={{ p: 2.5, bgcolor: 'rgba(5, 12, 28, 0.9)', borderRadius: 3, border: '1px solid rgba(236, 72, 153, 0.3)' }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={2.5}>
        <Box display="flex" alignItems="center" gap={1.5}>
          <HourglassTopIcon sx={{ color: '#ec4899' }} />
          <Typography variant="h6" fontWeight="bold" color="#fff">
            Télémétrie Moteur Avancée Phase 6 (`TimeDilation`, `GhostReplication`, `LocklessActor`, `Rollback`)
          </Typography>
        </Box>
        <Chip
          label={tidiFactor < 1.0 ? `TiDi Actif: ${(tidiFactor * 100).toFixed(0)}% Vitesse` : 'Simulation 100% Nominale (20 Hz)'}
          size="small"
          sx={{
            bgcolor: tidiFactor < 1.0 ? 'rgba(236, 72, 153, 0.2)' : 'rgba(16, 185, 129, 0.15)',
            color: tidiFactor < 1.0 ? '#ec4899' : '#10b981',
            border: `1px solid ${tidiFactor < 1.0 ? '#ec4899' : '#10b981'}`,
          }}
        />
      </Box>

      <Grid container spacing={2.5}>
        {/* 1. Time Dilation Engine (Eve Online Pattern) */}
        <Grid size={{ xs: 12, md: 6 }}>
          <Paper sx={{ p: 2, bgcolor: 'rgba(2, 6, 16, 0.7)', borderRadius: 2, border: '1px solid rgba(255,255,255,0.08)' }}>
            <Box display="flex" alignItems="center" gap={1} mb={1}>
              <HourglassTopIcon sx={{ color: '#ec4899', fontSize: 20 }} />
              <Typography variant="subtitle2" color="#fff" fontWeight="bold">
                1. Dilatation Temporelle Dynamique (`TimeDilationEngine`)
              </Typography>
            </Box>
            <Typography variant="caption" color="gray" display="block" mb={1}>
              Durée du dernier Tick: {tickMs.toFixed(1)}ms / 50.0ms Cible
            </Typography>
            <LinearProgress
              variant="determinate"
              value={Math.min(100, (tickMs / 50.0) * 100)}
              sx={{
                height: 8,
                borderRadius: 4,
                bgcolor: 'rgba(255,255,255,0.08)',
                '& .MuiLinearProgress-bar': { bgcolor: tickMs > 45 ? '#ec4899' : '#10b981' },
              }}
            />
          </Paper>
        </Grid>

        {/* 2. Spatial Ghost Replication */}
        <Grid size={{ xs: 12, md: 6 }}>
          <Paper sx={{ p: 2, bgcolor: 'rgba(2, 6, 16, 0.7)', borderRadius: 2, border: '1px solid rgba(255,255,255,0.08)' }}>
            <Box display="flex" alignItems="center" gap={1} mb={1}>
              <BlurOnIcon sx={{ color: '#38bdf8', fontSize: 20 }} />
              <Typography variant="subtitle2" color="#fff" fontWeight="bold">
                2. Réplication Fantôme de Frontière (`SpatialGhostReplication`)
              </Typography>
            </Box>
            <Stack direction="row" spacing={2} justifyContent="space-between">
              <Typography variant="caption" color="gray">Entités Fantômes Répliquées: {ghostEntitiesCount}</Typography>
              <Typography variant="caption" color="#38bdf8">Seuil de Proximité: &le; 50m ({borderDistanceM}m actuels)</Typography>
            </Stack>
          </Paper>
        </Grid>

        {/* 3. Lockless Actor Mailbox */}
        <Grid size={{ xs: 12, md: 6 }}>
          <Paper sx={{ p: 2, bgcolor: 'rgba(2, 6, 16, 0.7)', borderRadius: 2, border: '1px solid rgba(255,255,255,0.08)' }}>
            <Box display="flex" alignItems="center" gap={1} mb={1}>
              <MailOutlineIcon sx={{ color: '#f59e0b', fontSize: 20 }} />
              <Typography variant="subtitle2" color="#fff" fontWeight="bold">
                3. Boîte aux Lettres Acteur Sans Verrou (`LocklessActorMailbox`)
              </Typography>
            </Box>
            <Typography variant="caption" color="gray" display="block" mb={1}>
              Occupation du Ring Buffer Atomic MPSC: {mailboxCount} / 1024 Messages
            </Typography>
            <LinearProgress
              variant="determinate"
              value={(mailboxCount / 1024) * 100}
              sx={{
                height: 8,
                borderRadius: 4,
                bgcolor: 'rgba(255,255,255,0.08)',
                '& .MuiLinearProgress-bar': { bgcolor: '#f59e0b' },
              }}
            />
          </Paper>
        </Grid>

        {/* 4. Rollback Prediction Reconciler */}
        <Grid size={{ xs: 12, md: 6 }}>
          <Paper sx={{ p: 2, bgcolor: 'rgba(2, 6, 16, 0.7)', borderRadius: 2, border: '1px solid rgba(255,255,255,0.08)' }}>
            <Box display="flex" alignItems="center" gap={1} mb={1}>
              <HistoryIcon sx={{ color: '#10b981', fontSize: 20 }} />
              <Typography variant="subtitle2" color="#fff" fontWeight="bold">
                4. Réconciliateur de Prédiction Rollback (`RollbackPredictionReconciler`)
              </Typography>
            </Box>
            <Stack direction="row" spacing={2} justifyContent="space-between">
              <Typography variant="caption" color="gray">Tick Instantané Enregistré: #{rollbackTick}</Typography>
              <Typography variant="caption" color="#10b981">Réconciliation Réseau: {reconciledLatencyMs}ms</Typography>
            </Stack>
          </Paper>
        </Grid>
      </Grid>
    </Paper>
  );
};

export default Phase6EngineAdvancedTelemetry;
