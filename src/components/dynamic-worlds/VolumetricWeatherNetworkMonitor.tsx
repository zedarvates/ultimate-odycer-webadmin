import React, { useState } from 'react';
import { Box, Paper, Typography, Chip, Button, Stack, Grid, Slider, Alert } from '@mui/material';
import ThunderstormIcon from '@mui/icons-material/Thunderstorm';
import AirIcon from '@mui/icons-material/Air';
import VisibilityIcon from '@mui/icons-material/Visibility';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';

interface WeatherPreset {
  id: number;
  name: string;
  type: 'Clair' | 'Pluie' | 'Tempête' | 'Blizzard' | 'Pluie Acide' | 'Éruption Solaire' | 'Brouillard Volumétrique';
  intensity: number;
  hazardDps: number;
  windSpeed: number;
  visibilityMeter: number;
  colorHex: string;
}

export const VolumetricWeatherNetworkMonitor: React.FC = () => {
  const [selectedRegionId, setSelectedRegionId] = useState<number>(101);
  const [currentWeather, setCurrentWeather] = useState<WeatherPreset>({
    id: 4,
    name: 'Pluie Acide Toxique',
    type: 'Pluie Acide',
    intensity: 0.85,
    hazardDps: 12.5,
    windSpeed: 45.0,
    visibilityMeter: 85.0,
    colorHex: '#10b981',
  });

  const weatherPresets: WeatherPreset[] = [
    { id: 0, name: 'Ciel Degagé', type: 'Clair', intensity: 0.0, hazardDps: 0.0, windSpeed: 5.0, visibilityMeter: 1000.0, colorHex: '#38bdf8' },
    { id: 2, name: 'Tempête Électrique', type: 'Tempête', intensity: 0.9, hazardDps: 25.0, windSpeed: 80.0, visibilityMeter: 120.0, colorHex: '#f59e0b' },
    { id: 4, name: 'Pluie Acide Toxique', type: 'Pluie Acide', intensity: 0.85, hazardDps: 12.5, windSpeed: 45.0, visibilityMeter: 85.0, colorHex: '#10b981' },
    { id: 5, name: 'Éruption Solaire Faction', type: 'Éruption Solaire', intensity: 1.0, hazardDps: 50.0, windSpeed: 15.0, visibilityMeter: 500.0, colorHex: '#ef4444' },
  ];

  return (
    <Paper sx={{ p: 2.5, bgcolor: 'rgba(15, 23, 42, 0.85)', borderRadius: 3, border: `1px solid ${currentWeather.colorHex}` }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
        <Box display="flex" alignItems="center" gap={1.5}>
          <ThunderstormIcon sx={{ color: currentWeather.colorHex }} />
          <Typography variant="h6" fontWeight="bold" color="#fff">
            Contrôle Météo Volumétrique & Sync Réseau (`VolumetricWeatherNetworkSync`)
          </Typography>
        </Box>
        <Chip
          label={`Région ID #${selectedRegionId} — ${currentWeather.type}`}
          size="small"
          sx={{ bgcolor: `${currentWeather.colorHex}25`, color: currentWeather.colorHex, border: `1px solid ${currentWeather.colorHex}` }}
        />
      </Box>

      <Grid container spacing={3}>
        {/* Preset Selection & Live Metrics */}
        <Grid size={{ xs: 12, md: 6 }}>
          <Typography variant="subtitle2" color="gray" mb={1}>
            Cataclysmes & Presets Climat Faction :
          </Typography>
          <Stack spacing={1.5}>
            {weatherPresets.map((preset) => (
              <Paper
                key={preset.id}
                onClick={() => setCurrentWeather(preset)}
                sx={{
                  p: 1.5,
                  bgcolor: currentWeather.id === preset.id ? 'rgba(30, 41, 59, 0.9)' : 'rgba(2, 6, 16, 0.6)',
                  border: `1px solid ${currentWeather.id === preset.id ? preset.colorHex : 'rgba(255,255,255,0.08)'}`,
                  borderRadius: 2,
                  cursor: 'pointer',
                  '&:hover': { bgcolor: 'rgba(30, 41, 59, 0.7)' },
                }}
              >
                <Box display="flex" justifyContent="space-between" alignItems="center">
                  <Typography variant="body2" fontWeight="bold" color="#fff">
                    {preset.name}
                  </Typography>
                  <Chip label={`${(preset.intensity * 100).toFixed(0)}% Intensité`} size="small" sx={{ bgcolor: `${preset.colorHex}20`, color: preset.colorHex }} />
                </Box>
              </Paper>
            ))}
          </Stack>
        </Grid>

        {/* Live Gauges & Controls */}
        <Grid size={{ xs: 12, md: 6 }}>
          <Stack spacing={2}>
            {currentWeather.hazardDps > 0 && (
              <Alert severity="warning" icon={<WarningAmberIcon />}>
                Dégâts d'Hazard Actifs : {currentWeather.hazardDps} HP/sec infligés aux entités non-abritées de la région !
              </Alert>
            )}

            <Paper sx={{ p: 2, bgcolor: 'rgba(2, 6, 16, 0.7)', borderRadius: 2, border: '1px solid rgba(255,255,255,0.08)' }}>
              <Grid container spacing={2}>
                <Grid size={{ xs: 6 }}>
                  <Box display="flex" alignItems="center" gap={1}>
                    <AirIcon sx={{ color: '#38bdf8' }} />
                    <Typography variant="caption" color="gray">Vitesse du Vent: {currentWeather.windSpeed} km/h</Typography>
                  </Box>
                </Grid>
                <Grid size={{ xs: 6 }}>
                  <Box display="flex" alignItems="center" gap={1}>
                    <VisibilityIcon sx={{ color: '#f59e0b' }} />
                    <Typography variant="caption" color="gray">Visibilité: {currentWeather.visibilityMeter}m</Typography>
                  </Box>
                </Grid>
              </Grid>
            </Paper>

            <Box>
              <Typography variant="caption" color="gray">Ajuster Intensité du Climat: {(currentWeather.intensity * 100).toFixed(0)}%</Typography>
              <Slider
                value={currentWeather.intensity * 100}
                onChange={(_, v) => setCurrentWeather((prev) => ({ ...prev, intensity: (v as number) / 100 }))}
                sx={{ color: currentWeather.colorHex }}
              />
            </Box>

            <Button size="small" variant="contained" sx={{ bgcolor: currentWeather.colorHex, color: '#000', fontWeight: 'bold' }}>
              Diffuser MàJ Réseau aux Clients (`broadcastRegionWeather`)
            </Button>
          </Stack>
        </Grid>
      </Grid>
    </Paper>
  );
};

export default VolumetricWeatherNetworkMonitor;
