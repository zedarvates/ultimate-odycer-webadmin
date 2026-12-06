import { serverFetch } from "../../config/serverConnection";
import React, { useEffect, useState } from 'react';
import {
  Card,
  CardContent,
  Typography,
  Button,
  Box,
  Chip,
  Alert,
  CircularProgress,
  Tab,
  Tabs,
  Grid,
  Slider,
  Switch,
  FormControlLabel,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
} from '@mui/material';
import {
  WbSunny,
  Thunderstorm,
  Opacity,
  Speed,
  Layers,
  Refresh,
  RotateLeft,
  Cloud,
  Event as EventIcon,
  Public as PublicIcon,
  Publish as PublishIcon,
  History as HistoryIcon,
} from '@mui/icons-material';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import apiService from '../../services/api';
import { PlanetGlobe3D } from './PlanetGlobe3D';
import { HoneyTileMonitor } from '../security/HoneyTileMonitor';
import { EcosystemMonitor } from './EcosystemMonitor';
import { ResourceVisibilityMonitor } from './ResourceVisibilityMonitor';
import { WeatherBountyMonitor } from './WeatherBountyMonitor';
import { TerritorySiegeMonitor } from './TerritorySiegeMonitor';
import { FactionOutlawMonitor } from './FactionOutlawMonitor';
import { AuctionMarketMonitor } from './AuctionMarketMonitor';
import CosmicHierarchyEditor from './CosmicHierarchyEditor';
import { VrTelemetryCanvas } from './VrTelemetryCanvas';
import { SpatialAoiHeatmapCanvas } from './SpatialAoiHeatmapCanvas';
import { AerialCombatFlightMonitor } from './AerialCombatFlightMonitor';
import VolumetricWeatherNetworkMonitor from './VolumetricWeatherNetworkMonitor';
import {
  planetFromBinding,
  updatePlanetBiomes,
  updatePlanetCreaturePool,
  updatePlanetInputs,
  updatePlanetKillZone,
  updatePlanetWeatherProfile,
  updatePlanetWorldAssignments,
  type PlanetInputs,
  type PlanetCreaturePool,
  type PlanetWorldAssignments,
  type WeatherProfile,
} from '../../utils/planetBinding';
import { PlanetPhysicsFields } from './PlanetPhysicsFields';
import { PlanetBiomeEditor } from './PlanetBiomeEditor';
import { PlanetWorldAssignmentsEditor } from './PlanetWorldAssignmentsEditor';
import { PlanetCreaturePoolEditor } from './PlanetCreaturePoolEditor';
import { PlanetWeatherProfileEditor } from './PlanetWeatherProfileEditor';
import { PlanetSolarSystemEditor } from './PlanetSolarSystemEditor';
import { buildOrbitReassignRequest, type OrbitFormInput } from '../../utils/cosmicOrbitMembership';

interface DynamicWorldStatus {
  phasing_enabled: boolean;
  dynamic_events_enabled: boolean;
  weather_enabled: boolean;
  day_night_enabled: boolean;
  last_update: number;
  version: string;
}

interface DynamicWorldMetrics {
  phasing: {
    active_phases: number;
    active_transitions: number;
    phased_players: number;
    total_objects: number;
  };
  events: {
    active_events: number;
    total_templates: number;
    total_participants: number;
    events_this_hour: number;
  };
  weather: {
    current_weather: string;
    intensity: number;
    temperature: number;
    effects_active: number;
  };
  time: {
    current_hour: number;
    time_of_day: string;
    cycle_progress: number;
  };
  system: {
    uptime_ms: number;
    last_update: number;
    memory_usage_kb: number;
  };
}

interface EventTemplate {
  id: string;
  name: string;
  location?: string;
  active: boolean;
}

