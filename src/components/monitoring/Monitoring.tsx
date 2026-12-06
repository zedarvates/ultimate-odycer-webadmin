import React, { useState, useCallback, useMemo, useRef } from 'react';
import {
  Box,
  Tabs,
  Tab,
  Paper,
  Typography,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Button,
  IconButton,
  Chip,
  Alert,
  Grid,
  useTheme,
  useMediaQuery,
} from '@mui/material';
import {
  Search as SearchIcon,
  Download as DownloadIcon,
  PlayArrow as PlayIcon,
  Stop as StopIcon,
  Refresh as RefreshIcon,
} from '@mui/icons-material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import type { GridColDef, GridPaginationModel, GridRenderCellParams } from '@mui/x-data-grid';
import { format } from 'date-fns';
import { useQuery } from '@tanstack/react-query';
import { 
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  Legend, PieChart, Pie, Cell
} from 'recharts';

import { apiService } from '../../services/api';
import { useWebSocket, type WebSocketMessage } from '../../hooks/useWebSocket';
import { normalizeLogEntry, summarizeObservedLogs, readLogPage } from '../../services/logProtocol';
import type { LogEntry } from '../../types/api';
import { markMonitoringDataGridLoadStart } from '../../utils/clientPerformance';
import { BossPhaseStatusCard } from './BossPhaseStatusCard';
import { ClusterIpcTopologyMonitor } from './ClusterIpcTopologyMonitor';
import InstanceMatchmakerMonitor from './InstanceMatchmakerMonitor';
import ClusterLoadBalancerMonitor from './ClusterLoadBalancerMonitor';
import Phase6EngineAdvancedTelemetry from './Phase6EngineAdvancedTelemetry';
import KeysetCursorMonitor from './KeysetCursorMonitor';
import WebSocketTelemetryBridgeMonitor from './WebSocketTelemetryBridgeMonitor';
import Phase7EngineAdvancedMonitor from './Phase7EngineAdvancedMonitor';
import WorldEventSyncMonitor from './WorldEventSyncMonitor';
import Phase8EngineAdvancedMonitor from './Phase8EngineAdvancedMonitor';
import Phase9EngineAdvancedMonitor from './Phase9EngineAdvancedMonitor';
import Phase10EngineAdvancedMonitor from './Phase10EngineAdvancedMonitor';
import Phase11EngineAdvancedMonitor from './Phase11EngineAdvancedMonitor';
import Phase12EngineAdvancedMonitor from './Phase12EngineAdvancedMonitor';
import Phase13EngineAdvancedMonitor from './Phase13EngineAdvancedMonitor';
import Phase14EngineAdvancedMonitor from './Phase14EngineAdvancedMonitor';
import Phase15EngineAdvancedMonitor from './Phase15EngineAdvancedMonitor';
import AdvancedServerTelemetry from './AdvancedServerTelemetry';
import ServerHealthPanel from './ServerHealthPanel';
import DatabaseMonitoringPanel from './DatabaseMonitoringPanel';

const MonitoringDataGrid = React.lazy(() => {
  markMonitoringDataGridLoadStart();
  return import('./MonitoringDataGrid');
});
const showDemoMonitors = import.meta.env.DEV && import.meta.env.VITE_ENABLE_MOCK_API === 'true';

interface LogFilters {
  search: string;
  level: string;
  source: string;
  startDate: Date | null;
  endDate: Date | null;
}

interface AuditFilters {
  userId: string;
  action: string;
  startDate: Date | null;
  endDate: Date | null;
}

