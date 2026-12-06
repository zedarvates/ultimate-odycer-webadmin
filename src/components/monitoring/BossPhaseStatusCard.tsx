import React, { useState } from 'react';
import { Box, Paper, Typography, Chip, LinearProgress, Stack, Tooltip } from '@mui/material';
import ShieldIcon from '@mui/icons-material/Shield';
import FlashOnIcon from '@mui/icons-material/FlashOn';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';

interface BossPhaseState {
  bossName: string;
  currentHpPct: number;
  currentPhase: number;
  maxPhases: number;
  addsCount: number;
  isEnraged: boolean;
  damageMultiplier: number;
}

export const BossPhaseStatusCard: React.FC = () => {
  const [bossState] = useState<BossPhaseState>({
    bossName: 'Gardien de la Crypte (Instance #01)',
    currentHpPct: 42.5,
    currentPhase: 3,
    maxPhases: 4,
    addsCount: 3,
    isEnraged: false,
    damageMultiplier: 1.0,
  });

  const getPhaseColor = (phase: number) => {
    switch (phase) {
      case 1: return '#10b981';
      case 2: return '#38bdf8';
      case 3: return '#f59e0b';
      case 4: return '#ef4444';
      default: return '#38bdf8';
    }
  };

  return (
    <Paper sx={{ p: 2.5, bgcolor: 'rgba(15, 23, 42, 0.75)', borderRadius: 3, border: '1px solid rgba(239, 68, 68, 0.25)' }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={1.5}>
        <Box display="flex" alignItems="center" gap={1.5}>
          <ShieldIcon sx={{ color: '#ef4444' }} />
          <Typography variant="h6" fontWeight="bold" color="#fff">
            {bossState.bossName}
          </Typography>
        </Box>
        <Chip
          icon={<FlashOnIcon />}
          label={`Phase ${bossState.currentPhase} / ${bossState.maxPhases}`}
          size="small"
          sx={{
            bgcolor: `${getPhaseColor(bossState.currentPhase)}20`,
            color: getPhaseColor(bossState.currentPhase),
            border: `1px solid ${getPhaseColor(bossState.currentPhase)}`,
            fontWeight: 'bold',
          }}
        />
      </Box>

      {/* HP Bar */}
      <Box mb={2}>
        <Box display="flex" justifyContent="space-between" mb={0.5}>
          <Typography variant="caption" color="gray">Santé Restante (BossPhaseEngine)</Typography>
          <Typography variant="caption" fontWeight="bold" color={bossState.currentHpPct < 25 ? '#ef4444' : '#fff'}>
            {bossState.currentHpPct.toFixed(1)}%
          </Typography>
        </Box>
        <LinearProgress
          variant="determinate"
          value={bossState.currentHpPct}
          sx={{
            height: 10,
            borderRadius: 5,
            bgcolor: 'rgba(255,255,255,0.08)',
            '& .MuiLinearProgress-bar': {
              bgcolor: bossState.currentHpPct < 25 ? '#ef4444' : '#f59e0b',
              borderRadius: 5,
            },
          }}
        />
      </Box>

      {/* Status Details */}
      <Stack direction="row" spacing={2} justifyContent="space-between">
        <Paper sx={{ p: 1.5, flex: 1, bgcolor: 'rgba(2, 6, 16, 0.6)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: 2 }}>
          <Typography variant="caption" color="gray" display="block">Sbires Invoqués (Pack Threat)</Typography>
          <Typography variant="body1" fontWeight="bold" color="#f59e0b">
            {bossState.addsCount} Mobs Raccordés (Aggro 100%)
          </Typography>
        </Paper>

        <Paper sx={{ p: 1.5, flex: 1, bgcolor: 'rgba(2, 6, 16, 0.6)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: 2 }}>
          <Typography variant="caption" color="gray" display="block">Multiplicateur Dégâts</Typography>
          <Typography variant="body1" fontWeight="bold" color={bossState.isEnraged ? '#ef4444' : '#10b981'}>
            x{bossState.damageMultiplier.toFixed(1)} {bossState.isEnraged ? '(ENRAGÉ!)' : '(Standard)'}
          </Typography>
        </Paper>
      </Stack>
    </Paper>
  );
};