const DynamicWorlds: React.FC = () => {
  const queryClient = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const [activeTab, setActiveTab] = useState(0);

  interface PlanetKillZone {
    enabled: boolean;
    deepest_point_y: number;
    offset_meters: number;
    radius_meters: number;
    center_x: number;
    center_z: number;
    respawn_x: number;
    respawn_y: number;
    respawn_z: number;
  }

  interface Planet {
    id: string;
    name: string;
    system: string;
    coordinates: string;
    gravity: number;
    inputs: PlanetInputs;
    biomes: string[];
    cities: string[];
    dungeons: string[];
    creaturePool: PlanetCreaturePool;
    weatherProfile: WeatherProfile;
    status: 'draft' | 'published';
    kill_zone: PlanetKillZone;
    descriptor: string;
  }

  /* Fixtures historiques retirées du chemin runtime : l'onglet doit échouer
     explicitement si l'API est indisponible, jamais afficher des mondes fictifs.
  const [planets, setPlanets] = useState<Planet[]>([
    {
      id: 'P-101',
      name: 'Aetheria',
      system: 'Sol Prime',
      coordinates: 'X: 0.12, Y: 8.94, Z: -2.34',
      gravity: 1.0,
      status: 'published',
      kill_zone: {
        enabled: true,
        deepest_point_y: 0.0,
        offset_meters: 800.0,
        radius_meters: 500.0,
        center_x: 0.0,
        center_z: 0.0,
        respawn_x: 0.0,
        respawn_y: 10.0,
        respawn_z: 0.0
      },
      descriptor: JSON.stringify({
        planet_name: "Aetheria",
        parent_system: "Sol Prime",
        base_gravity: 1.0,
        biome_intensity: 0.85,
        hazard_flags: ["magnetic_storms", "aetheric_fallout"],
        kill_zone: {
          enabled: true,
          deepest_point_y: 0.0,
          offset_meters: 800.0,
          radius_meters: 500.0,
          center_x: 0.0,
          center_z: 0.0,
          respawn_x: 0.0,
          respawn_y: 10.0,
          respawn_z: 0.0
        },
        dynamic_phasing_schema: {
          layers: 4,
          max_players_per_phase: 100,
          allow_cross_phase_trade: false
        }
      }, null, 2)
    },
    {
      id: 'P-102',
      name: 'Chronos-9',
      system: 'Temporis',
      coordinates: 'X: 10.45, Y: -1.22, Z: 54.01',
      gravity: 0.8,
      status: 'draft',
      kill_zone: {
        enabled: true,
        deepest_point_y: -50.0,
        offset_meters: 800.0,
        radius_meters: 600.0,
        center_x: 10.0,
        center_z: 50.0,
        respawn_x: 10.0,
        respawn_y: 20.0,
        respawn_z: 50.0
      },
      descriptor: JSON.stringify({
        planet_name: "Chronos-9",
        parent_system: "Temporis",
        base_gravity: 0.8,
        biome_intensity: 0.5,
        hazard_flags: ["temporal_dilations"],
        kill_zone: {
          enabled: true,
          deepest_point_y: -50.0,
          offset_meters: 800.0,
          radius_meters: 600.0,
          center_x: 10.0,
          center_z: 50.0,
          respawn_x: 10.0,
          respawn_y: 20.0,
          respawn_z: 50.0
        },
        dynamic_phasing_schema: {
          layers: 2,
          max_players_per_phase: 50,
          allow_cross_phase_trade: true
        }
      }, null, 2)
    },
    {
      id: 'P-103',
      name: 'Vulcanus',
      system: 'Pyro-Major',
      coordinates: 'X: -45.0, Y: 120.4, Z: 0.0',
      gravity: 1.5,
      status: 'published',
      kill_zone: {
        enabled: true,
        deepest_point_y: -200.0,
        offset_meters: 1000.0,
        radius_meters: 800.0,
        center_x: -45.0,
        center_z: 0.0,
        respawn_x: -45.0,
        respawn_y: 50.0,
        respawn_z: 0.0
      },
      descriptor: JSON.stringify({
        planet_name: "Vulcanus",
        parent_system: "Pyro-Major",
        base_gravity: 1.5,
        biome_intensity: 0.99,
        hazard_flags: ["lava_flows", "toxic_ash"],
        kill_zone: {
          enabled: true,
          deepest_point_y: -200.0,
          offset_meters: 1000.0,
          radius_meters: 800.0,
          center_x: -45.0,
          center_z: 0.0,
          respawn_x: -45.0,
          respawn_y: 50.0,
          respawn_z: 0.0
        },
        dynamic_phasing_schema: {
          layers: 8,
          max_players_per_phase: 120,
          allow_cross_phase_trade: false
        }
      }, null, 2)
    }
  ]);
  */
  const [planets, setPlanets] = useState<Planet[]>([]);

  const [selectedPlanetId, setSelectedPlanetId] = useState<string>('');

  const {
    data: planetResponse,
    isLoading: planetsLoading,
    error: planetsError,
    refetch: refetchPlanets,
  } = useQuery<{ entities: Array<Record<string, unknown>> }>({
    queryKey: ['cosmic-planets'],
    queryFn: async () => {
      const token = sessionStorage.getItem('auth_token');
      const response = await serverFetch('/api/admin/cosmic/planets', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json() as Promise<{ entities: Array<Record<string, unknown>> }>;
    },
  });

  const {
    data: orbitMemberships,
    isLoading: orbitMembershipsLoading,
    error: orbitMembershipsError,
    refetch: refetchOrbitMemberships,
  } = useQuery({
    queryKey: ['cosmic-orbit-memberships'],
    queryFn: () => apiService.getCosmicOrbitMemberships(),
  });

  useEffect(() => {
    if (!planetResponse) return;
    const mapped = planetResponse.entities.map(binding => planetFromBinding(binding));
    setPlanets(mapped);
    setSelectedPlanetId(current =>
      mapped.some(planet => planet.id === current) ? current : (mapped[0]?.id ?? '')
    );
  }, [planetResponse]);

  // Queries
  const { data: statusData, isLoading: statusLoading, error: statusError } = useQuery({
    queryKey: ['dynamic-world-status'],
    queryFn: () => apiService.getDynamicWorldStatus() as Promise<DynamicWorldStatus>,
  });

  const { data: metricsData, isLoading: metricsLoading, error: metricsError } = useQuery({
    queryKey: ['dynamic-world-metrics'],
    queryFn: () => apiService.getDynamicWorldMetrics() as Promise<DynamicWorldMetrics>,
    refetchInterval: 10000,
  });

  const { data: eventTemplates = [] } = useQuery({
    queryKey: ['event-templates'],
    enabled: activeTab === 3,
    queryFn: () => apiService.getEventTemplates() as unknown as Promise<EventTemplate[]>,
  });

  // Mutations
  const resetMutation = useMutation({
    mutationFn: () => apiService.resetDynamicWorlds(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dynamic-world-status'] });
      queryClient.invalidateQueries({ queryKey: ['dynamic-world-metrics'] });
      enqueueSnackbar('Systèmes mondiaux réinitialisés', { variant: 'info' });
    },
    onError: (err: Error) => enqueueSnackbar(`Erreur: ${err.message}`, { variant: 'error' }),
  });

  const weatherMutation = useMutation({
    mutationFn: (weather: string) => apiService.setWeather(weather, 50),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dynamic-world-metrics'] });
      enqueueSnackbar('Météo mise à jour', { variant: 'success' });
    },
    });

  const eventMutation = useMutation({
    mutationFn: ({ type, action }: { type: string, action: 'trigger' | 'cancel' }) => 
        action === 'trigger' ? apiService.triggerEvent(type) : apiService.cancelEvent(type),
    onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ['dynamic-world-metrics'] });
        enqueueSnackbar('Action sur l\'événement réussie', { variant: 'success' });
    }
  });

  const configMutation = useMutation({
    mutationFn: (config: Partial<DynamicWorldStatus>) => apiService.updateDynamicWorldConfig(config),
    onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ['dynamic-world-status'] });
        enqueueSnackbar('Configuration mise à jour', { variant: 'success' });
    }
  });

  const handleReset = () => {
    if (window.confirm('Voulez-vous vraiment réinitialiser tous les systèmes mondiaux ?')) {
      resetMutation.mutate();
    }
  };

  const loading = statusLoading || metricsLoading;
  const status = statusData;
  const metrics = metricsData;

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }

  if (statusError || metricsError) {
    return (
      <Alert severity="error" sx={{ mb: 2 }}>
        Erreur lors du chargement des données mondiales.
        <Button
          variant="outlined"
          size="small"
          onClick={() => { queryClient.invalidateQueries({ queryKey: ['dynamic-world-status'] }); queryClient.invalidateQueries({ queryKey: ['dynamic-world-metrics'] }); }}
          sx={{ ml: 1 }}
        >
          Réessayer
        </Button>
      </Alert>
    );
  }

  const renderOverviewTab = () => (
    <Box sx={{ p: 2 }}>
      <Grid container spacing={3}>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card className="premium-card">
            <CardContent>
              <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
                <Typography variant="body2" color="text.secondary">Status Système</Typography>
                <Box className="status-pulse" />
              </Box>
              <Box display="flex" flexDirection="column" gap={1}>
                {[
                  { label: "Phasing", enabled: status?.phasing_enabled, key: 'phasing_enabled' },
                  { label: "Événements", enabled: status?.dynamic_events_enabled, key: 'dynamic_events_enabled' },
                  { label: "Météo", enabled: status?.weather_enabled, key: 'weather_enabled' },
                  { label: "Temps", enabled: status?.day_night_enabled, key: 'day_night_enabled' },
                ].map((item, i) => (
                  <Box key={i} display="flex" justifyContent="space-between" alignItems="center">
                    <Typography variant="body2">{item.label}</Typography>
                    <Switch 
                        disabled
                        size="small" 
                        checked={item.enabled} 
                        onChange={(e) => configMutation.mutate({ [item.key as string]: e.target.checked })} 
                    />
                  </Box>
                ))}
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card className="premium-card">
            <CardContent>
              <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
                <Typography variant="body2" color="text.secondary">Phases Actives</Typography>
                <Layers fontSize="small" color="primary" />
              </Box>
              <Typography variant="h4" fontWeight="bold" className="primary-gradient-text">
                {metrics?.phasing.active_phases ?? 'Indisponible'}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {metrics?.phasing.phased_players ?? 'Indisponible'} joueurs isolés
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card className="premium-card">
            <CardContent>
              <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
                <Typography variant="body2" color="text.secondary">Événements</Typography>
                <EventIcon fontSize="small" color="secondary" />
              </Box>
              <Typography variant="h4" fontWeight="bold">
                {metrics?.events.active_events ?? 'Indisponible'}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {metrics?.events.total_participants ?? 'Indisponible'} participants
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card className="premium-card">
            <CardContent>
              <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
                <Typography variant="body2" color="text.secondary">Météo Actuelle</Typography>
                <Cloud fontSize="small" color="info" />
              </Box>
              <Typography variant="h4" fontWeight="bold" sx={{ textTransform: 'capitalize' }}>
                {metrics?.weather.current_weather ?? 'Indisponible'}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {metrics?.weather.temperature ?? 'Indisponible'}°C, {metrics?.weather.intensity ?? 'Indisponible'}% intensité
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Box sx={{ mt: 3 }}>
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, md: 6 }}>
            <VrTelemetryCanvas />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <SpatialAoiHeatmapCanvas />
          </Grid>
        </Grid>
      </Box>

      <Box sx={{ mt: 3 }}>
        <AerialCombatFlightMonitor />
      </Box>

      <Box sx={{ mt: 3 }}>
        <VolumetricWeatherNetworkMonitor />
      </Box>

      <Card className="premium-card" sx={{ mt: 3 }}>
        <CardContent>
          <Typography variant="h6" className="gradient-text" gutterBottom>Information Système</Typography>
          <Grid container spacing={3}>
            <Grid size={{ xs: 12, sm: 4 }}>
              <Typography variant="body2" color="text.secondary">Version</Typography>
              <Typography variant="body1" fontWeight="bold">{status?.version || 'v2.4.0'}</Typography>
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <Typography variant="body2" color="text.secondary">Dernière Mise à Jour</Typography>
              <Typography variant="body1">
                {status?.last_update ? new Date(status.last_update).toLocaleTimeString() : 'Maintenant'}
              </Typography>
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <Typography variant="body2" color="text.secondary">Utilisation Mémoire</Typography>
              <Typography variant="body1">
                {metrics?.system.memory_usage_kb != null ? `${(metrics.system.memory_usage_kb / 1024).toFixed(1)} MB` : 'Indisponible'}
              </Typography>
            </Grid>
          </Grid>
        </CardContent>
      </Card>
    </Box>
  );

  const renderPhasingTab = () => (
    <Box sx={{ p: 2 }}>
      <Grid container spacing={3}>
        <Grid size={{ xs: 12 }}>
          <Paper className="premium-card" sx={{ p: 3, mb: 3 }}>
            <Typography variant="h6" className="gradient-text" gutterBottom>Densité d'Objets par Phase</Typography>
            <Box sx={{ height: 250 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={[
                  { name: "Donjon #44", objects: 120, players: 5 },
                  { name: "Arène #12", objects: 45, players: 22 },
                  { name: "Boss Zone", objects: 890, players: 156 },
                  { name: "Ville #1", objects: 450, players: 80 },
                ]}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                  <XAxis dataKey="name" />
                  <YAxis />
                  <Tooltip contentStyle={{ backgroundColor: 'rgba(0,0,0,0.8)', border: 'none', borderRadius: 8 }} />
                  <Bar dataKey="objects" name="Objets Actifs" fill="#6a00ff" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="players" name="Joueurs" fill="#00d2ff" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </Box>
          </Paper>
        </Grid>
        <Grid size={{ xs: 12, md: 8 }}>
          <Paper className="premium-card" sx={{ p: 3 }}>
            <Typography variant="h6" className="gradient-text" gutterBottom>Phases Actives</Typography>
            <List>
              {[
                { name: "Donjon Oublié - Instance #44", players: 5, objects: 120, health: "Stable" },
                { name: "Arène PvP - Phase #12", players: 22, objects: 45, health: "Performante" },
                { name: "Quête Mondiale - Boss de Zone", players: 156, objects: 890, health: "Charge Élevée" }
              ].map((phase, i) => (
                <ListItem key={i} divider sx={{ borderColor: 'rgba(255,255,255,0.05)' }}>
                  <ListItemIcon><Layers color="primary" /></ListItemIcon>
                  <ListItemText 
                    primary={phase.name} 
                    secondary={`${phase.players} joueurs | ${phase.objects} objets actifs`} 
                  />
                  <Chip label={phase.health} color={phase.health === "Charge Élevée" ? "warning" : "success"} size="small" variant="outlined" />
                </ListItem>
              ))}
            </List>
          </Paper>
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <Paper className="premium-card" sx={{ p: 3 }}>
            <Typography variant="h6" className="gradient-text" gutterBottom>Paramètres Phasing</Typography>
            <FormControlLabel control={<Switch defaultChecked />} label="Nettoyage Automatique" />
            <FormControlLabel control={<Switch defaultChecked />} label="Transitions Fluides" />
            <FormControlLabel control={<Switch />} label="Debug Mesh Overlays" />
            <Box sx={{ mt: 3 }}>
              <Typography variant="body2" gutterBottom>Rayon de Visibilité (m)</Typography>
              <Slider defaultValue={100} min={50} max={500} valueLabelDisplay="auto" />
            </Box>
          </Paper>
        </Grid>
      </Grid>
    </Box>
  );

  const renderWeatherTab = () => (
    <Box sx={{ p: 2 }}>
      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 6 }}>
          <Paper className="premium-card" sx={{ p: 3 }}>
            <Typography variant="h6" className="gradient-text" gutterBottom>Météo Manuelle</Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 2 }}>
              <Box display="flex" gap={2}>
                <Button variant="outlined" startIcon={<WbSunny />} sx={{ flex: 1 }} onClick={() => weatherMutation.mutate('sunny')}>Soleil</Button>
                <Button variant="outlined" startIcon={<Cloud />} sx={{ flex: 1 }} onClick={() => weatherMutation.mutate('cloudy')}>Nuageux</Button>
              </Box>
              <Box display="flex" gap={2}>
                <Button variant="outlined" startIcon={<Opacity />} sx={{ flex: 1 }} onClick={() => weatherMutation.mutate('rain')}>Pluie</Button>
                <Button variant="outlined" startIcon={<Thunderstorm />} sx={{ flex: 1 }} onClick={() => weatherMutation.mutate('storm')}>Orage</Button>
              </Box>
              <Box sx={{ mt: 2 }}>
                <Typography variant="body2" gutterBottom>Intensité des Effets</Typography>
                <Slider defaultValue={30} valueLabelDisplay="auto" />
              </Box>
              <Box sx={{ mt: 2 }}>
                <Typography variant="body2" gutterBottom>Vitesse du Vent (km/h)</Typography>
                <Slider defaultValue={15} max={120} valueLabelDisplay="auto" />
              </Box>
            </Box>
          </Paper>
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <Paper className="premium-card" sx={{ p: 3 }}>
            <Typography variant="h6" className="gradient-text" gutterBottom>Simulation Biome</Typography>
            <Typography variant="body2" color="text.secondary" paragraph>
              Ajustements spécifiques aux conditions climatiques régionales.
            </Typography>
            <FormControlLabel control={<Switch defaultChecked />} label="Propagation Dynamique" />
            <FormControlLabel control={<Switch defaultChecked />} label="Impact sur les Sorts" />
            <FormControlLabel control={<Switch />} label="Précipitations Persistantes" />
          </Paper>
        </Grid>
      </Grid>
    </Box>
  );

  const renderEventsTab = () => (
    <Card className="premium-card" sx={{ m: 2 }}>
      <CardContent>
        <Typography variant="h6" className="gradient-text" gutterBottom>Événements Dynamiques</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Déclenchez et gérez les événements mondiaux en temps réel.
        </Typography>
        <List>
          {(eventTemplates.length > 0 ? eventTemplates : [
            { id: "101", name: "Invasion de Morts-Vivants", location: "Plaines de Verre", active: true },
            { id: "102", name: "Fête de la Moisson", location: "Cité de Blois", active: false }
          ]).map((ev, i) => (
            <ListItem key={i} divider sx={{ borderColor: 'rgba(255,255,255,0.05)' }}>
              <ListItemText primary={ev.name} secondary={ev.location || 'Monde Entier'} />
              <Button 
                size="small" 
                variant={ev.active ? "contained" : "outlined"} 
                color={ev.active ? "error" : "primary"}
                onClick={() => eventMutation.mutate({ type: ev.id, action: ev.active ? 'cancel' : 'trigger' })}
              >
                {ev.active ? "Arrêter" : "Lancer"}
              </Button>
            </ListItem>
          ))}
        </List>
      </CardContent>
    </Card>
  );

  const renderTimeTab = () => (
    <Box sx={{ p: 2 }}>
      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 7 }}>
          <Paper className="premium-card" sx={{ p: 3 }}>
            <Typography variant="h6" className="gradient-text" gutterBottom>Heure du Serveur</Typography>
            <Box sx={{ textAlign: 'center', py: 4 }}>
              <Typography variant="h1" fontWeight="bold">14:45</Typography>
              <Typography variant="h6" color="text.secondary">Après-midi</Typography>
            </Box>
            <Slider defaultValue={14.75} min={0} max={24} step={0.25} valueLabelDisplay="off" sx={{ color: '#ffcc00' }} />
            <Box display="flex" justifyContent="space-between" mt={1}>
              <Typography variant="caption">00h</Typography>
              <Typography variant="caption">06h</Typography>
              <Typography variant="caption">12h</Typography>
              <Typography variant="caption">18h</Typography>
              <Typography variant="caption">24h</Typography>
            </Box>
          </Paper>
        </Grid>
        <Grid size={{ xs: 12, md: 5 }}>
          <Paper className="premium-card" sx={{ p: 3 }}>
            <Typography variant="h6" className="gradient-text" gutterBottom>Multiplicateur Temporel</Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mt: 4 }}>
              <Speed color="action" />
              <Slider defaultValue={1} min={0} max={12} step={0.5} valueLabelDisplay="auto" marks />
            </Box>
            <Typography variant="body2" sx={{ mt: 2, textAlign: 'center' }}>Vitesse actuelle: 1h IG = 1h IRL</Typography>
            <Box sx={{ mt: 4 }}>
              <Button fullWidth variant="contained" className="shimmer-bg">Synchroniser avec l'Hôte</Button>
            </Box>
          </Paper>
        </Grid>
      </Grid>
    </Box>
  );

  const renderPlanetsTab = () => {
    const selectedPlanet = planets.find(p => p.id === selectedPlanetId);

    const handlePublish = async (id: string) => {
      const planet = planets.find(candidate => candidate.id === id);
      if (!planet) return;
      try {
        await apiService.saveDraft('planets', id, planet.descriptor);
        await apiService.publishDraft('planets', id);
        await refetchPlanets();
        enqueueSnackbar('Descripteur de planète publié et versionné', { variant: 'success' });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Erreur inconnue';
        enqueueSnackbar(`Publication refusée : ${message}`, { variant: 'error' });
      }
    };

    const handleDiscardChanges = async () => {
      await refetchPlanets();
      enqueueSnackbar('Modifications locales abandonnées', { variant: 'info' });
    };

    const handleInputsChange = (id: string, update: Partial<PlanetInputs>) => {
      setPlanets(prev => prev.map(planet =>
        planet.id === id ? updatePlanetInputs(planet, update) : planet
      ));
    };

    const handleBiomesChange = (id: string, biomes: string[]) => {
      setPlanets(prev => prev.map(planet =>
        planet.id === id ? updatePlanetBiomes(planet, biomes) : planet
      ));
    };

    const handleWorldAssignmentsChange = (id: string, update: PlanetWorldAssignments) => {
      setPlanets(prev => prev.map(planet =>
        planet.id === id ? updatePlanetWorldAssignments(planet, update) : planet
      ));
    };

    const handleCreaturePoolChange = (id: string, update: Partial<PlanetCreaturePool>) => {
      setPlanets(prev => prev.map(planet =>
        planet.id === id ? updatePlanetCreaturePool(planet, update) : planet
      ));
    };

    const handleWeatherProfileChange = (id: string, profile: WeatherProfile) => {
      setPlanets(prev => prev.map(planet =>
        planet.id === id ? updatePlanetWeatherProfile(planet, profile) : planet
      ));
    };

    const handleOrbitReassign = async (input: OrbitFormInput) => {
      if (!orbitMemberships) throw new Error('Les appartenances orbitales ne sont pas chargées.');
      const request = buildOrbitReassignRequest(orbitMemberships, input);
      await apiService.reassignCosmicOrbit(request);
      await Promise.all([refetchPlanets(), refetchOrbitMemberships()]);
      enqueueSnackbar('Appartenance orbitale réaffectée depuis l’instantané serveur', { variant: 'success' });
    };

    const handleOrbitReload = async () => {
      await Promise.all([refetchPlanets(), refetchOrbitMemberships()]);
    };

    return (
      <Box sx={{ p: 2 }}>
        {planetsLoading && <Box display="flex" justifyContent="center" py={4}><CircularProgress /></Box>}
        {planetsError && <Alert severity="error" sx={{ mb: 2 }}>API planètes indisponible : {String(planetsError)}</Alert>}
        {!planetsLoading && !planetsError && planets.length === 0 && <Alert severity="info" sx={{ mb: 2 }}>Aucun template planète publié.</Alert>}
        <Grid container spacing={3}>
          {/* Planets List */}
          <Grid size={{ xs: 12, md: 7 }}>
            <Card className="premium-card">
              <CardContent>
                <Typography variant="h6" className="gradient-text" gutterBottom>
                  Liste des Planètes & Systèmes
                </Typography>
                <TableContainer component={Paper} sx={{ bgcolor: 'transparent', boxShadow: 'none' }}>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell sx={{ color: 'text.secondary' }}>Planète</TableCell>
                        <TableCell sx={{ color: 'text.secondary' }}>Système</TableCell>
                        <TableCell sx={{ color: 'text.secondary' }}>Coordonnées</TableCell>
                        <TableCell sx={{ color: 'text.secondary' }}>Gravité</TableCell>
                        <TableCell sx={{ color: 'text.secondary' }}>Statut</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {planets.map((p) => (
                        <TableRow
                          key={p.id}
                          hover
                          onClick={() => setSelectedPlanetId(p.id)}
                          sx={{
                            cursor: 'pointer',
                            bgcolor: selectedPlanetId === p.id ? 'rgba(255,255,255,0.03)' : 'transparent',
                          }}
                        >
                          <TableCell>
                            <Typography variant="body2" fontWeight="bold">{p.name}</Typography>
                            <Typography variant="caption" color="text.secondary">ID: {p.id}</Typography>
                          </TableCell>
                          <TableCell>{p.system}</TableCell>
                          <TableCell>
                            <Typography variant="caption">{p.coordinates}</Typography>
                          </TableCell>
                          <TableCell>{p.gravity}G</TableCell>
                          <TableCell>
                            <Chip
                              label={p.status.toUpperCase()}
                              size="small"
                              color={p.status === 'published' ? 'success' : 'warning'}
                              variant="outlined"
                              sx={{ fontSize: '0.65rem', fontWeight: 'bold' }}
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              </CardContent>
            </Card>
          </Grid>

          {/* Descriptor Preview & Kill Zone Controls */}
          {selectedPlanet && (
            <Grid size={{ xs: 12, md: 5 }}>
              <Card className="premium-card">
                <CardContent>
                  <Box display="flex" alignItems="center" gap={1} mb={2}>
                    <PublicIcon color="primary" />
                    <Typography variant="h6" fontWeight="bold">
                      Zone Abyssale & Anti-Triche ({selectedPlanet.name})
                    </Typography>
                  </Box>
                  <Typography variant="body2" color="text.secondary" gutterBottom>
                    Sphère de destruction sous le point le plus profond (-800m). Les entités qui y tombent sont éliminées et les joueurs réapparaissent au point sécurisé.
                  </Typography>

                  <Box display="flex" flexDirection="column" gap={2} my={2}>
                    <FormControlLabel
                      control={
                        <Switch
                          checked={selectedPlanet.kill_zone.enabled}
                          onChange={(e) => {
                            setPlanets(prev => prev.map(p =>
                              p.id === selectedPlanet.id
                                ? updatePlanetKillZone(p, { enabled: e.target.checked })
                                : p
                            ));
                          }}
                        />
                      }
                      label="Sphère de Destruction Active"
                    />

                    <Box>
                      <Typography variant="caption" color="text.secondary">
                        Profondeur d'Offset (-800m par défaut) : {selectedPlanet.kill_zone.offset_meters}m
                      </Typography>
                      <Slider
                        value={selectedPlanet.kill_zone.offset_meters}
                        min={100}
                        max={3000}
                        step={50}
                        valueLabelDisplay="auto"
                        onChange={(_, val) => {
                          setPlanets(prev => prev.map(p =>
                            p.id === selectedPlanet.id
                              ? updatePlanetKillZone(p, { offset_meters: val as number })
                              : p
                          ));
                        }}
                      />
                    </Box>

                    <Box>
                      <Typography variant="caption" color="text.secondary">
                        Rayon de la Sphère : {selectedPlanet.kill_zone.radius_meters}m
                      </Typography>
                      <Slider
                        value={selectedPlanet.kill_zone.radius_meters}
                        min={100}
                        max={2000}
                        step={25}
                        valueLabelDisplay="auto"
                        onChange={(_, val) => {
                          setPlanets(prev => prev.map(p =>
                            p.id === selectedPlanet.id
                              ? updatePlanetKillZone(p, { radius_meters: val as number })
                              : p
                          ));
                        }}
                      />
                    </Box>
                  </Box>

                  <PlanetPhysicsFields
                    planetId={selectedPlanet.id}
                    inputs={selectedPlanet.inputs}
                    onChange={update => handleInputsChange(selectedPlanet.id, update)}
                  />

                  <PlanetWeatherProfileEditor
                    value={selectedPlanet.weatherProfile}
                    onChange={profile => handleWeatherProfileChange(selectedPlanet.id, profile)}
                  />

                  <PlanetBiomeEditor
                    biomes={selectedPlanet.biomes}
                    onChange={biomes => handleBiomesChange(selectedPlanet.id, biomes)}
                  />

                  <PlanetWorldAssignmentsEditor
                    cities={selectedPlanet.cities}
                    dungeons={selectedPlanet.dungeons}
                    onChange={update => handleWorldAssignmentsChange(selectedPlanet.id, update)}
                  />

                  <PlanetCreaturePoolEditor
                    pool={selectedPlanet.creaturePool}
                    onChange={update => handleCreaturePoolChange(selectedPlanet.id, update)}
                  />

                  {orbitMembershipsError && (
                    <Alert severity="error" sx={{ mt: 3 }}>
                      Appartenances orbitales indisponibles : {String(orbitMembershipsError)}
                    </Alert>
                  )}
                  {orbitMembershipsLoading && (
                    <Box display="flex" alignItems="center" gap={1} mt={3}>
                      <CircularProgress size={18} />
                      <Typography variant="body2">Chargement des appartenances orbitales…</Typography>
                    </Box>
                  )}
                  {orbitMemberships && (
                    <PlanetSolarSystemEditor
                      planetId={selectedPlanet.id}
                      memberships={orbitMemberships}
                      loading={planetsLoading || orbitMembershipsLoading}
                      onReassign={handleOrbitReassign}
                      onReload={handleOrbitReload}
                    />
                  )}

                  <Box my={2}>
                    <PlanetGlobe3D
                      planetName={selectedPlanet.name}
                      killZoneEnabled={selectedPlanet.kill_zone.enabled}
                      offsetMeters={selectedPlanet.kill_zone.offset_meters}
                      radiusMeters={selectedPlanet.kill_zone.radius_meters}
                      respawnX={selectedPlanet.kill_zone.respawn_x}
                      respawnY={selectedPlanet.kill_zone.respawn_y}
                      respawnZ={selectedPlanet.kill_zone.respawn_z}
                    />
                  </Box>

                  <Typography variant="subtitle2" fontWeight="bold" sx={{ mt: 2 }}>
                    Descripteur JSON canonique :
                  </Typography>

                  <Box
                    sx={{
                      p: 2,
                      bgcolor: 'rgba(0,0,0,0.4)',
                      borderRadius: 2,
                      border: '1px solid rgba(255,255,255,0.05)',
                      fontFamily: 'monospace',
                      fontSize: '0.75rem',
                      whiteSpace: 'pre-wrap',
                      overflowX: 'auto',
                      maxHeight: 200,
                      mb: 3,
                      mt: 1,
                    }}
                  >
                    {selectedPlanet.descriptor}
                  </Box>

                  <Box display="flex" gap={2}>
                    <Button
                      variant="contained"
                      color="primary"
                      fullWidth
                      startIcon={<PublishIcon />}
                      disabled={selectedPlanet.status !== 'draft'}
                      onClick={() => void handlePublish(selectedPlanet.id)}
                    >
                      Publier
                    </Button>
                    <Button
                      variant="outlined"
                      color="error"
                      fullWidth
                      startIcon={<HistoryIcon />}
                      disabled={selectedPlanet.status !== 'draft'}
                      onClick={() => void handleDiscardChanges()}
                    >
                      Abandonner
                    </Button>
                  </Box>
                </CardContent>
              </Card>
            </Grid>
          )}
        </Grid>
      </Box>
    );
  };

  return (
    <Box sx={{ width: '100%' }}>
      {activeTab <= 4 && <Alert severity="warning" sx={{ mb: 2 }}>Les états météo, temps, événements et phasing de cette API sont partiellement simulés. Leur raccordement aux systèmes réels reste à terminer ; les modifications de configuration sont désactivées.</Alert>}
      <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 2 }}>
        <Tabs value={activeTab} onChange={(_, v) => setActiveTab(v)} variant="scrollable" scrollButtons="auto">
          <Tab label="Vue d'ensemble" />
          <Tab label="Phasing" />
          <Tab label="Météo" />
          <Tab label="Événements" />
          <Tab label="Temps" />
          <Tab label="Planètes 3D" />
          <Tab label="Anti-Cheat (HoneyTile)" />
          <Tab label="Écosystème & Migrations" />
          <Tab label="Ressources & Visibilité" />
          <Tab label="Météo & Primes" />
          <Tab label="Guerre de Guildes" />
          <Tab label="Factions & Hors-la-loi" />
          <Tab label="Hôtel des Ventes" />
          <Tab label="Hiérarchie Cosmique" />
        </Tabs>
      </Box>

      {activeTab === 0 && renderOverviewTab()}
      {activeTab === 1 && renderPhasingTab()}
      {activeTab === 2 && renderWeatherTab()}
      {activeTab === 3 && renderEventsTab()}
      {activeTab === 4 && renderTimeTab()}
      {activeTab === 5 && renderPlanetsTab()}
      {activeTab === 6 && <Box sx={{ p: 2 }}><HoneyTileMonitor /></Box>}
      {activeTab === 7 && <Box sx={{ p: 2 }}><EcosystemMonitor /></Box>}
      {activeTab === 8 && <Box sx={{ p: 2 }}><ResourceVisibilityMonitor /></Box>}
      {activeTab === 9 && <Box sx={{ p: 2 }}><WeatherBountyMonitor /></Box>}
      {activeTab === 10 && <Box sx={{ p: 2 }}><TerritorySiegeMonitor /></Box>}
      {activeTab === 11 && <Box sx={{ p: 2 }}><FactionOutlawMonitor /></Box>}
      {activeTab === 12 && <Box sx={{ p: 2 }}><AuctionMarketMonitor /></Box>}
      {activeTab === 13 && <Box sx={{ p: 2 }}><CosmicHierarchyEditor /></Box>}
    </Box>
  );
};

export default DynamicWorlds;
