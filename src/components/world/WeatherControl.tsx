import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Card,
  CardContent,
  Grid,
  Button,
  Slider,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Divider,
  Chip,
  Alert,
  Fade,
  useTheme
} from '@mui/material';
import {
  WbSunny as SunIcon,
  Cloud as CloudIcon,
  Thunderstorm as RainIcon,
  AcUnit as SnowIcon,
  Air as WindIcon,
  Thermostat as TempIcon,
  Update as UpdateIcon
} from '@mui/icons-material';
import apiService from '../../services/api';
import type { WeatherInfo, WeatherForecast } from '../../types/api';

const WeatherControl: React.FC = () => {
  const theme = useTheme();
  const [currentWeather, setCurrentWeather] = useState<WeatherInfo | null>(null);
  const [forecast, setForecast] = useState<WeatherForecast[]>([]);
  const [targetType, setTargetType] = useState('sunny');
  const [targetIntensity, setTargetIntensity] = useState(0.5);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);

  const fetchWeather = async () => {
    try {
      const current = await apiService.getCurrentWeather();
      setCurrentWeather(current);
      const data = await apiService.getWeatherForecast();
      setForecast(data);
    } catch (error) {
      console.error('Failed to fetch weather:', error);
    }
  };

  useEffect(() => {
    fetchWeather();
    const interval = setInterval(fetchWeather, 30000); // Update every 30s
    return () => clearInterval(interval);
  }, []);

  const handleUpdateWeather = async () => {
    setLoading(true);
    setMessage(null);
    try {
      await apiService.setWeather(targetType, targetIntensity);
      setMessage({ type: 'success', text: `Météo mise à jour vers: ${targetType}` });
      fetchWeather();
    } catch {
      setMessage({ type: 'error', text: 'Échec de la mise à jour de la météo' });
    } finally {
      setLoading(false);
    }
  };

  const getWeatherIcon = (type: string) => {
    switch (type.toLowerCase()) {
      case 'sunny': return <SunIcon sx={{ color: '#FFD700' }} />;
      case 'cloudy': return <CloudIcon sx={{ color: '#B0C4DE' }} />;
      case 'rainy': return <RainIcon sx={{ color: '#4682B4' }} />;
      case 'snowy': return <SnowIcon sx={{ color: '#FFFFFF' }} />;
      default: return <SunIcon />;
    }
  };

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" gutterBottom sx={{ fontWeight: 700, mb: 4, display: 'flex', alignItems: 'center', gap: 2 }}>
        <WindIcon color="primary" fontSize="large" />
        Contrôle de l'Atmosphère
      </Typography>

      <Grid container spacing={3}>
        {/* Current Weather Card */}
        <Grid size={{ xs: 12, md: 6 }}>
          <Card sx={{ 
            height: '100%',
            background: `linear-gradient(45deg, ${theme.palette.primary.dark} 0%, ${theme.palette.primary.main} 100%)`,
            color: 'white',
            borderRadius: 4,
            boxShadow: '0 8px 32px rgba(0,0,0,0.3)'
          }}>
            <CardContent sx={{ p: 4 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <Box>
                  <Typography variant="overline" sx={{ opacity: 0.8, letterSpacing: 2 }}>Conditions Actuelles</Typography>
                  <Typography variant="h2" sx={{ fontWeight: 800, mt: 1 }}>
                    {currentWeather?.type.toUpperCase() || '---'}
                  </Typography>
                  <Box sx={{ display: 'flex', gap: 2, mt: 2 }}>
                    <Chip 
                      icon={<TempIcon sx={{ color: 'inherit !important' }} />} 
                      label={`${currentWeather?.temperature || 0}°C`} 
                      sx={{ bgcolor: 'rgba(255,255,255,0.2)', color: 'white', fontWeight: 600 }}
                    />
                    <Chip 
                      icon={<WindIcon sx={{ color: 'inherit !important' }} />} 
                      label={`${currentWeather?.wind_speed || 0} km/h`} 
                      sx={{ bgcolor: 'rgba(255,255,255,0.2)', color: 'white', fontWeight: 600 }}
                    />
                  </Box>
                </Box>
                <Box sx={{ fontSize: 100, opacity: 0.9 }}>
                  {getWeatherIcon(currentWeather?.type || 'sunny')}
                </Box>
              </Box>
              
              <Divider sx={{ my: 3, borderColor: 'rgba(255,255,255,0.1)' }} />
              
              <Typography variant="subtitle2" sx={{ opacity: 0.8, mb: 2 }}>Prévisions (Prochaines 6h)</Typography>
              <Box sx={{ display: 'flex', gap: 3, overflowX: 'auto', pb: 1 }}>
                {forecast.map((f, i) => (
                  <Box key={i} sx={{ textAlign: 'center', minWidth: 60 }}>
                    <Typography variant="caption" display="block" sx={{ fontWeight: 600 }}>{f.hour}h</Typography>
                    {getWeatherIcon(f.type)}
                    <Typography variant="caption" display="block">{Math.round(f.intensity * 100)}%</Typography>
                  </Box>
                ))}
              </Box>
            </CardContent>
          </Card>
        </Grid>

        {/* Control Card */}
        <Grid size={{ xs: 12, md: 6 }}>
          <Card sx={{ borderRadius: 4, height: '100%', border: `1px solid ${theme.palette.divider}` }}>
            <CardContent sx={{ p: 4 }}>
              <Typography variant="h6" gutterBottom sx={{ fontWeight: 700, mb: 3 }}>
                Modifier la Météo Mondiale
              </Typography>

              {message && (
                <Fade in>
                  <Alert severity={message.type} sx={{ mb: 3, borderRadius: 2 }}>
                    {message.text}
                  </Alert>
                </Fade>
              )}

              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <FormControl fullWidth variant="filled">
                  <InputLabel>Type de Météo</InputLabel>
                  <Select
                    value={targetType}
                    onChange={(e) => setTargetType(e.target.value)}
                    sx={{ borderRadius: 2 }}
                  >
                    <MenuItem value="sunny">Ensoleillé</MenuItem>
                    <MenuItem value="cloudy">Nuageux</MenuItem>
                    <MenuItem value="rainy">Pluvieux</MenuItem>
                    <MenuItem value="stormy">Orageux</MenuItem>
                    <MenuItem value="snowy">Neigeux</MenuItem>
                    <MenuItem value="foggy">Brouillard</MenuItem>
                  </Select>
                </FormControl>

                <Box>
                  <Typography gutterBottom sx={{ fontWeight: 600, display: 'flex', justifyContent: 'space-between' }}>
                    Intensité du phénomène
                    <Typography variant="caption" color="primary">{Math.round(targetIntensity * 100)}%</Typography>
                  </Typography>
                  <Slider
                    value={targetIntensity}
                    min={0}
                    max={1}
                    step={0.1}
                    onChange={(_e, val) => setTargetIntensity(val as number)}
                    valueLabelDisplay="auto"
                  />
                </Box>

                <Button 
                  variant="contained" 
                  size="large" 
                  fullWidth
                  onClick={handleUpdateWeather}
                  disabled={loading}
                  startIcon={<UpdateIcon />}
                  sx={{ 
                    py: 2, 
                    borderRadius: 3, 
                    fontWeight: 700,
                    boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
                  }}
                >
                  Appliquer le Changement
                </Button>
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
};

export default WeatherControl;
