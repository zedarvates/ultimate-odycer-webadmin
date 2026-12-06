import React, { useState } from 'react';
import { Box, Paper, Typography, Chip, Button, Stack, Grid, LinearProgress } from '@mui/material';
import ShieldMoonIcon from '@mui/icons-material/ShieldMoon';
import MilitaryTechIcon from '@mui/icons-material/MilitaryTech';
import DomainIcon from '@mui/icons-material/Domain';
import SportsMmaIcon from '@mui/icons-material/SportsMma';
import AccountBalanceIcon from '@mui/icons-material/AccountBalance';

export const Phase10EngineAdvancedMonitor: React.FC = () => {
  // 1. Dynasty Warfare Morale Engine State
  const [attackerMorale, setAttackerMorale] = useState<number>(95);
  const [damageMultiplier, setDamageMultiplier] = useState<number>(1.3);

  // 2. Town City Sector Conquest State
  const [sectorOwner, setSectorOwner] = useState<string>('Faction Attaquant (#1)');

  // 3. Siege Equipment Breach Manager State
  const [batteringRamProgress, setBatteringRamProgress] = useState<number>(85);

  // 4. Supreme Commander Boss AI State
  const [tacticalOrder, setTacticalOrder] = useState<string>('ALL_OUT_CHARGE');
  const [isCommanderDefeated, setIsCommanderDefeated] = useState<boolean>(false);

  // 5. Settlement War Loot Tax System State
  const [conquestGoldReward, setConquestGoldReward] = useState<number>(150000);

  return (
    <Paper sx={{ p: 2.5, bgcolor: 'rgba(15, 23, 42, 0.85)', borderRadius: 3, border: '1px solid rgba(239, 68, 68, 0.3)' }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={2.5}>
        <Box display="flex" alignItems="center" gap={1.5}>
          <MilitaryTechIcon sx={{ color: '#ef4444' }} />
          <Typography variant="h6" fontWeight="bold" color="#fff">
            Télémétrie Moteur Phase 10 (`DynastyMorale`, `SectorConquest`, `SiegeEquipment`, `SupremeCommander`, `LootTax`)
          </Typography>
        </Box>
        <Chip label="Guerre Dynastique Active" size="small" sx={{ bgcolor: 'rgba(239,68,68,0.15)', color: '#ef4444', border: '1px solid #ef4444' }} />
      </Box>

      <Grid container spacing={2.5}>
        {/* 1. Dynasty Warfare Morale Engine */}
        <Grid size={{ xs: 12, md: 4 }}>
          <Paper sx={{ p: 2, bgcolor: 'rgba(2, 6, 16, 0.7)', borderRadius: 2, border: '1px solid rgba(255,255,255,0.08)', height: '100%' }}>
            <Box display="flex" alignItems="center" gap={1} mb={1}>
              <ShieldMoonIcon sx={{ color: '#ef4444' }} />
              <Typography variant="subtitle2" color="#fff" fontWeight="bold">1. Moteur de Moral Dynastique (`DynastyMorale`)</Typography>
            </Box>
            <Typography variant="caption" color="gray" display="block" mb={1}>
              Moral Attaquants: {attackerMorale}% (Multiplicateur Dégâts: x{damageMultiplier.toFixed(2)})
            </Typography>
            <LinearProgress variant="determinate" value={attackerMorale} sx={{ height: 6, borderRadius: 3, bgcolor: 'rgba(255,255,255,0.1)', '& .MuiLinearProgress-bar': { bgcolor: '#ef4444' } }} />
          </Paper>
        </Grid>

        {/* 2. Town City Sector Conquest */}
        <Grid size={{ xs: 12, md: 4 }}>
          <Paper sx={{ p: 2, bgcolor: 'rgba(2, 6, 16, 0.7)', borderRadius: 2, border: '1px solid rgba(255,255,255,0.08)', height: '100%' }}>
            <Box display="flex" alignItems="center" gap={1} mb={1}>
              <DomainIcon sx={{ color: '#38bdf8' }} />
              <Typography variant="subtitle2" color="#fff" fontWeight="bold">2. Conquête de Secteurs Urbains (`North Gate`)</Typography>
            </Box>
            <Typography variant="caption" color="gray" display="block" mb={1}>
              Contrôleur Actuel: {sectorOwner}
            </Typography>
            <Chip label="Secteur Fortifié Capturé" size="small" sx={{ bgcolor: 'rgba(56,189,248,0.15)', color: '#38bdf8' }} />
          </Paper>
        </Grid>

        {/* 3. Siege Equipment Breach Manager */}
        <Grid size={{ xs: 12, md: 4 }}>
          <Paper sx={{ p: 2, bgcolor: 'rgba(2, 6, 16, 0.7)', borderRadius: 2, border: '1px solid rgba(255,255,255,0.08)', height: '100%' }}>
            <Box display="flex" alignItems="center" gap={1} mb={1}>
              <SportsMmaIcon sx={{ color: '#f59e0b' }} />
              <Typography variant="subtitle2" color="#fff" fontWeight="bold">3. Progression Béliers & Machines de Siège</Typography>
            </Box>
            <Typography variant="caption" color="gray" display="block" mb={1}>
              Avancement Enfoncement Porte: {batteringRamProgress}%
            </Typography>
            <LinearProgress variant="determinate" value={batteringRamProgress} sx={{ height: 6, borderRadius: 3, bgcolor: 'rgba(255,255,255,0.1)', '& .MuiLinearProgress-bar': { bgcolor: '#f59e0b' } }} />
          </Paper>
        </Grid>

        {/* 4. Supreme Commander Boss AI */}
        <Grid size={{ xs: 12, md: 6 }}>
          <Paper sx={{ p: 2, bgcolor: 'rgba(2, 6, 16, 0.7)', borderRadius: 2, border: '1px solid rgba(255,255,255,0.08)' }}>
            <Box display="flex" alignItems="center" gap={1} mb={1}>
              <MilitaryTechIcon sx={{ color: isCommanderDefeated ? '#ef4444' : '#a855f7' }} />
              <Typography variant="subtitle2" color="#fff" fontWeight="bold">4. IA Commandant Suprême (« Lu Bu General »)</Typography>
            </Box>
            <Typography variant="caption" color="gray" display="block" mb={1}>
              Ordre Tactique Général: <strong style={{ color: '#a855f7' }}>{tacticalOrder}</strong>
            </Typography>
            <Chip
              label={isCommanderDefeated ? 'COMMANDANT VAINCU (VICTOIRE DE SIEGE)' : 'Commandant au Combat'}
              size="small"
              sx={{ bgcolor: isCommanderDefeated ? 'rgba(239,68,68,0.2)' : 'rgba(168,85,247,0.15)', color: isCommanderDefeated ? '#ef4444' : '#a855f7' }}
            />
          </Paper>
        </Grid>

        {/* 5. Settlement War Loot Tax System */}
        <Grid size={{ xs: 12, md: 6 }}>
          <Paper sx={{ p: 2, bgcolor: 'rgba(2, 6, 16, 0.7)', borderRadius: 2, border: '1px solid rgba(255,255,255,0.08)' }}>
            <Box display="flex" alignItems="center" gap={1} mb={1}>
              <AccountBalanceIcon sx={{ color: '#10b981' }} />
              <Typography variant="subtitle2" color="#fff" fontWeight="bold">5. Distribution Taxes & Butin de Conquête (`LootTax`)</Typography>
            </Box>
            <Typography variant="caption" color="gray" display="block" mb={1}>
              Trésor Attribué à la Guilde Conquérante (#999): {conquestGoldReward.toLocaleString()} Po
            </Typography>
            <Chip label="Distribution Trésorerie Guilde OK" size="small" sx={{ bgcolor: 'rgba(16,185,129,0.15)', color: '#10b981' }} />
          </Paper>
        </Grid>
      </Grid>
    </Paper>
  );
};

export default Phase10EngineAdvancedMonitor;