const ErrorMonitoringDashboard = ({ logs, showDemo }: { logs: LogEntry[]; showDemo: boolean }) => {
  const summary = useMemo(() => summarizeObservedLogs(logs), [logs]);
  const errorData = summary.byMinute;
  const colors = ['#6a00ff', '#00d2ff', '#ff0055', '#ffcc00'];
  const pieData = summary.bySource.map((source, index) => ({ ...source, color: colors[index % colors.length] }));

  return (
    <Box sx={{ mt: 2 }}>
      <Alert severity="info" sx={{ mb: 2 }} data-testid="observed-log-summary">
        Fenêtre observée : {summary.total} logs reçus, {summary.errors} erreurs et {summary.warnings} avertissements. Ces compteurs portent sur les logs disponibles, pas sur un historique complet de 24 h.
      </Alert>
      {showDemo && <Box mb={3}>
        <Alert severity="warning">Aperçu de développement : données de démonstration.</Alert>
        <BossPhaseStatusCard />
      </Box>}
      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 8 }}>
          <Paper className="premium-card" sx={{ p: 3, height: 400 }}>
            <Typography variant="h6" className="gradient-text" gutterBottom>Erreurs de la fenêtre observée</Typography>
            <ResponsiveContainer width="100%" height="90%">
              <AreaChart data={errorData}>
                <defs>
                  <linearGradient id="colorErrors" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#ff0055" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#ff0055" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" stroke="rgba(255,255,255,0.5)" fontSize={12} />
                <YAxis stroke="rgba(255,255,255,0.5)" fontSize={12} />
                <Tooltip contentStyle={{ backgroundColor: 'rgba(20, 20, 25, 0.9)', border: '1px solid rgba(255,255,255,0.1)' }} />
                <Area type="monotone" dataKey="errors" stroke="#ff0055" fillOpacity={1} fill="url(#colorErrors)" strokeWidth={3} />
                <Area type="monotone" dataKey="warnings" stroke="#ffcc00" fillOpacity={0} strokeWidth={2} strokeDasharray="5 5" />
              </AreaChart>
            </ResponsiveContainer>
          </Paper>
        </Grid>

        <Grid size={{ xs: 12, md: 4 }}>
          <Paper className="premium-card" sx={{ p: 3, height: 400 }}>
            <Typography variant="h6" className="gradient-text" gutterBottom>Distribution par Source</Typography>
            <ResponsiveContainer width="100%" height="90%">
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {pieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend verticalAlign="bottom" height={36}/>
              </PieChart>
            </ResponsiveContainer>
          </Paper>
        </Grid>

        <Grid size={{ xs: 12 }}>
          <Paper className="premium-card" sx={{ p: 3 }}>
            <Typography variant="h6" className="gradient-text" gutterBottom>Top des Erreurs Récurrentes</Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 2 }}>
              {summary.recurring.length === 0 && <Typography color="text.secondary">Aucune erreur dans les logs reçus.</Typography>}
              {summary.recurring.map((err, i) => (
                <Box key={i} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', p: 2, bgcolor: 'rgba(255,255,255,0.03)', borderRadius: 2 }}>
                  <Box>
                    <Typography variant="body1" fontWeight="bold">{err.msg}</Typography>
                    <Typography variant="caption" color="text.secondary">Occurrence: {err.count} fois</Typography>
                  </Box>
                  <Chip label={`${err.count} occurrences observées`} color="error" size="small" variant="outlined" />
                </Box>
              ))}
            </Box>
          </Paper>
        </Grid>
      </Grid>
    </Box>
  );
};

