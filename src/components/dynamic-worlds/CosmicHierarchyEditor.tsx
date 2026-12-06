import { serverFetch } from "../../config/serverConnection";
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Card,
  CardContent,
  Typography,
  Box,
  Chip,
  Button,
  Grid,
  Paper,
  Slider,
  Switch,
  FormControlLabel,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Stack,
  Divider,
  Alert,
  CircularProgress,
} from '@mui/material';
import {
  Public as PlanetIcon,
  WbSunny as StarIcon,
  AutoAwesome as AlignmentIcon,
  Speed as OrbitIcon,
  Refresh as RefreshIcon,
  Save as SaveIcon,
} from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { Link as RouterLink } from 'react-router-dom';
import { cosmicTemplateType } from '../../utils/templateQuery';
import apiService from '../../services/api';
import type { OrbitMembershipResponse } from '../../types/cosmicOrbits';
import { orbitStateForBody } from '../../utils/cosmicOrbitMembership';

export interface CosmicBody {
  id: string;
  name: string;
  type: 'Planet' | 'Mega Planet' | 'Satellite' | 'Solar System';
  parentName: string;
  orbitRadius: number | null;
  conflicts: string[];
  gravity: number;
  dominantFaction: string;
  alignmentActive: boolean;
}

interface CosmicApiResponse {
  success: boolean;
  type: string;
  entities: Array<Record<string, unknown>>;
}

const COSMIC_ENDPOINTS = ['planets', 'megaplanets', 'satellites', 'solarsystems'] as const;

function normalizeCosmicBody(entity: Record<string, unknown>, responseType: string): CosmicBody {
  const physics = (entity.physics ?? {}) as Record<string, unknown>;
  const inputs = (entity.inputs ?? {}) as Record<string, unknown>;
  const star = (entity.star ?? {}) as Record<string, unknown>;
  const type: CosmicBody['type'] = responseType === 'mega_planet'
    ? 'Mega Planet'
    : responseType === 'satellite'
      ? 'Satellite'
      : responseType === 'solar_system'
        ? 'Solar System'
        : 'Planet';

  return {
    id: String(entity.id ?? entity.planet_id ?? ''),
    name: String(entity.name ?? star.name ?? entity.planet_id ?? entity.id ?? 'Corps sans nom'),
    type,
    parentName: String(entity.parent_planet_id ?? (type === 'Solar System' ? 'Noyau galactique' : 'Non assigné')),
    orbitRadius: Number(entity.orbit_radius_au ?? entity.orbits_count ?? 0),
    conflicts: [],
    gravity: Number(physics.gravity_g ?? entity.local_gravity_g ?? (Number(inputs.gravity_ms2 ?? 0) / 9.80665)),
    dominantFaction: String(entity.dominant_faction ?? 'Non attribuée'),
    alignmentActive: Boolean(entity.alignment_active ?? false),
  };
}

export function consolidateOrbitMembership(body: CosmicBody, response: OrbitMembershipResponse): CosmicBody {
  if (body.type === 'Solar System') return body;

  const conflicts = response.conflicts
    .filter(conflict => conflict.body_id === body.id)
    .map(conflict => conflict.kind);
  const orbitState = orbitStateForBody(response, body.id);

  if (orbitState.kind === 'assigned' && orbitState.source_system_id) {
    const parent = response.systems.find(system => system.id === orbitState.source_system_id);
    return {
      ...body,
      parentName: parent?.name ?? orbitState.source_system_id,
      orbitRadius: orbitState.distance_au,
      conflicts,
    };
  }

  return {
    ...body,
    parentName: orbitState.kind === 'unassigned'
      ? 'Non assignée'
      : orbitState.kind === 'conflicted'
        ? 'Indéterminé — conflit API'
        : 'Absente de l’instantané orbital',
    orbitRadius: null,
    conflicts,
  };
}

