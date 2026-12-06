import React, { useState, useEffect, useCallback } from 'react';
import {
  Box,
  Typography,
  Grid,
  Paper,
  Slider,
  Button,
  Alert,
} from '@mui/material';
import {
  TrendingUp as XpIcon,
  MonetizationOn as EconomyIcon,
  Bolt as CombatIcon,
  Save as SaveIcon,
  Restore as ResetIcon,
} from '@mui/icons-material';
import { apiService } from '../../services/api';
import type { GameRules } from '../../types/api';
import { useSnackbar } from 'notistack';

const LiveBalancer: React.FC = () => {
  const { enqueueSnackbar } = useSnackbar();
  const [rules, setRules] = useState<GameRules | null>(null);
  const [loadError, setLoadError] = useState(false);

  const fetchRules = useCallback(async () => {
    setLoadError(false);
    setRules(null);
    try {
      const currentRules = await apiService.getGameRules();
      setRules(currentRules);
    } catch (err) {
      console.error('Erreur règles:', err);
      setLoadError(true);
      enqueueSnackbar('Impossible de charger les règles du jeu', { variant: 'error' });
    }
  }, [enqueueSnackbar]);

  useEffect(() => {
    let active = true;

    void apiService.getGameRules()
      .then((currentRules) => {
        if (active) setRules(currentRules);
      })
      .catch((error: unknown) => {
        console.error('Erreur règles:', error);
        if (active) {
          setLoadError(true);
          enqueueSnackbar('Impossible de charger les règles du jeu', { variant: 'error' });
        }
      });

    return () => {
      active = false;
    };
  }, [enqueueSnackbar]);

  const handleSave = async () => {
    if (!rules) return;
    try {
      await apiService.updateGameRules(rules);
      enqueueSnackbar('Équilibrage appliqué en direct sur le cluster !', { variant: 'success' });
    } catch (err) {
      console.error('Erreur sauvegarde règles:', err);
      enqueueSnackbar('Erreur lors de la mise à jour des règles', { variant: 'error' });
    }
  };

  const handleSliderChange = (category: keyof GameRules, field: string) => (_event: Event | React.SyntheticEvent, value: number | number[]) => {
    if (!rules) return;
    const categoryRules = rules[category] as Record<string, number>;
    setRules({
      ...rules,
      [category]: {
        ...categoryRules,
        [field]: value
      }
    });
  };

  if (loadError) return (
    <Box sx={{ p: 4 }}>
      <Alert severity="error" sx={{ mb: 2 }}>
        Règles du jeu indisponibles ou incompatibles avec le serveur. Aucune valeur n’a été substituée.
      </Alert>
      <Button variant="outlined" onClick={fetchRules}>Réessayer</Button>
    </Box>
  );

  if (!rules) return (
    <Box sx={{ p: 4, textAlign: 'center' }}>
        <Typography>Chargement des règles du cluster...</Typography>
    </Box>
  );

  return (
    <Box sx={{ p: 4 }} className="page-transition">
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={4}>
        <Box>
          <Typography variant="h4" fontWeight="bold" className="gradient-text">
            Live Balancer
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Ajustez l'équilibre du monde et de l'économie sans redémarrage.
          </Typography>
        </Box>
        <Box display="flex" gap={2}>
          <Button variant="outlined" startIcon={<ResetIcon />} onClick={fetchRules}>Réinitialiser</Button>
          <Button variant="contained" startIcon={<SaveIcon />} onClick={handleSave} className="shimmer-bg">
            Appliquer les changements
          </Button>
        </Box>
      </Box>

      <Alert severity="warning" sx={{ mb: 4, bgcolor: 'rgba(255, 152, 0, 0.1)', border: '1px solid rgba(255, 152, 0, 0.2)' }}>
        Attention : Les modifications effectuées ici impactent l'expérience de tous les joueurs connectés instantanément.
      </Alert>

      <Grid container spacing={4}>
        {/* Progression Section */}
        <Grid size={{ xs: 12, md: 6 }}>
          <Paper className="premium-card" sx={{ p: 3 }}>
            <Box display="flex" alignItems="center" gap={1} mb={3}>
              <XpIcon color="primary" />
              <Typography variant="h6">Progression & XP</Typography>
            </Box>
            
            <Box mb={4}>
              <Typography gutterBottom>Multiplicateur d'Expérience (Global)</Typography>
              <Box display="flex" alignItems="center" gap={3}>
                <Slider 
                  value={rules.progression.xp_multiplier} 
                  min={0.1} max={10} step={0.1}
                  onChange={handleSliderChange('progression', 'xp_multiplier')}
                  valueLabelDisplay="auto"
                />
                <Typography variant="h6" sx={{ minWidth: 60 }}>x{rules.progression.xp_multiplier}</Typography>
              </Box>
            </Box>

            <Box>
              <Typography gutterBottom>Level Cap</Typography>
              <Box display="flex" alignItems="center" gap={3}>
                <Slider 
                  value={rules.progression.level_cap} 
                  min={1} max={200} step={1}
                  onChange={handleSliderChange('progression', 'level_cap')}
                  valueLabelDisplay="auto"
                />
                <Typography variant="h6" sx={{ minWidth: 60 }}>Lvl {rules.progression.level_cap}</Typography>
              </Box>
            </Box>
          </Paper>
        </Grid>

        {/* Economy Section */}
        <Grid size={{ xs: 12, md: 6 }}>
          <Paper className="premium-card" sx={{ p: 3 }}>
            <Box display="flex" alignItems="center" gap={1} mb={3}>
              <EconomyIcon color="success" />
              <Typography variant="h6">Économie & Marché</Typography>
            </Box>

            <Box mb={4}>
              <Typography gutterBottom>Taxe sur les Ventes (Hôtel des Ventes)</Typography>
              <Box display="flex" alignItems="center" gap={3}>
                <Slider 
                  value={rules.economy.tax_rate * 100} 
                  min={0} max={50} step={1}
                  onChange={(_e, val) => handleSliderChange('economy', 'tax_rate')(_e, (val as number) / 100)}
                  valueLabelDisplay="auto"
                />
                <Typography variant="h6" sx={{ minWidth: 60 }}>{Math.round(rules.economy.tax_rate * 100)}%</Typography>
              </Box>
            </Box>

            <Box>
              <Typography gutterBottom>Markup des Boutiques PNJ</Typography>
              <Box display="flex" alignItems="center" gap={3}>
                <Slider 
                  value={rules.economy.shop_markup} 
                  min={1} max={5} step={0.1}
                  onChange={handleSliderChange('economy', 'shop_markup')}
                  valueLabelDisplay="auto"
                />
                <Typography variant="h6" sx={{ minWidth: 60 }}>x{rules.economy.shop_markup}</Typography>
              </Box>
            </Box>
          </Paper>
        </Grid>

        {/* Combat Section */}
        <Grid size={{ xs: 12 }}>
          <Paper className="premium-card" sx={{ p: 3 }}>
            <Box display="flex" alignItems="center" gap={1} mb={3}>
              <CombatIcon color="error" />
              <Typography variant="h6">Équilibrage Combat Global</Typography>
            </Box>
            <Grid container spacing={4}>
              <Grid size={{ xs: 12, md: 4 }}>
                <Typography gutterBottom>Multiplicateur de Dégâts</Typography>
                <Slider 
                  value={rules.combat.base_damage_multiplier} 
                  min={0.5} max={3} step={0.1}
                  onChange={handleSliderChange('combat', 'base_damage_multiplier')}
                />
                <Typography textAlign="center">x{rules.combat.base_damage_multiplier}</Typography>
              </Grid>
              <Grid size={{ xs: 12, md: 4 }}>
                <Typography gutterBottom>Chance de Coup Critique</Typography>
                <Slider 
                  value={rules.combat.critical_hit_chance * 100} 
                  min={0} max={100} step={1}
                  onChange={(_e, val) => handleSliderChange('combat', 'critical_hit_chance')(_e, (val as number) / 100)}
                />
                <Typography textAlign="center">{Math.round(rules.combat.critical_hit_chance * 100)}%</Typography>
              </Grid>
              <Grid size={{ xs: 12, md: 4 }}>
                <Typography gutterBottom>Chance d'Esquive</Typography>
                <Slider 
                  value={rules.combat.dodge_chance * 100} 
                  min={0} max={100} step={1}
                  onChange={(_e, val) => handleSliderChange('combat', 'dodge_chance')(_e, (val as number) / 100)}
                />
                <Typography textAlign="center">{Math.round(rules.combat.dodge_chance * 100)}%</Typography>
              </Grid>
            </Grid>
          </Paper>
        </Grid>
      </Grid>
    </Box>
  );
};

export default LiveBalancer;