const Monitoring: React.FC = () => {
  const showDemoMonitors = import.meta.env.DEV && import.meta.env.VITE_ENABLE_MOCK_API === 'true';
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [activeTab, setActiveTab] = useState(0);
  const [isStreaming, setIsStreaming] = useState(false);
  const [logFilters, setLogFilters] = useState<LogFilters>({
    search: '',
    level: '',
    source: '',
    startDate: null,
    endDate: null,
  });
  const [auditFilters, setAuditFilters] = useState<AuditFilters>({
    userId: '',
    action: '',
    startDate: null,
    endDate: null,
  });
  const [logPagination, setLogPagination] = useState<GridPaginationModel>({
    page: 0,
    pageSize: 50,
  });
  const [auditPagination, setAuditPagination] = useState<GridPaginationModel>({
    page: 0,
    pageSize: 50,
  });
  const [realTimeLogs, setRealTimeLogs] = useState<LogEntry[]>([]);
  const liveLogSequence = useRef(0);

  // WebSocket for real-time logs
  const { isConnected } = useWebSocket({
    topics: ['logs'],
    onMessage: useCallback((message: WebSocketMessage) => {
      if (message.type === 'log_entry' || message.type === 'logs') {
        const logEntry = normalizeLogEntry(message.data, message.timestamp);
        if (logEntry) {
          const row = { ...logEntry, id: `live-${++liveLogSequence.current}` };
          setRealTimeLogs(prev => [row, ...prev.slice(0, 999)]);
        }
      }
    }, []),
  });

  // API queries
  const {
    data: logsData,
    isLoading: logsLoading,
    error: logsError,
    refetch: refetchLogs,
  } = useQuery({
    queryKey: ['logs', logFilters, logPagination],
    queryFn: () =>
      apiService.getLogs({
        limit: logPagination.pageSize,
        offset: logPagination.page * logPagination.pageSize,
        level: logFilters.level || undefined,
        source: logFilters.source || undefined,
        startDate: logFilters.startDate ? logFilters.startDate.toISOString() : undefined,
        endDate: logFilters.endDate ? logFilters.endDate.toISOString() : undefined,
        search: logFilters.search || undefined,
      }),
    enabled: (activeTab === 0 || activeTab === 2) && !isStreaming,
    refetchInterval: activeTab === 2 && !isStreaming ? 15000 : false,
    retry: false,
  });

  const {
    data: auditData,
    isLoading: auditLoading,
    error: auditError,
    refetch: refetchAudit,
  } = useQuery({
    queryKey: ['audit-logs', auditFilters, auditPagination],
    queryFn: () =>
      apiService.getAuditLogs({
        limit: auditPagination.pageSize,
        offset: auditPagination.page * auditPagination.pageSize,
        userId: auditFilters.userId || undefined,
        event_type: auditFilters.action || undefined,
        startDate: auditFilters.startDate ? auditFilters.startDate.toISOString() : undefined,
        endDate: auditFilters.endDate ? auditFilters.endDate.toISOString() : undefined,
      }),
    enabled: activeTab === 1,
    retry: false,
  });

  // DataGrid columns
  const logColumns: GridColDef[] = [
    {
      field: 'timestamp',
      headerName: 'Timestamp',
      width: 180,
      valueFormatter: (value) => format(new Date(value), 'yyyy-MM-dd HH:mm:ss'),
    },
    {
      field: 'level',
      headerName: 'Level',
      width: 100,
      renderCell: (params: GridRenderCellParams) => {
        const colors = {
          debug: 'default',
          info: 'info',
          warning: 'warning',
          error: 'error',
          critical: 'error',
        } as const;
        return (
          <Chip
            label={params.value}
            color={colors[params.value as keyof typeof colors] || 'default'}
            size="small"
          />
        );
      },
    },
    {
      field: 'source',
      headerName: 'Source',
      width: 120,
    },
    {
      field: 'message',
      headerName: 'Message',
      flex: 1,
      minWidth: 300,
    },
  ];

  const auditColumns: GridColDef[] = [
    {
      field: 'timestamp',
      headerName: 'Timestamp',
      width: 180,
      valueFormatter: (value) => format(new Date(value), 'yyyy-MM-dd HH:mm:ss'),
    },
    {
      field: 'user_id',
      headerName: 'Compte acteur',
      width: 120,
    },
    {
      field: 'event_type',
      headerName: 'Événement',
      width: 150,
    },
    {
      field: 'resource_type',
      headerName: 'Resource',
      width: 120,
    },
    {
      field: 'resource_id',
      headerName: 'Resource ID',
      width: 120,
    },
    {
      field: 'ip_address',
      headerName: 'IP Address',
      width: 130,
    },
  ];

  const handleTabChange = (_event: React.SyntheticEvent, newValue: number) => {
    setActiveTab(newValue);
  };

  const handleLogFilterChange = <K extends keyof LogFilters>(field: K, value: LogFilters[K]) => {
    setLogFilters(prev => ({ ...prev, [field]: value }));
    setLogPagination(prev => ({ ...prev, page: 0 }));
  };

  const handleAuditFilterChange = <K extends keyof AuditFilters>(field: K, value: AuditFilters[K]) => {
    setAuditFilters(prev => ({ ...prev, [field]: value }));
  };

  const handleExport = async (format: 'csv' | 'json') => {
    try {
      let exportParams: Record<string, unknown> = { format };

      if (activeTab === 0) {
        // Server logs
        exportParams = {
          ...exportParams,
          level: logFilters.level || undefined,
          source: logFilters.source || undefined,
          startDate: logFilters.startDate ? logFilters.startDate.toISOString() : undefined,
          endDate: logFilters.endDate ? logFilters.endDate.toISOString() : undefined,
          search: logFilters.search || undefined,
        };
      } else if (activeTab === 1) {
        // Audit logs - for now, use basic date range
        exportParams = {
          ...exportParams,
          startDate: auditFilters.startDate ? auditFilters.startDate.toISOString() : undefined,
          endDate: auditFilters.endDate ? auditFilters.endDate.toISOString() : undefined,
        };
      }

      const blob = await apiService.exportLogs(exportParams);

      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `logs.${format}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Export failed:', error);
    }
  };

  const toggleStreaming = () => {
    setIsStreaming(current => !current);
    setLogPagination(prev => ({ ...prev, page: 0 }));
  };

  const liveWindow = useMemo(() => {
    try {
      return { ...readLogPage({ logs: realTimeLogs }, {
        level: logFilters.level || undefined, source: logFilters.source || undefined,
        search: logFilters.search || undefined,
        startDate: logFilters.startDate?.toISOString(), endDate: logFilters.endDate?.toISOString(),
        limit: 1000,
      }), error: null };
    } catch {
      return { logs: [] as LogEntry[], total: 0, error: 'Filtres du flux direct invalides.' };
    }
  }, [realTimeLogs, logFilters]);
  const logWindowKnown = isStreaming
    ? !liveWindow.error && (isConnected || realTimeLogs.length > 0)
    : !!logsData && !logsError && !logsLoading;
  const observedLogs = isStreaming ? liveWindow.logs : logsData?.logs || [];
  const currentLogs = isStreaming
    ? liveWindow.logs.slice(logPagination.page * logPagination.pageSize, (logPagination.page + 1) * logPagination.pageSize)
    : logWindowKnown ? logsData?.logs || [] : [];
  const currentAuditLogs = auditError ? [] : auditData?.logs || [];
  const auditDistribution = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of currentAuditLogs) counts.set(entry.event_type, (counts.get(entry.event_type) ?? 0) + 1);
    return [...counts].map(([name, value], index) => ({ name, value, color: ['#6a00ff', '#00d2ff', '#4caf50', '#f44336'][index % 4] }));
  }, [currentAuditLogs]);


  return (
    <LocalizationProvider dateAdapter={AdapterDateFns}>
      <Box sx={{ width: '100%', p: 3 }} className="page-transition">
        <Typography variant="h4" gutterBottom className="gradient-text">
          Monitoring & Logs
        </Typography>

        <Paper sx={{ width: '100%', mb: 2 }}>
          <Tabs value={activeTab} onChange={handleTabChange} sx={{ borderBottom: 1, borderColor: 'divider' }}>
            <Tab label="Server Logs" />
            <Tab label="Audit Logs" />
            <Tab label="Error Monitoring" />
            <Tab label="Télémétries avancées" />
            <Tab label="Santé du serveur" />
            <Tab label="Base de données" />
          </Tabs>

          {/* Controls */}
          <Box sx={{ p: 2, display: activeTab >= 3 ? 'none' : 'flex', flexDirection: isMobile ? 'column' : 'row', flexWrap: 'wrap', gap: 2, alignItems: 'center' }}>
            {activeTab === 0 && (
              <>
                <TextField
                  size="small"
                  placeholder="Search logs..."
                  value={logFilters.search}
                  onChange={(e) => handleLogFilterChange('search', e.target.value)}
                  InputProps={{
                    startAdornment: <SearchIcon sx={{ mr: 1, color: 'text.secondary' }} />,
                  }}
                  sx={{ minWidth: 200 }}
                />

                <FormControl size="small" sx={{ minWidth: 120 }}>
                  <InputLabel>Level</InputLabel>
                  <Select
                    value={logFilters.level}
                    label="Level"
                    title="Filter by log level"
                    onChange={(e) => handleLogFilterChange('level', e.target.value)}
                  >
                    <MenuItem value="">All</MenuItem>
                    <MenuItem value="debug">Debug</MenuItem>
                    <MenuItem value="info">Info</MenuItem>
                    <MenuItem value="warning">Warning</MenuItem>
                    <MenuItem value="error">Error</MenuItem>
                    <MenuItem value="critical">Critical</MenuItem>
                  </Select>
                </FormControl>

                <FormControl size="small" sx={{ minWidth: 120 }}>
                  <InputLabel>Source</InputLabel>
                  <Select
                    value={logFilters.source}
                    label="Source"
                    title="Filter by log source"
                    onChange={(e) => handleLogFilterChange('source', e.target.value)}
                  >
                    <MenuItem value="">All</MenuItem>
                    <MenuItem value="server">Server</MenuItem>
                    <MenuItem value="api">API</MenuItem>
                    <MenuItem value="database">Database</MenuItem>
                    <MenuItem value="auth">Auth</MenuItem>
                  </Select>
                </FormControl>

                <DatePicker
                  label="Start Date"
                  value={logFilters.startDate}
                  onChange={(date) => handleLogFilterChange('startDate', date)}
                  slotProps={{ textField: { size: 'small' } }}
                />

                <DatePicker
                  label="End Date"
                  value={logFilters.endDate}
                  onChange={(date) => handleLogFilterChange('endDate', date)}
                  slotProps={{ textField: { size: 'small' } }}
                />

                <IconButton
                  onClick={toggleStreaming}
                  color={isStreaming ? 'error' : 'success'}
                  title={isStreaming ? "Afficher l'historique" : 'Afficher les logs en direct'}
                >
                  {isStreaming ? <StopIcon /> : <PlayIcon />}
                </IconButton>

                <Chip
                  label={isConnected ? 'Connected' : 'Disconnected'}
                  color={isConnected ? 'success' : 'error'}
                  size="small"
                />
                <Typography variant="caption" sx={{ whiteSpace: 'nowrap' }} data-testid="live-log-count">{realTimeLogs.length} logs reçus en direct · fenêtre limitée à 1000 lignes</Typography>
              </>
            )}

            {activeTab === 1 && (
              <>
                <TextField
                  size="small"
                  placeholder="User ID..."
                  value={auditFilters.userId}
                  onChange={(e) => handleAuditFilterChange('userId', e.target.value)}
                  sx={{ minWidth: 120 }}
                />

                <FormControl size="small" sx={{ minWidth: 150 }}>
                  <InputLabel>Action</InputLabel>
                  <Select
                    value={auditFilters.action}
                    label="Action"
                    title="Filter by audit action"
                    onChange={(e) => handleAuditFilterChange('action', e.target.value)}
                  >
                    <MenuItem value="">All</MenuItem>
                    <MenuItem value="login">Login</MenuItem>
                    <MenuItem value="logout">Logout</MenuItem>
                    <MenuItem value="create">Create</MenuItem>
                    <MenuItem value="update">Update</MenuItem>
                    <MenuItem value="delete">Delete</MenuItem>
                  </Select>
                </FormControl>

                <DatePicker
                  label="Start Date"
                  value={auditFilters.startDate}
                  onChange={(date) => handleAuditFilterChange('startDate', date)}
                  slotProps={{ textField: { size: 'small' } }}
                />

                <DatePicker
                  label="End Date"
                  value={auditFilters.endDate}
                  onChange={(date) => handleAuditFilterChange('endDate', date)}
                  slotProps={{ textField: { size: 'small' } }}
                />
              </>
            )}

            <Box sx={{ ml: 'auto', display: 'flex', gap: 1 }}>
              <IconButton onClick={() => activeTab === 1 ? refetchAudit() : refetchLogs()}>
                <RefreshIcon />
              </IconButton>

              <Button
                variant="outlined"
                startIcon={<DownloadIcon />}
                onClick={() => handleExport('csv')}
                disabled
                title="Export non vérifié pour cette source de logs"
                size="small"
              >
                CSV
              </Button>

              <Button
                variant="outlined"
                startIcon={<DownloadIcon />}
                onClick={() => handleExport('json')}
                disabled
                title="Export non vérifié pour cette source de logs"
                size="small"
              >
                JSON
              </Button>
            </Box>
          </Box>
        </Paper>

        {/* Error alerts */}
        {activeTab !== 1 && !isStreaming && logsError && <Alert severity="error" sx={{ mb: 2 }}>Historique des logs indisponible. Aucun état de santé ni résultat vide n’a été substitué.</Alert>}
        {activeTab === 1 && auditError && <Alert severity="error" sx={{ mb: 2 }}>Historique d’audit indisponible. Aucun compteur n’a été substitué.</Alert>}
        {isStreaming && liveWindow.error && <Alert severity="error">{liveWindow.error}</Alert>}
        {isStreaming && !isConnected && <Alert severity="warning">Flux direct déconnecté. Les lignes conservées sont les dernières reçues.</Alert>}
        {activeTab !== 1 && !logWindowKnown && !logsError && !liveWindow.error && <Typography role="status">{isStreaming ? 'En attente de logs reçus.' : 'Chargement des logs…'}</Typography>}
        {activeTab === 1 && auditLoading && <Typography role="status">Chargement de l’audit…</Typography>}

        {/* Data grids */}
        {activeTab === 0 && (
          <>
            {logWindowKnown && <Paper sx={{ height: 600, width: '100%' }}>
              <React.Suspense fallback={<Box sx={{ display: 'grid', height: '100%', placeItems: 'center' }}>Chargement de la grille...</Box>}>
                <MonitoringDataGrid
                  rows={currentLogs}
                  columns={logColumns}
                  loading={logsLoading && !isStreaming}
                  paginationModel={logPagination}
                  onPaginationModelChange={setLogPagination}
                  pageSizeOptions={[25, 50, 100]}
                  paginationMode="server"
                  rowCount={isStreaming ? liveWindow.total : logsData?.total || 0}
                  getRowId={(row) => row.id ?? `${row.timestamp}-${row.message}`}
                  disableRowSelectionOnClick
                />
              </React.Suspense>
            </Paper>}

            {!showDemoMonitors && <Alert severity="info" sx={{ mt: 3 }}>
              Les panneaux de simulation sont réservés à l’aperçu de développement. Ils ne constituent pas des mesures du serveur.
            </Alert>}
            {showDemoMonitors && <>
            <Alert severity="warning" sx={{ mt: 3 }}>Aperçu de développement : données de démonstration.</Alert>
            <Box sx={{ mt: 3 }}>
              <ClusterIpcTopologyMonitor />
            </Box>

            <Box sx={{ mt: 3 }}>
              <InstanceMatchmakerMonitor />
            </Box>

            <Box sx={{ mt: 3 }}>
              <ClusterLoadBalancerMonitor />
            </Box>

            <Box sx={{ mt: 3 }}>
              <Phase6EngineAdvancedTelemetry />
            </Box>

            <Box sx={{ mt: 3 }}>
              <KeysetCursorMonitor />
            </Box>

            <Box sx={{ mt: 3 }}>
              <WebSocketTelemetryBridgeMonitor />
            </Box>

            <Box sx={{ mt: 3 }}>
              <Phase7EngineAdvancedMonitor />
            </Box>

            <Box sx={{ mt: 3 }}>
              <WorldEventSyncMonitor />
            </Box>

            <Box sx={{ mt: 3 }}>
              <Phase8EngineAdvancedMonitor />
            </Box>

            <Box sx={{ mt: 3 }}>
              <Phase9EngineAdvancedMonitor />
            </Box>

            <Box sx={{ mt: 3 }}>
              <Phase10EngineAdvancedMonitor />
            </Box>

            <Box sx={{ mt: 3 }}>
              <Phase11EngineAdvancedMonitor />
            </Box>

            <Box sx={{ mt: 3 }}>
              <Phase12EngineAdvancedMonitor />
            </Box>

            <Box sx={{ mt: 3 }}>
              <Phase13EngineAdvancedMonitor />
            </Box>

            <Box sx={{ mt: 3 }}>
              <Phase14EngineAdvancedMonitor />
            </Box>

            <Box sx={{ mt: 3 }}>
              <Phase15EngineAdvancedMonitor />
            </Box>
            </>}
          </>
        )}

        {activeTab === 1 && !auditError && !!auditData && (
          <Grid container spacing={3}>
            <Grid size={{ xs: 12, md: 4 }}>
              <Paper className="premium-card" sx={{ p: 3, height: 400, mb: 2 }}>
                <Typography variant="h6" className="gradient-text" gutterBottom>Actions d’audit reçues</Typography>
                <ResponsiveContainer width="100%" height="90%">
                  <PieChart>
                    <Pie
                      data={auditDistribution}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={80}
                      paddingAngle={5}
                      dataKey="value"
                    >
                      {auditDistribution.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </Paper>
            </Grid>
            <Grid size={{ xs: 12, md: 8 }}>
              <Paper sx={{ height: 400, width: '100%', mb: 2 }}>
                <React.Suspense fallback={<Box sx={{ display: 'grid', height: '100%', placeItems: 'center' }}>Chargement de la grille...</Box>}>
                  <MonitoringDataGrid
                    rows={currentAuditLogs}
                    columns={auditColumns}
                    loading={auditLoading}
                    paginationModel={auditPagination}
                    onPaginationModelChange={setAuditPagination}
                    pageSizeOptions={[25, 50, 100]}
                    paginationMode="server"
                    rowCount={auditData?.total || 0}
                    getRowId={(row) => row.id}
                    disableRowSelectionOnClick
                  />
                </React.Suspense>
              </Paper>
            </Grid>
          </Grid>
        )}

        {activeTab === 2 && logWindowKnown && <ErrorMonitoringDashboard logs={observedLogs} showDemo={showDemoMonitors} />}
        {activeTab === 3 && <AdvancedServerTelemetry />}
        {activeTab === 4 && <ServerHealthPanel />}
        {activeTab === 5 && <DatabaseMonitoringPanel />}
      </Box>
    </LocalizationProvider>
  );
};

export default Monitoring;