export const CosmicHierarchyEditor: React.FC = () => {
  const { enqueueSnackbar } = useSnackbar();

  const [bodies, setBodies] = useState<CosmicBody[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const initialLoadStarted = useRef(false);

  const [globalTimeDilation, setGlobalTimeDilation] = useState<number>(1.0);
  const [alignmentMultiplier, setAlignmentMultiplier] = useState<number>(1.5);

  const loadHierarchy = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const token = sessionStorage.getItem('auth_token');
      const [responses, memberships] = await Promise.all([
        Promise.all(COSMIC_ENDPOINTS.map(async endpoint => {
          const response = await serverFetch(`/api/admin/cosmic/${endpoint}`, {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          });
          if (!response.ok) throw new Error(`${endpoint}: HTTP ${response.status}`);
          return response.json() as Promise<CosmicApiResponse>;
        })),
        apiService.getCosmicOrbitMemberships(),
      ]);
      setBodies(responses
        .flatMap(response => response.entities.map(entity => normalizeCosmicBody(entity, response.type)))
        .map(body => consolidateOrbitMembership(body, memberships)));
      enqueueSnackbar('Instantané cosmique chargé depuis le serveur', { variant: 'success' });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Erreur inconnue';
      setLoadError(message);
      enqueueSnackbar(`Chargement cosmique impossible : ${message}`, { variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [enqueueSnackbar]);

  useEffect(() => {
    if (initialLoadStarted.current) return;
    initialLoadStarted.current = true;
    void loadHierarchy();
  }, [loadHierarchy]);

  return (
    <Box sx={{ p: 1 }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Box>
          <Typography variant="h5" fontWeight="bold" className="gradient-text" display="flex" alignItems="center" gap={1}>
            <StarIcon sx={{ color: '#eab308' }} />
            Éditeur de la hiérarchie cosmique et des systèmes solaires
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Instantané serveur des orbites, gravités planétaires et corps célestes enregistrés.
          </Typography>
        </Box>
        <Stack direction="row" spacing={2}>
          <Button variant="outlined" startIcon={loading ? <CircularProgress size={18} /> : <RefreshIcon />} onClick={() => void loadHierarchy()} disabled={loading}>
            Actualiser depuis le serveur
          </Button>
          <Button variant="contained" color="primary" startIcon={<SaveIcon />} disabled title="API d'écriture cosmique non implémentée : instantané serveur en lecture seule">
            Enregistrement indisponible
          </Button>
        </Stack>
      </Box>

      {loadError && <Alert severity="error" sx={{ mb: 2 }}>API cosmique indisponible : {loadError}</Alert>}
      {!loadError && !loading && bodies.length === 0 && <Alert severity="info" sx={{ mb: 2 }}>Aucune entité cosmique enregistrée.</Alert>}

      <Grid container spacing={3} mb={3}>
        <Grid size={{ xs: 12, md: 6 }}>
          <Paper sx={{ p: 2.5, bgcolor: 'rgba(5, 10, 25, 0.7)', borderRadius: 3, border: '1px solid rgba(234, 179, 8, 0.2)' }}>
            <Typography variant="h6" fontWeight="bold" color="#eab308" mb={2} display="flex" alignItems="center" gap={1}>
              <OrbitIcon />
              Aperçu local de dilation temporelle
            </Typography>
            <Chip label="Non persisté" size="small" color="warning" variant="outlined" sx={{ mb: 2 }} />
            <Typography variant="body2" color="text.secondary" gutterBottom>
              Simulation d’interface locale : {globalTimeDilation}x. Aucune valeur n’est envoyée au serveur.
            </Typography>
            <Slider
              value={globalTimeDilation}
              min={0.1}
              max={5.0}
              step={0.1}
              onChange={(_, val) => setGlobalTimeDilation(val as number)}
              sx={{ color: '#eab308' }}
            />
            <Divider sx={{ my: 2, borderColor: 'rgba(255,255,255,0.05)' }} />
            <Typography variant="body2" color="text.secondary" gutterBottom>
              Aperçu local du multiplicateur d’alignement : {alignmentMultiplier}x
            </Typography>
            <Slider
              value={alignmentMultiplier}
              min={1.0}
              max={3.0}
              step={0.1}
              onChange={(_, val) => setAlignmentMultiplier(val as number)}
              sx={{ color: '#38bdf8' }}
            />
          </Paper>
        </Grid>

        <Grid size={{ xs: 12, md: 6 }}>
          <Paper sx={{ p: 2.5, bgcolor: 'rgba(5, 10, 25, 0.7)', borderRadius: 3, border: '1px solid rgba(56, 189, 248, 0.2)' }}>
            <Typography variant="h6" fontWeight="bold" color="#38bdf8" mb={2} display="flex" alignItems="center" gap={1}>
              <AlignmentIcon />
              Aperçu local : conjonction des 3 astres
            </Typography>
            <Typography variant="body2" color="text.secondary" mb={2}>
              Démonstration d’interface uniquement. Elle ne déclenche aucun événement et ne persiste aucun état serveur.
            </Typography>
            <Button
              variant="contained"
              sx={{ bgcolor: 'hsl(280, 80%, 55%)', '&:hover': { bgcolor: 'hsl(280, 80%, 45%)' } }}
              fullWidth
              onClick={() => enqueueSnackbar('Aperçu local de conjonction affiché — aucun état serveur modifié', { variant: 'info' })}
            >
              Simuler localement la conjonction
            </Button>
          </Paper>
        </Grid>
      </Grid>

      <Card className="premium-card">
        <CardContent>
          <Typography variant="h6" className="gradient-text" gutterBottom>
            Hiérarchie des Corps Célestes Registrés
          </Typography>
          <TableContainer component={Paper} sx={{ bgcolor: 'transparent', boxShadow: 'none' }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ color: 'text.secondary' }}>Astre / Planète</TableCell>
                  <TableCell sx={{ color: 'text.secondary' }}>Type</TableCell>
                  <TableCell sx={{ color: 'text.secondary' }}>Parent Orbital</TableCell>
                  <TableCell sx={{ color: 'text.secondary' }}>Rayon Orbite (UA)</TableCell>
                  <TableCell sx={{ color: 'text.secondary' }}>Gravité (G)</TableCell>
                  <TableCell sx={{ color: 'text.secondary' }}>Faction Dominante</TableCell>
                  <TableCell sx={{ color: 'text.secondary' }}>Alignement Céleste</TableCell>
                  <TableCell sx={{ color: 'text.secondary' }}>Édition</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {bodies.map(b => (
                  <TableRow key={b.id} hover>
                    <TableCell sx={{ color: '#ffffff', fontWeight: 'bold' }}>
                      <Box display="flex" alignItems="center" gap={1}>
                        {b.type === 'Solar System' ? <StarIcon sx={{ color: '#eab308' }} /> : <PlanetIcon sx={{ color: '#38bdf8' }} />}
                        {b.name}
                      </Box>
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={b.type}
                        size="small"
                        sx={{
                          bgcolor: b.type === 'Solar System' ? 'rgba(234,179,8,0.15)' : b.type === 'Planet' ? 'rgba(56,189,248,0.15)' : 'rgba(168,85,247,0.15)',
                          color: b.type === 'Solar System' ? '#eab308' : b.type === 'Planet' ? '#38bdf8' : '#a855f7',
                        }}
                      />
                    </TableCell>
                    <TableCell sx={{ color: 'text.secondary' }}>
                      <Stack spacing={0.5} alignItems="flex-start">
                        <span>{b.parentName}</span>
                        {b.conflicts.map(conflict => (
                          <Chip key={conflict} label={`Conflit : ${conflict}`} size="small" color="warning" variant="outlined" />
                        ))}
                      </Stack>
                    </TableCell>
                    <TableCell sx={{ color: '#ffffff' }}>{b.orbitRadius === null ? '—' : `${b.orbitRadius} UA`}</TableCell>
                    <TableCell sx={{ color: '#ffffff' }}>{b.gravity} G</TableCell>
                    <TableCell sx={{ color: '#38bdf8' }}>{b.dominantFaction}</TableCell>
                    <TableCell>
                      <FormControlLabel
                        control={
                          <Switch
                            checked={b.alignmentActive}
                            disabled
                            color="warning"
                            size="small"
                          />
                        }
                        label={b.alignmentActive ? 'Actif' : 'Inactif'}
                        sx={{ color: b.alignmentActive ? '#00ff88' : 'text.secondary' }}
                      />
                    </TableCell>
                    <TableCell>
                      <Button
                        component={RouterLink}
                        to={`/templates?type=${encodeURIComponent(cosmicTemplateType(b.type))}`}
                        size="small"
                        variant="outlined"
                      >
                        Modifier JSON
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>
    </Box>
  );
};

export default CosmicHierarchyEditor;
