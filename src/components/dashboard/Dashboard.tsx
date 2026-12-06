import { useTranslation } from 'react-i18next'
import React, { useState, useEffect } from 'react'
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  Alert,
  Chip,
  Grid,
  useTheme,
  CircularProgress as MuiCircularProgress,
  Slider,
  Stack,
} from '@mui/material'
import {
  People as PeopleIcon,
  Assessment as AssessmentIcon,
  Refresh as RefreshIcon,
  Storage as DiskIcon,
  CheckCircle as HealthyIcon,
  VpnKey as LicenseIcon,
} from '@mui/icons-material'
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { useQuery } from '@tanstack/react-query'
import { apiService } from '../../services/api'
import { useAuth } from '../../contexts/AuthContext'
import { useWebSocket } from '../../hooks/useWebSocket'
import type { LogEntry, WebSocketMessage, AdminStats, LicenseStatus } from '../../types/api'
import NexusOverview from './NexusOverview'
import { readLiveMetrics } from '../../services/websocketProtocol'
import { version as packageVersion } from '../../../package.json'
import { readThresholds, thresholdMax, thresholdMin, thresholdStorageKey } from './dashboardThresholds'

const webAdminVersion = import.meta.env.VITE_WEBADMIN_BUILD?.trim() || packageVersion

const Dashboard: React.FC = () => {
  const { user } = useAuth()
  return <InstanceDashboard key={user?.id} />
}

