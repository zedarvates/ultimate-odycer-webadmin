import React from 'react';
import {
  Box,
  Paper,
  Typography,
  Chip,
  Alert,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  CircularProgress,
  Divider,
  Grid,
} from '@mui/material';
import {
  CheckCircle as CheckCircleIcon,
  Warning as WarningIcon,
  Error as ErrorIcon,
  Refresh as RefreshIcon,
} from '@mui/icons-material';
import { useQuery } from '@tanstack/react-query';

import { apiService } from '../../services/api';
import type { HealthCheck, HealthCheckEntry, HealthAlert } from '../../types/api';

type Status = 'healthy' | 'degraded' | 'unhealthy';

const statusColor: Record<Status, 'success' | 'warning' | 'error'> = {
  healthy: 'success',
  degraded: 'warning',
  unhealthy: 'error',
};

const statusIcon = (status: Status) => {
  switch (status) {
    case 'healthy':
      return <CheckCircleIcon color="success" />;
    case 'degraded':
      return <WarningIcon color="warning" />;
    case 'unhealthy':
      return <ErrorIcon color="error" />;
  }
};

const formatTimestamp = (ts: string | number | undefined): string => {
  if (ts === undefined) return '—';
  const date = typeof ts === 'number' ? new Date(ts) : new Date(ts);
  return Number.isNaN(date.getTime()) ? String(ts) : date.toLocaleString();
};

const Metric: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <Box>
    <Typography variant="caption" color="text.secondary">
      {label}
    </Typography>
    <Typography variant="body1">{value}</Typography>
  </Box>
);

const ServerHealthPanel: React.FC = () => {
  const { data: health, isLoading, error, refetch, isFetching } = useQuery<HealthCheck>({
    queryKey: ['server-health'],
    queryFn: () => apiService.getHealth(),
    refetchInterval: 15000,
  });

  const status: Status = health?.status ?? 'unhealthy';
  const checks: HealthCheckEntry[] = health?.checks ?? [];
  const alerts: HealthAlert[] = health?.alerts ?? [];

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Paper sx={{ p: 2, display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
        {isLoading ? (
          <CircularProgress size={24} />
        ) : (
          <Chip
            icon={statusIcon(status)}
            label={status.toUpperCase()}
            color={statusColor[status]}
            variant="filled"
          />
        )}
        <Typography variant="body2" color="text.secondary" sx={{ flexGrow: 1 }}>
          {health?.message ?? (error ? 'Serveur injoignable' : '…')}
          {health && (
            <>
              {' — '}
              {formatTimestamp(health.timestamp)}
            </>
          )}
        </Typography>
        <Chip
          icon={<RefreshIcon />}
          label={isFetching ? 'Actualisation…' : 'Rafraîchir'}
          onClick={() => refetch()}
          variant="outlined"
          size="small"
        />
      </Paper>

      {error && (
        <Alert severity="error">
          Impossible de récupérer /health : {error instanceof Error ? error.message : String(error)}
        </Alert>
      )}

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 6 }}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom>
              Checks par catégorie ({checks.length})
            </Typography>
            {checks.length === 0 && !isLoading && (
              <Typography variant="body2" color="text.secondary">
                Aucun check reçu du serveur.
              </Typography>
            )}
            <List dense>
              {checks.map((check) => (
                <ListItem key={check.category} disableGutters>
                  <ListItemIcon sx={{ minWidth: 36 }}>{statusIcon(check.status)}</ListItemIcon>
                  <ListItemText
                    primary={
                      <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                        <Typography variant="body2" component="span" fontWeight={600}>
                          {check.category}
                        </Typography>
                        <Chip label={check.status} color={statusColor[check.status]} size="small" variant="outlined" />
                      </Box>
                    }
                    secondary={`${check.message} — ${formatTimestamp(check.timestamp)}`}
                  />
                </ListItem>
              ))}
            </List>
          </Paper>
        </Grid>

        <Grid size={{ xs: 12, md: 6 }}>
          <Paper sx={{ p: 2, mb: 2 }}>
            <Typography variant="h6" gutterBottom>
              Alertes ({alerts.length})
            </Typography>
            {alerts.length === 0 && !isLoading && (
              <Typography variant="body2" color="text.secondary">
                Aucune alerte.
              </Typography>
            )}
            <List dense>
              {alerts.map((alert, index) => (
                <ListItem key={`${alert.message}-${index}`} disableGutters>
                  <ListItemIcon sx={{ minWidth: 36 }}>
                    {alert.severity === 'critical' || alert.severity === 'high' || alert.level === 'error' ? (
                      <ErrorIcon color="error" />
                    ) : (
                      <WarningIcon color="warning" />
                    )}
                  </ListItemIcon>
                  <ListItemText
                    primary={alert.message}
                    secondary={`${alert.alert_type ?? alert.level ?? 'info'} — ${formatTimestamp(alert.timestamp)}`}
                  />
                </ListItem>
              ))}
            </List>
          </Paper>

          {health?.server_metrics && (
            <Paper sx={{ p: 2 }}>
              <Typography variant="h6" gutterBottom>
                Métriques serveur
              </Typography>
              <Grid container spacing={2}>
                <Grid size={{ xs: 6, sm: 4 }}>
                  <Metric label="Connexions actives" value={health.server_metrics.active_connections} />
                </Grid>
                <Grid size={{ xs: 6, sm: 4 }}>
                  <Metric label="Joueurs" value={health.server_metrics.player_count} />
                </Grid>
                <Grid size={{ xs: 6, sm: 4 }}>
                  <Metric label="Requêtes" value={health.server_metrics.request_count} />
                </Grid>
                <Grid size={{ xs: 6, sm: 4 }}>
                  <Metric
                    label="Taux d'erreur"
                    value={`${(health.server_metrics.error_rate * 100).toFixed(2)} %`}
                  />
                </Grid>
                <Grid size={{ xs: 6, sm: 4 }}>
                  <Metric label="Réponse moy." value={`${health.server_metrics.avg_response_time_ms.toFixed(1)} ms`} />
                </Grid>
                {health.server_metrics.tps !== undefined && (
                  <Grid size={{ xs: 6, sm: 4 }}>
                    <Metric label="TPS" value={health.server_metrics.tps} />
                  </Grid>
                )}
              </Grid>
            </Paper>
          )}
        </Grid>
      </Grid>

      <Divider />
    </Box>
  );
};

export default ServerHealthPanel;
