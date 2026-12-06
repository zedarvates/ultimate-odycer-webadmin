import React from 'react';
import {
  Box,
  Paper,
  Typography,
  Chip,
  Alert,
  CircularProgress,
  Grid,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
} from '@mui/material';
import { useQuery } from '@tanstack/react-query';

import { apiService } from '../../services/api';
import type { DatabaseMonitoring } from '../../types/api';

const Metric: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <Box>
    <Typography variant="caption" color="text.secondary">
      {label}
    </Typography>
    <Typography variant="body1">{value}</Typography>
  </Box>
);

const fmtMs = (v: number | null | undefined): string =>
  v === null || v === undefined ? '—' : `${v.toFixed(2)} ms`;

const DatabaseMonitoringPanel: React.FC = () => {
  const { data, isLoading, error, refetch, isFetching } = useQuery<DatabaseMonitoring>({
    queryKey: ['monitoring-database'],
    queryFn: () => apiService.getDatabaseMonitoring(),
    refetchInterval: 15000,
  });

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Paper sx={{ p: 2, display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
        {isLoading ? (
          <CircularProgress size={24} />
        ) : (
          <Chip
            label={data?.status === 'available' ? 'DISPONIBLE' : 'INDISPONIBLE'}
            color={data?.status === 'available' ? 'success' : 'error'}
            variant="filled"
          />
        )}
        <Typography variant="body2" color="text.secondary" sx={{ flexGrow: 1 }}>
          {data
            ? `Sonde ${data.source} — requête SELECT 1 en ${fmtMs(data.average_query_time_ms)} — ${data.total_players ?? '—'} joueurs`
            : error
              ? 'Serveur injoignable'
              : '…'}
        </Typography>
        <Chip
          label={isFetching ? 'Actualisation…' : 'Rafraîchir'}
          onClick={() => refetch()}
          variant="outlined"
          size="small"
        />
      </Paper>

      {error && (
        <Alert severity="error">
          Impossible de récupérer /monitoring/database : {error instanceof Error ? error.message : String(error)}
        </Alert>
      )}

      {data && (
        <>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, md: 6 }}>
              <Paper sx={{ p: 2 }}>
                <Typography variant="h6" gutterBottom>
                  Pool PostgreSQL
                </Typography>
                <Grid container spacing={2}>
                  <Grid size={{ xs: 6, sm: 4 }}>
                    <Metric label="Total" value={data.pool.total} />
                  </Grid>
                  <Grid size={{ xs: 6, sm: 4 }}>
                    <Metric label="Disponibles" value={data.pool.available} />
                  </Grid>
                  <Grid size={{ xs: 6, sm: 4 }}>
                    <Metric label="En cours d'usage" value={data.pool.in_use} />
                  </Grid>
                  <Grid size={{ xs: 6, sm: 4 }}>
                    <Metric label="Ouvertures en cours" value={data.pool.opening} />
                  </Grid>
                  <Grid size={{ xs: 6, sm: 4 }}>
                    <Metric label="Min / Max" value={`${data.pool.min} / ${data.pool.max}`} />
                  </Grid>
                  <Grid size={{ xs: 6, sm: 4 }}>
                    <Metric label="Hits / Miss" value={`${data.pool.hits} / ${data.pool.misses}`} />
                  </Grid>
                </Grid>
              </Paper>
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <Paper sx={{ p: 2 }}>
                <Typography variant="h6" gutterBottom>
                  Statistiques
                </Typography>
                <Grid container spacing={2}>
                  <Grid size={{ xs: 6, sm: 4 }}>
                    <Metric label="Requêtes totales" value={data.stats.total_queries} />
                  </Grid>
                  <Grid size={{ xs: 6, sm: 4 }}>
                    <Metric label="Cache hits / miss" value={`${data.stats.cache_hits} / ${data.stats.cache_misses}`} />
                  </Grid>
                  <Grid size={{ xs: 6, sm: 4 }}>
                    <Metric label="Temps moy. requête" value={fmtMs(data.stats.avg_query_time_ms)} />
                  </Grid>
                  <Grid size={{ xs: 6, sm: 4 }}>
                    <Metric label="Transactions démarrées" value={data.stats.transactions_started} />
                  </Grid>
                  <Grid size={{ xs: 6, sm: 4 }}>
                    <Metric label="Commitées" value={data.stats.transactions_committed} />
                  </Grid>
                  <Grid size={{ xs: 6, sm: 4 }}>
                    <Metric label="Annulées" value={data.stats.transactions_rolled_back} />
                  </Grid>
                </Grid>
              </Paper>
            </Grid>
          </Grid>

          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom>
              Locks actifs (pg_locks)
            </Typography>
            <Typography variant="body1">{data.active_locks ?? '—'}</Typography>
          </Paper>

          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom>
              Requêtes bloquées &gt; 2 s (pg_stat_activity)
            </Typography>
            {!data.blocked_queries || data.blocked_queries.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                Aucune requête bloquée.
              </Typography>
            ) : (
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>PID</TableCell>
                    <TableCell>Utilisateur</TableCell>
                    <TableCell>État</TableCell>
                    <TableCell>Durée</TableCell>
                    <TableCell>Requête</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.blocked_queries.map((b, i) => (
                    <TableRow key={`${b.pid}-${i}`}>
                      <TableCell>{b.pid}</TableCell>
                      <TableCell>{b.usename}</TableCell>
                      <TableCell>{b.state}</TableCell>
                      <TableCell>{fmtMs(b.duration_ms)}</TableCell>
                      <TableCell sx={{ maxWidth: 480, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {b.query}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Paper>

          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom>
              Slow queries (pg_stat_statements, top 10 par temps moyen)
            </Typography>
            {!data.slow_queries || data.slow_queries.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                {data.slow_queries === null
                  ? "pg_stat_statements non disponible (extension non installée ou repli SQLite)."
                  : 'Aucune slow query enregistrée.'}
              </Typography>
            ) : (
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Appels</TableCell>
                    <TableCell>Total</TableCell>
                    <TableCell>Moyenne</TableCell>
                    <TableCell>Requête</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.slow_queries.map((s, i) => (
                    <TableRow key={i}>
                      <TableCell>{s.calls}</TableCell>
                      <TableCell>{fmtMs(s.total_exec_time_ms)}</TableCell>
                      <TableCell>{fmtMs(s.mean_exec_time_ms)}</TableCell>
                      <TableCell sx={{ maxWidth: 480, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {s.query}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Paper>
        </>
      )}
    </Box>
  );
};

export default DatabaseMonitoringPanel;
