import { useCallback, useEffect, useState } from 'react';
import { Alert, Box, Chip, Grid, Paper, Stack, Typography } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiService } from '../../services/api';
import { useWebSocket, type WebSocketMessage } from '../../hooks/useWebSocket';
import { readAdvancedLiveMetrics, readDatabase, readPerformance, readResources, readRuntime } from '../../services/advancedTelemetry';
import { getServerConnection } from '../../config/serverConnection';

const show = (value: number | null | undefined, digits = 0, suffix = '') =>
  value == null ? 'Non mesuré' : `${value.toLocaleString('fr-FR', { maximumFractionDigits: digits })}${suffix}`;
const gib = (value: number | null | undefined) => value == null ? null : value / 1024 ** 3;
const sampleTime = (value: number) => value ? new Date(value).toLocaleTimeString('fr-FR') : 'En attente';
function Measure({ label, value, testId }: { label: string; value: string; testId?: string }) {
  return <Box sx={{ mb: 1.2 }}><Typography color="text.secondary" variant="body2">{label}</Typography><Typography variant="h6" data-testid={testId}>{value}</Typography></Box>;
}
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <Paper sx={{ p: 2.5, height: '100%' }}><Typography variant="h6" sx={{ mb: 2 }}>{title}</Typography>{children}</Paper>;
}
export default function AdvancedServerTelemetry() {
  const target = getServerConnection();
  const [live, setLive] = useState<ReturnType<typeof readAdvancedLiveMetrics>>(null);
  const [frames, setFrames] = useState(0);
  const [sourceTime, setSourceTime] = useState(0);
  const [receivedAt, setReceivedAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [history, setHistory] = useState<{ time: number; memory: number | null; cpu: number | null; tps: number | null }[]>([]);
  const { isConnected } = useWebSocket({ topics: ['metrics'], onMessage: useCallback((message: WebSocketMessage) => {
    if (message.type !== 'metrics' || message.timestamp <= 0 || message.timestamp > Date.now() + 5000) return;
    const metrics = readAdvancedLiveMetrics(message.data);
    if (!metrics) return;
    setLive(metrics); setSourceTime(message.timestamp); setReceivedAt(Date.now()); setFrames(n => n + 1);
    setHistory(previous => [...previous.slice(-59), { time: message.timestamp, memory: metrics.memoryPercent, cpu: metrics.processCpu, tps: metrics.simulationTps }]);
  }, []) });
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  const resources = useQuery({ queryKey: ['advanced-resources', target], queryFn: async () => readResources(await apiService.getAdvancedTelemetrySection('resources')), refetchInterval: 5000, retry: 1 });
  const database = useQuery({ queryKey: ['advanced-database', target], queryFn: async () => readDatabase(await apiService.getAdvancedTelemetrySection('database')), refetchInterval: 5000, retry: 1 });
  const performance = useQuery({ queryKey: ['advanced-performance', target], queryFn: async () => readPerformance(await apiService.getAdvancedTelemetrySection('performance')), refetchInterval: 5000, retry: 1 });
  const runtime = useQuery({ queryKey: ['advanced-runtime', target], queryFn: async () => readRuntime(await apiService.getAdvancedTelemetrySection('realtime')), refetchInterval: 5000, retry: 1 });
  const fresh = isConnected && receivedAt > 0 && now - receivedAt < 10000 && now - sourceTime < 10000;
  const sourceAge = sourceTime ? Math.max(0, now - sourceTime) / 1000 : null;
  const restTimes = [resources.dataUpdatedAt, database.dataUpdatedAt, performance.dataUpdatedAt, runtime.dataUpdatedAt];
  const restFresh = restTimes.every(time => time > 0 && now - time < 15000);
  const errors = [resources, database, performance, runtime].some(query => query.isError);
  const collectorsFresh = fresh && live?.collectorTimestamp != null && now - live.collectorTimestamp < 10000;
  return <Stack spacing={2.5} data-testid="advanced-server-telemetry">
    <Paper sx={{ p: 2.5 }}>
      <Typography variant="h5" sx={{ mb: 1 }}>Télémétries avancées du serveur</Typography>
      <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center">
        <Chip label={fresh ? 'Flux serveur à jour' : 'Flux serveur en attente ou retardé'} color={fresh ? 'success' : 'warning'} />
        <Typography data-testid="advanced-frame-count">{frames} mesures reçues</Typography>
        <Typography color="text.secondary" data-testid="advanced-source-time">Échantillon serveur : {sampleTime(sourceTime)}</Typography>
        <Typography color="text.secondary" data-testid="advanced-source-age">Âge : {show(sourceAge, 1, ' s')}</Typography>
      </Stack>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>Flux continu pour CPU, réseau, simulation, mémoire, joueurs, VR et alertes. Ressources et PostgreSQL actualisés toutes les 5 secondes.</Typography>
    </Paper>
    {(errors || !restFresh) && <Alert severity={errors ? 'warning' : 'info'}>{errors ? 'Une mesure est indisponible. Les dernières valeurs conservées ne constituent pas un nouvel échantillon.' : 'Chargement ou retard des mesures complémentaires.'}</Alert>}
    <Paper sx={{ p: 2.5 }}>
      <Stack direction="row" gap={2} alignItems="center" flexWrap="wrap" sx={{ mb: 2 }}><Typography variant="h6">CPU, débits réseau et simulation</Typography><Chip label={collectorsFresh ? 'Collecteurs à jour' : 'Collecteurs indisponibles ou retardés'} color={collectorsFresh ? 'success' : 'warning'} /></Stack>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}><Measure label="CPU du processus serveur" value={show(live?.processCpu, 3, ' %')} testId="advanced-cpu" /></Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}><Measure label="TPS réels de simulation" value={show(live?.simulationTps, 2, ' ticks/s')} testId="advanced-simulation-tps" /></Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}><Measure label="Débit entrant" value={show(live?.networkInBps == null ? null : live.networkInBps / 1024, 3, ' Kio/s')} testId="advanced-network-in" /></Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}><Measure label="Débit sortant" value={show(live?.networkOutBps == null ? null : live.networkOutBps / 1024, 3, ' Kio/s')} testId="advanced-network-out" /></Grid>
      </Grid>
      <Typography variant="body2" color="text.secondary" data-testid="advanced-collector-time">Mesure serveur : {sampleTime(live?.collectorTimestamp ?? 0)} · fenêtre réelle : {show(live?.measurementWindowSeconds, 3, ' s')} · ticks terminés : {show(live?.simulationTicks)}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>CPU rapporté à la capacité de {show(live?.logicalCpus)} processeurs logiques. Réseau : octets applicatifs effectivement transférés par les transports instrumentés du jeu et du WebAdmin, hors chiffrement TLS et trafic de la base.</Typography>
      <Box sx={{ mt: 2.5 }} aria-label="Pression de la file monde">
        <Typography variant="subtitle1" sx={{ mb: 1 }}>Pression de la file monde</Typography>
        {live?.worldInputPressure ? <>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 6, md: 3 }}><Measure label="Reports" value={show(live.worldInputPressure.deferred)} testId="advanced-ingress-deferred" /></Grid>
            <Grid size={{ xs: 12, sm: 6, md: 3 }}><Measure label="Reprises" value={show(live.worldInputPressure.resumed)} testId="advanced-ingress-resumed" /></Grid>
            <Grid size={{ xs: 12, sm: 6, md: 3 }}><Measure label="Expirations" value={show(live.worldInputPressure.expired)} testId="advanced-ingress-expired" /></Grid>
            <Grid size={{ xs: 12, sm: 6, md: 3 }}><Measure label="Refus par connexion" value={show(live.worldInputPressure.registrationRefused)} testId="advanced-ingress-refused" /></Grid>
          </Grid>
          <Typography variant="body2" color="text.secondary">Totaux depuis le démarrage du processus, au dernier échantillon serveur.</Typography>
        </> : <Typography variant="body2" color="text.secondary">Compteurs de pression indisponibles sur ce flux.</Typography>}
      </Box>
      {!collectorsFresh && <Alert severity="info" sx={{ mt: 2 }}>Ce serveur n'a pas encore transmis de fenêtre de mesure récente. Aucune cadence configurée ni fréquence de supervision n'est utilisée comme TPS.</Alert>}
    </Paper>
    <Grid container spacing={2.5}>
      <Grid size={{ xs: 12, md: 4 }}><Section title="Ressources de la machine">
        <Measure label="RAM physique utilisée" value={`${show(gib(resources.data?.memoryUsed), 2)} / ${show(gib(resources.data?.memoryTotal), 2)} Gio`} testId="advanced-memory" />
        <Measure label="Charge mémoire en direct" value={show(live?.memoryPercent, 1, ' %')} />
        <Measure label="Disque utilisé sur le volume du serveur" value={`${show(gib(resources.data?.diskUsed), 2)} / ${show(gib(resources.data?.diskTotal), 2)} Gio`} testId="advanced-disk" />
        <Typography variant="caption" color="text.secondary">Dernière lecture : {sampleTime(resources.dataUpdatedAt)} — mémoire de la machine, pas uniquement du processus.</Typography>
      </Section></Grid>
      <Grid size={{ xs: 12, md: 4 }}><Section title="PostgreSQL">
        <Chip label={database.data?.available ? 'Sonde disponible' : 'Sonde en attente ou indisponible'} color={database.data?.available && !database.isError && now - database.dataUpdatedAt < 15000 ? 'success' : 'warning'} sx={{ mb: 2 }} />
        <Measure label="Latence de la sonde SELECT 1" value={show(database.data?.latency, 3, ' ms')} testId="advanced-database-latency" />
        <Measure label="Joueurs enregistrés en base" value={show(database.data?.players)} testId="advanced-database-players" />
        <Typography variant="caption" color="text.secondary" data-testid="advanced-database-time">Dernière lecture : {sampleTime(database.dataUpdatedAt)}</Typography>
      </Section></Grid>
      <Grid size={{ xs: 12, md: 4 }}><Section title="Activité du monde">
        <Measure label="Joueurs en ligne (ECS)" value={show(live?.players)} testId="advanced-players" />
        <Measure label="PNJ de combat (ECS)" value={show(runtime.data?.npcs)} testId="advanced-npcs" />
        <Measure label="Temps de fonctionnement" value={show(live?.uptime, 0, ' s')} testId="advanced-uptime" />
        <Typography variant="caption" color="text.secondary">État complémentaire du monde : {sampleTime(runtime.data?.timestamp ?? 0)}</Typography>
      </Section></Grid>
      <Grid size={{ xs: 12, md: 4 }}><Section title="Réalité virtuelle">
        <Measure label="Sessions VR actives" value={show(live?.vrPlayers)} testId="advanced-vr" />
        <Measure label="Lanceurs de sorts VR actifs" value={show(live?.spellCasters)} />
        <Measure label="Latence VR" value={show(live?.vrLatency, 2, ' ms')} />
        <Measure label="Impulsions haptiques envoyées" value={show(live?.hapticPulses)} />
      </Section></Grid>
      <Grid size={{ xs: 12, md: 4 }}><Section title="Boucle de supervision">
        <Measure label="Fréquence observée" value={show(live?.supervisionHz, 2, ' Hz')} />
        <Measure label="Période de supervision rapportée" value={show(performance.data?.supervisionPeriodMs, 2, ' ms')} />
        <Alert severity="info">Ces valeurs décrivent la supervision. Les TPS réels sont mesurés séparément à partir des ticks terminés et du temps réellement écoulé.</Alert>
      </Section></Grid>
      <Grid size={{ xs: 12, md: 4 }}><Section title="Alertes du serveur">
        <Measure label="Alertes dans la fenêtre reçue" value={live?.alerts == null ? 'En attente' : String(live.alerts.length)} testId="advanced-alert-count" />
        {live?.alerts?.map((alert, i) => <Alert key={`${alert.title}-${i}`} severity={alert.severity === 'critical' ? 'error' : alert.severity === 'warning' ? 'warning' : 'info'} sx={{ mb: 1 }}>{alert.title} : {alert.message}</Alert>)}
        {live?.alerts?.length === 0 && <Typography variant="body2" color="text.secondary">Aucune alerte dans le dernier échantillon.</Typography>}
      </Section></Grid>
    </Grid>
    <Paper sx={{ p: 2.5 }}><Typography variant="h6" sx={{ mb: 2 }}>CPU et TPS — mesures de simulation</Typography>
      <Box sx={{ height: 240 }}><ResponsiveContainer width="100%" height="100%"><LineChart data={history}><CartesianGrid strokeDasharray="3 3" opacity={0.2} /><XAxis dataKey="time" tickFormatter={sampleTime} minTickGap={60} /><YAxis yAxisId="cpu" domain={[0, 100]} unit=" %" /><YAxis yAxisId="tps" orientation="right" unit=" TPS" /><Tooltip labelFormatter={value => sampleTime(Number(value))} /><Line yAxisId="cpu" dataKey="cpu" name="CPU du processus (%)" stroke="#00d2ff" dot={false} isAnimationActive={false} connectNulls={false} /><Line yAxisId="tps" dataKey="tps" name="TPS de simulation" stroke="#a855f7" dot={false} isAnimationActive={false} connectNulls={false} /></LineChart></ResponsiveContainer></Box>
    </Paper>
    <Paper sx={{ p: 2.5 }}><Typography variant="h6" sx={{ mb: 2 }}>Mémoire de la machine — derniers échantillons serveur</Typography>
      <Box sx={{ height: 240 }}><ResponsiveContainer width="100%" height="100%"><LineChart data={history}><CartesianGrid strokeDasharray="3 3" opacity={0.2} /><XAxis dataKey="time" tickFormatter={sampleTime} minTickGap={60} /><YAxis domain={[0, 100]} unit=" %" /><Tooltip labelFormatter={value => sampleTime(Number(value))} /><Line type="monotone" dataKey="memory" name="RAM utilisée (%)" stroke="#00d2ff" dot={false} isAnimationActive={false} connectNulls={false} /></LineChart></ResponsiveContainer></Box>
    </Paper>
    <Alert severity="info">Les mesures de cluster multi-machine, de réplication, de rollback et de moteur Phase 6–15 ne sont pas exposées par ce serveur. Aucune valeur de démonstration n'est utilisée.</Alert>
  </Stack>;
}
