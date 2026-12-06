import React, { useState } from 'react';
import {
  Box,
  Typography,
  Card,
  CardContent,
  Grid,
  Button,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  CircularProgress,
  Divider,
  Slider,
  Paper,
} from '@mui/material';
import {
  Casino as LootIcon,
  PlayArrow as RunIcon,
  ShowChart as CurveIcon,
  CheckCircle as CheckIcon,
  Speed as SpeedIcon,
} from '@mui/icons-material';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, LineChart, Line } from 'recharts';
import { apiService } from '../../services/api';

const LootCurvesTab: React.FC = () => {
  const { enqueueSnackbar } = useSnackbar();
  const [selectedTableId, setSelectedTableId] = useState('loot_crypte_commune');
  const [simIterations, setSimIterations] = useState(100000);
  const [simResults, setSimResults] = useState<any>(null);

  const [baseXp, setBaseXp] = useState<number>(100);
  const [xpExponent, setXpExponent] = useState<number>(1.5);

  const { data: tablesData, isLoading: tablesLoading } = useQuery({
    queryKey: ['loot-tables'],
    queryFn: () => apiService.getLootTables(),
  });

  const { data: xpCurvesData } = useQuery({
    queryKey: ['xp-curves'],
    queryFn: () => apiService.getXpCurves(),
  });

  React.useEffect(() => {
    if (xpCurvesData?.config) {
      setBaseXp(xpCurvesData.config.baseXp ?? 100);
      setXpExponent(xpCurvesData.config.exponent ?? 1.5);
    }
  }, [xpCurvesData]);

  const simulateMutation = useMutation({
    mutationFn: () => apiService.runLootSimulation(selectedTableId, simIterations),
    onSuccess: (data) => {
      setSimResults(data);
      enqueueSnackbar(`Simulation Monte-Carlo (${data.iterations.toLocaleString()} tirages) exécutée en ${data.executionTimeMs}ms`, { variant: 'success' });
    },
    onError: () => {
      enqueueSnackbar('Erreur lors de la simulation Monte-Carlo', { variant: 'error' });
    },
  });

  const updateCurveMutation = useMutation({
    mutationFn: () => apiService.updateXpCurves({ baseXp, exponent: xpExponent }),
    onSuccess: () => {
      enqueueSnackbar('Formule de courbe XP mise à jour avec succès', { variant: 'success' });
    },
  });

  const tables = tablesData?.tables || [];
  const selectedTable = tables.find((t) => t.id === selectedTableId) || tables[0];

  // Generate XP curve dataset for Recharts (Levels 1 to 50)
  const xpChartData = Array.from({ length: 50 }, (_, i) => {
    const level = i + 1;
    const xpRequired = Math.round(baseXp * Math.pow(level, xpExponent));
    return { level: `Niv ${level}`, xp: xpRequired };
  });

  // Recharts simulation data
  const simChartData = simResults
    ? [
        { name: 'Commune', count: simResults.commonCount, fill: '#9e9e9e' },
        { name: 'Rare', count: simResults.rareCount, fill: '#2196f3' },
        { name: 'Épique', count: simResults.epicCount, fill: '#9c27b0' },
        { name: 'Légendaire', count: simResults.legendaryCount, fill: '#ff9800' },
      ]
    : [];

  return (
    <Box className="page-transition">
      <Grid container spacing={3} mb={4}>
        {/* Monte-Carlo Loot Simulator */}
        <Grid size={{ xs: 12, lg: 7 }}>
          <Card className="premium-card" sx={{ height: '100%', borderLeft: '4px solid #ff9800 !important' }}>
            <CardContent>
              <Box display="flex" justifyContent="space-between" alignItems="center" mb={2.5}>
                <Box display="flex" alignItems="center" gap={1}>
                  <LootIcon sx={{ color: '#ff9800', fontSize: 24 }} />
                  <Typography variant="h6" fontWeight="bold">Simulateur Monte-Carlo de Loot</Typography>
                </Box>
                <Button
                  variant="contained"
                  color="warning"
                  startIcon={simulateMutation.isPending ? <CircularProgress size={16} /> : <RunIcon />}
                  onClick={() => simulateMutation.mutate()}
                  disabled={simulateMutation.isPending}
                >
                  Exécuter Simulation
                </Button>
              </Box>

              <Grid container spacing={2} mb={3}>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <FormControl size="small" fullWidth>
                    <InputLabel>Table de Loot</InputLabel>
                    <Select
                      value={selectedTableId}
                      label="Table de Loot"
                      onChange={(e) => setSelectedTableId(e.target.value)}
                    >
                      {tables.map((t) => (
                        <MenuItem key={t.id} value={t.id}>
                          {t.name}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <FormControl size="small" fullWidth>
                    <InputLabel>Nombre de Tirages</InputLabel>
                    <Select
                      value={simIterations}
                      label="Nombre de Tirages"
                      onChange={(e) => setSimIterations(Number(e.target.value))}
                    >
                      <MenuItem value={1000}>1 000 tirages</MenuItem>
                      <MenuItem value={10000}>10 000 tirages</MenuItem>
                      <MenuItem value={100000}>100 000 tirages</MenuItem>
                      <MenuItem value={1000000}>1 000 000 tirages</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>
              </Grid>

              {/* Table Drop Probabilities Card */}
              {selectedTable && (
                <Paper sx={{ p: 2, mb: 3, bgcolor: 'rgba(255, 152, 0, 0.05)', border: '1px solid rgba(255, 152, 0, 0.2)' }}>
                  <Typography variant="caption" color="text.secondary" display="block" mb={1}>
                    Probabilités théoriques : {selectedTable.name} (Or min: {selectedTable.minGold}, max: {selectedTable.maxGold})
                  </Typography>
                  <Box display="flex" gap={1} flexWrap="wrap">
                    <Chip label={`Commune: ${(selectedTable.commonChance * 100).toFixed(0)}%`} size="small" variant="outlined" />
                    <Chip label={`Rare: ${(selectedTable.rareChance * 100).toFixed(0)}%`} size="small" color="primary" variant="outlined" />
                    <Chip label={`Épique: ${(selectedTable.epicChance * 100).toFixed(0)}%`} size="small" color="secondary" variant="outlined" />
                    <Chip label={`Légendaire: ${(selectedTable.legendaryChance * 100).toFixed(0)}%`} size="small" color="warning" variant="outlined" />
                  </Box>
                </Paper>
              )}

              {/* Simulation Result Chart */}
              {simResults ? (
                <Box mt={2}>
                  <Box display="flex" justifyContent="space-between" mb={2}>
                    <Typography variant="caption" color="text.secondary">
                      Débit: <strong>{simResults.opsPerSecond?.toLocaleString()} ops/sec</strong> ({simResults.executionTimeMs}ms)
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Or Total Généré: <strong>{simResults.totalGoldMinted?.toLocaleString()} Or</strong>
                    </Typography>
                  </Box>
                  <Box sx={{ height: 220, width: '100%' }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={simChartData}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.1} />
                        <XAxis dataKey="name" stroke="#a0a0a0" fontSize={12} />
                        <YAxis stroke="#a0a0a0" fontSize={12} />
                        <Tooltip />
                        <Bar dataKey="count" fill="#ff9800" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </Box>
                </Box>
              ) : (
                <Box p={4} textAlign="center" border="1px dashed rgba(255,255,255,0.1)" borderRadius={2}>
                  <SpeedIcon sx={{ fontSize: 36, color: 'text.disabled', mb: 1 }} />
                  <Typography variant="body2" color="text.secondary">
                    Cliquez sur "Exécuter Simulation" pour tester les drops en mémoire.
                  </Typography>
                </Box>
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* XP Progression Curve Editor */}
        <Grid size={{ xs: 12, lg: 5 }}>
          <Card className="premium-card" sx={{ height: '100%', borderLeft: '4px solid #2196f3 !important' }}>
            <CardContent>
              <Box display="flex" justifyContent="space-between" alignItems="center" mb={2.5}>
                <Box display="flex" alignItems="center" gap={1}>
                  <CurveIcon sx={{ color: '#2196f3', fontSize: 24 }} />
                  <Typography variant="h6" fontWeight="bold">Courbe d'XP Joueur (Level 1-50)</Typography>
                </Box>
                <Button
                  variant="contained"
                  color="primary"
                  size="small"
                  onClick={() => updateCurveMutation.mutate()}
                  disabled={updateCurveMutation.isPending}
                >
                  Sauvegarder
                </Button>
              </Box>

              <Box mb={3}>
                <Typography variant="caption" color="text.secondary" gutterBottom>
                  XP de Base (Lvl 1) : {baseXp} XP
                </Typography>
                <Slider
                  value={baseXp}
                  min={50}
                  max={500}
                  step={10}
                  onChange={(_, val) => setBaseXp(val as number)}
                  valueLabelDisplay="auto"
                />

                <Typography variant="caption" color="text.secondary" gutterBottom sx={{ mt: 2, display: 'block' }}>
                  Exposant de Progression Exponential ({xpExponent.toFixed(2)})
                </Typography>
                <Slider
                  value={xpExponent}
                  min={1.0}
                  max={2.5}
                  step={0.05}
                  onChange={(_, val) => setXpExponent(val as number)}
                  valueLabelDisplay="auto"
                />
              </Box>

              <Typography variant="caption" color="text.secondary" display="block" mb={1}>
                Formule : <code>XP(Niveau) = Base × (Niveau)^{xpExponent}</code>
              </Typography>

              {/* XP Chart */}
              <Box sx={{ height: 220, width: '100%' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={xpChartData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.1} />
                    <XAxis dataKey="level" stroke="#a0a0a0" fontSize={10} interval={9} />
                    <YAxis stroke="#a0a0a0" fontSize={10} />
                    <Tooltip />
                    <Line type="monotone" dataKey="xp" stroke="#2196f3" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Tables Overview Table */}
      <Card className="premium-card">
        <CardContent>
          <Typography variant="h6" fontWeight="bold" gutterBottom>Catalogue des Tables de Loot</Typography>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ color: 'text.secondary' }}>ID Table</TableCell>
                  <TableCell sx={{ color: 'text.secondary' }}>Nom</TableCell>
                  <TableCell sx={{ color: 'text.secondary' }}>Plage d'Or</TableCell>
                  <TableCell sx={{ color: 'text.secondary' }}>Commune</TableCell>
                  <TableCell sx={{ color: 'text.secondary' }}>Rare</TableCell>
                  <TableCell sx={{ color: 'text.secondary' }}>Épique</TableCell>
                  <TableCell sx={{ color: 'text.secondary' }}>Légendaire</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {tables.map((t) => (
                  <TableRow key={t.id} hover>
                    <TableCell><Typography variant="body2" fontWeight="bold">{t.id}</Typography></TableCell>
                    <TableCell><Typography variant="body2">{t.name}</Typography></TableCell>
                    <TableCell><Typography variant="body2">{t.minGold} - {t.maxGold} Or</Typography></TableCell>
                    <TableCell><Chip label={`${(t.commonChance * 100).toFixed(0)}%`} size="small" variant="outlined" /></TableCell>
                    <TableCell><Chip label={`${(t.rareChance * 100).toFixed(0)}%`} size="small" color="primary" variant="outlined" /></TableCell>
                    <TableCell><Chip label={`${(t.epicChance * 100).toFixed(0)}%`} size="small" color="secondary" variant="outlined" /></TableCell>
                    <TableCell><Chip label={`${(t.legendaryChance * 100).toFixed(0)}%`} size="small" color="warning" variant="outlined" /></TableCell>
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

export default LootCurvesTab;