const InstanceDashboard: React.FC = () => {
  const { t, i18n } = useTranslation()
  const { user } = useAuth()
  const theme = useTheme()
  const [, setRecentLogs] = useState<LogEntry[]>([]);

  // Real-time rolling metrics history (last 20 points)
  interface LiveMetricPoint {
    time: string;
    supervisionHz: number | null;
    cpu: number | null;
    memory: number | null;
  }
  const [liveMetricsHistory, setLiveMetricsHistory] = useState<LiveMetricPoint[]>([]);
  const [receivedMeasurements, setReceivedMeasurements] = useState(0);
  const [lastMetricsAt, setLastMetricsAt] = useState<number | null>(null);
  const [serverTimestamp, setServerTimestamp] = useState<number | null>(null);
  const [liveUptime, setLiveUptime] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const storageKey = thresholdStorageKey(user?.id ?? 'default')
  const [thresholds, setThresholds] = useState(() => readThresholds(storageKey))
  const [storageFailed, setStorageFailed] = useState(false)

  const updateThreshold = (metric: keyof typeof thresholds, value: number | number[]) => {
    if (typeof value !== 'number') return
    const next = { ...thresholds, [metric]: value }
    setThresholds(next)
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      setStorageFailed(false)
    } catch {
      setStorageFailed(true)
    }
  }

  // Real data fetch from Zig Backend
  const { data: stats, isLoading, refetch, error } = useQuery<AdminStats>({
    queryKey: ['admin-stats'],
    queryFn: () => apiService.getAdminStats(),
    refetchInterval: 15000, // Refresh every 15s
  })

  const { data: license, isError: licenseUnavailable } = useQuery<LicenseStatus>({
    queryKey: ['instance-license'],
    queryFn: () => apiService.getLicenseStatus(),
    refetchInterval: 30000,
  })

  // WebSocket for real-time logs & metrics
  const { isConnected: wsConnected } = useWebSocket({
    topics: ['metrics'],
    onMessage: (message: WebSocketMessage) => {
      if (message.type === 'log_entry') {
        setRecentLogs(prev => [message.data as LogEntry, ...prev].slice(0, 10));
      } else if (message.type === 'metrics') {
        const payload = readLiveMetrics(message.data);
        if (payload) {
          const timeStr = new Date(message.timestamp || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
          const cpuVal = payload.cpu, memVal = payload.memory;

          if (payload.supervisionHz == null && cpuVal == null && memVal == null && payload.uptime == null) return;
          setReceivedMeasurements(count => count + 1);
          setLastMetricsAt(Date.now());
          setServerTimestamp(message.timestamp || null);
          setLiveUptime(payload.uptime);

          setLiveMetricsHistory(prev => {
            const next = [...prev, {
              time: timeStr,
              supervisionHz: payload.supervisionHz,
              cpu: cpuVal,
              memory: memVal
            }];
            return next.slice(-20);
          });

        }
      }
    },
  });

  const handleRefresh = () => {
    refetch();
  }

  const latest = liveMetricsHistory.at(-1);
  const supervisionHz = latest?.supervisionHz ?? null;
  const telemetryFresh = wsConnected && lastMetricsAt !== null && now - lastMetricsAt < 10000;
  const cpu = telemetryFresh ? latest?.cpu : null
  const memory = telemetryFresh ? latest?.memory : null
  const cpuAlert = cpu != null && cpu > thresholds.cpu
  const memoryAlert = memory != null && memory > thresholds.memory

  if (isLoading) return (
    <Box display="flex" flexDirection="column" justifyContent="center" alignItems="center" height="80vh">
        <MuiCircularProgress size={60} thickness={4} />
        <Typography mt={2} className="gradient-text" fontWeight="bold">{t('interface.loading')}</Typography>
    </Box>
  );

  return (
    <Box className="page-transition">
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Box>
          <Typography variant="h4" component="h1" className="gradient-text" sx={{ fontWeight: 800 }}>
            {t('interface.instanceDashboard')}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {t('interface.welcome', { name: user?.username ?? '' })}
          </Typography>
          <Typography variant="body2" color="text.secondary">WebAdmin {webAdminVersion}</Typography>
        </Box>
        <Box display="flex" gap={1}>
          <Button startIcon={<RefreshIcon />} variant="outlined" onClick={handleRefresh}>{t('interface.refresh')}</Button>
          <Chip
            icon={<HealthyIcon />}
            label={t(telemetryFresh ? 'interface.liveReceived' : wsConnected ? 'interface.liveWaiting' : 'interface.liveOffline')}
            color={telemetryFresh ? "success" : wsConnected ? "warning" : "error"}
            variant="outlined"
            sx={{ fontWeight: 'bold' }}
          />
        </Box>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {t('interface.instanceStatsUnavailable')}
        </Alert>
      )}

      {(cpuAlert || memoryAlert) && (
        <Stack spacing={1} sx={{ mb: 3 }}>
          {cpuAlert && (
            <Alert severity="warning" variant="filled" data-testid="dashboard-cpu-alert" sx={{ borderRadius: 2 }}>
              {t('interface.cpuOverThreshold', { measured: cpu.toFixed(1), threshold: thresholds.cpu })}
            </Alert>
          )}
          {memoryAlert && (
            <Alert severity="warning" variant="filled" data-testid="dashboard-memory-alert" sx={{ borderRadius: 2 }}>
              {t('interface.memoryOverThreshold', { measured: memory.toFixed(1), threshold: thresholds.memory })}
            </Alert>
          )}
        </Stack>
      )}

      {/* Primary KPI Grid */}
      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card className="premium-card">
            <CardContent>
              <Box display="flex" justifyContent="space-between">
                <Box>
                    <Typography color="text.secondary" variant="caption" sx={{ textTransform: 'uppercase', letterSpacing: 1 }}>{t('interface.onlinePlayers')}</Typography>
                    <Typography variant="h3" sx={{ my: 1, fontWeight: 'bold' }}>{stats?.players.online ?? '—'}</Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 'bold' }}>
                      {stats?.players.new_today == null ? t('interface.sqlUnavailable') : t('interface.newToday', { count: stats.players.new_today })}
                    </Typography>
                </Box>
                <PeopleIcon color="primary" sx={{ fontSize: 40, opacity: 0.8 }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card className="premium-card">
            <CardContent>
              <Box display="flex" justifyContent="space-between">
                <Box>
                    <Typography color="text.secondary" variant="caption" sx={{ textTransform: 'uppercase', letterSpacing: 1 }}>{t('interface.license')}</Typography>
                    <Typography variant="h3" sx={{ my: 1, fontWeight: 'bold' }}>
                      {licenseUnavailable ? '—' : license?.unlimited_ccu ? t('interface.unlimited') : (license?.ccu ?? '—')}
                    </Typography>
                    <Typography variant="caption" color={licenseUnavailable ? 'error.main' : 'info.main'} sx={{ fontWeight: 'bold' }}>
                      {licenseUnavailable ? t('interface.unavailable') : `${license?.tier_label ?? t('interface.loading')} • ${t('interface.ccuCovered')}`}
                    </Typography>
                </Box>
                <LicenseIcon color="primary" sx={{ fontSize: 40, opacity: 0.8 }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card className="premium-card">
            <CardContent>
              <Box display="flex" justifyContent="space-between">
                <Box>
                    <Typography color="text.secondary" variant="caption" sx={{ textTransform: 'uppercase', letterSpacing: 1 }}>{t('interface.supervision')}</Typography>
                    <Typography variant="h3" sx={{ my: 1, fontWeight: 'bold' }}>
                      {supervisionHz == null ? '—' : supervisionHz.toFixed(1)}
                    </Typography>
                    <Typography variant="caption" color="success.main" sx={{ fontWeight: 'bold' }}>{t('interface.sampling')}</Typography>
                </Box>
                <AssessmentIcon color="warning" sx={{ fontSize: 40, opacity: 0.8 }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card className="premium-card">
            <CardContent>
              <Box display="flex" justifyContent="space-between">
                <Box>
                    <Typography color="text.secondary" variant="caption" sx={{ textTransform: 'uppercase', letterSpacing: 1 }}>{t('interface.economyVolume')}</Typography>
                    <Typography variant="h3" sx={{ my: 1, fontWeight: 'bold' }}>
                      {stats?.economy.transaction_volume_24h?.toLocaleString() ?? '—'}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 'bold' }}>
                      {stats?.economy.market_active_listings == null ? t('interface.sqlUnavailable') : t('interface.listings', { count: stats.economy.market_active_listings })}
                    </Typography>
                </Box>
                <DiskIcon color="secondary" sx={{ fontSize: 40, opacity: 0.8 }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Nexus Visualization */}
      <NexusOverview />

      <Grid container spacing={3} sx={{ mt: 1 }}>
        {/* Activity & Telemetry Chart */}
        <Grid size={{ xs: 12, lg: 8 }}>
          <Card className="premium-card" sx={{ height: '100%' }}>
            <CardContent>
              <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
                <Typography variant="h6" fontWeight="bold">{t('interface.telemetryActivity')}</Typography>
                <Chip label={t('interface.websocketMeasurements')} size="small" variant="outlined" />
              </Box>
              <Typography variant="caption" color="text.secondary" data-testid="live-metrics-summary" display="block">
                {t('interface.measurements', {
                  count: receivedMeasurements,
                  uptime: liveUptime == null ? '—' : `${liveUptime} s`,
                  time: serverTimestamp == null ? '—' : new Date(serverTimestamp).toLocaleTimeString(i18n.resolvedLanguage),
                })}
              </Typography>
              <Typography variant="caption" color="text.secondary" display="block">
                {t('interface.processCpu')} : {cpu == null ? t('interface.unmeasured') : `${cpu.toFixed(1)} %`} · {t('interface.memory')} : {memory == null ? t('interface.unmeasured') : `${memory.toFixed(1)} %`}
              </Typography>

              <Box sx={{ height: 350, width: '100%', mt: 2 }}>
                {liveMetricsHistory.length === 0 ? (
                  <Alert severity="info">
                    {t('interface.noTelemetry')}
                  </Alert>
                ) : (
                  <ResponsiveContainer>
                    <AreaChart data={liveMetricsHistory}>
                      <defs>
                        <linearGradient id="colorCpu" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={theme.palette.warning.main} stopOpacity={0.3}/>
                          <stop offset="95%" stopColor={theme.palette.warning.main} stopOpacity={0}/>
                        </linearGradient>
                        <linearGradient id="colorTps" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={theme.palette.success.main} stopOpacity={0.3}/>
                          <stop offset="95%" stopColor={theme.palette.success.main} stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                      <XAxis dataKey="time" stroke="rgba(255,255,255,0.3)" fontSize={10} tickLine={false} axisLine={false} />
                      <YAxis yAxisId="percent" domain={[0, 100]} stroke="rgba(255,255,255,0.3)" fontSize={10} tickLine={false} axisLine={false} unit=" %" />
                      <YAxis yAxisId="rate" orientation="right" stroke="rgba(255,255,255,0.3)" fontSize={10} tickLine={false} axisLine={false} unit=" Hz" />
                      <Tooltip contentStyle={{ backgroundColor: '#0f172a', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8 }} />
                      <Area yAxisId="rate" type="monotone" dataKey="supervisionHz" name="Supervision Hz" stroke={theme.palette.success.main} fillOpacity={1} fill="url(#colorTps)" />
                      <Area yAxisId="percent" type="monotone" dataKey="cpu" name="CPU %" stroke={theme.palette.warning.main} fillOpacity={1} fill="url(#colorCpu)" />
                      <Area yAxisId="percent" type="monotone" dataKey="memory" name={t('interface.memory') + ' %'} stroke={theme.palette.info.main} fill={theme.palette.info.main} fillOpacity={0.12} />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </Box>
            </CardContent>
          </Card>
        </Grid>

        {/* Configuration des Seuils de Sécurité */}
        <Grid size={{ xs: 12, lg: 4 }}>
          <Card className="premium-card" sx={{ height: '100%' }}>
            <CardContent>
              <Typography variant="h6" fontWeight="bold" gutterBottom>{t('interface.thresholds')}</Typography>
              <Typography variant="caption" color="text.secondary" paragraph display="block">
                {t('interface.thresholdHelp')}
              </Typography>

              <Box mt={3}>
                <Typography variant="caption" color="text.secondary">{t('interface.thresholdNote')}</Typography>
              </Box>
              {storageFailed && <Alert severity="warning" sx={{ mt: 2 }}>{t('interface.thresholdStorageFailed')}</Alert>}

              <Box mt={2}>
                <Typography id="dashboard-cpu-threshold" variant="caption" color="text.secondary">{t('interface.cpuThreshold', { count: thresholds.cpu })}</Typography>
                <Slider
                  aria-labelledby="dashboard-cpu-threshold"
                  value={thresholds.cpu}
                  onChange={(_, value) => updateThreshold('cpu', value)}
                  disabled={cpu == null}
                  min={thresholdMin}
                  max={thresholdMax}
                  step={1}
                  color="error"
                />
              </Box>

              <Box mt={2}>
                <Typography id="dashboard-memory-threshold" variant="caption" color="text.secondary">{t('interface.memoryThreshold', { count: thresholds.memory })}</Typography>
                <Slider
                  aria-labelledby="dashboard-memory-threshold"
                  value={thresholds.memory}
                  onChange={(_, value) => updateThreshold('memory', value)}
                  disabled={memory == null}
                  min={thresholdMin}
                  max={thresholdMax}
                  step={1}
                  color="error"
                />
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  )
}

export default Dashboard
