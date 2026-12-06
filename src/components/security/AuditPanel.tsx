import React, { useState } from 'react';
import {
  Box,
  Typography,
  Card,
  CardContent,
  Grid,
  TextField,
  MenuItem,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  Chip,
  IconButton,
  Tooltip,
  Paper,
  Divider,
} from '@mui/material';
import {
  GetApp as ExportIcon,
  Refresh as RefreshIcon,
  Shield as ShieldIcon,
  FilterList as FilterIcon,
  Clear as ClearIcon,
} from '@mui/icons-material';
import { useQuery } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import { apiService } from '../../services/api';
import type { AuditLogEntry } from '../../types/api';

const EVENT_TYPES = [
  { value: 'all', label: 'Tous les événements' },
  { value: 'ban', label: 'Ban (Bannissement)' },
  { value: 'unban', label: 'Unban (Amnistie)' },
  { value: 'mute', label: 'Mute (Sourdine)' },
  { value: 'unmute', label: 'Unmute' },
  { value: 'kick', label: 'Kick (Expulsion)' },
  { value: 'delete', label: 'Suppression' },
  { value: 'freeze_inventory', label: 'Gel Inventaire' },
  { value: 'send_message', label: 'Message Administratif' },
  { value: 'login', label: 'Connexion Admin' },
  { value: 'gdpr_request', label: 'Demande RGPD' },
];

const AuditPanel: React.FC = () => {
  const { enqueueSnackbar } = useSnackbar();
  
  // Filters state
  const [filterAction, setFilterAction] = useState('all');
  const [searchTargetId, setSearchTargetId] = useState('');
  const [searchActorId, setSearchActorId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  
  // Pagination state
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  // TanStack Query
  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['audit-logs-panel', filterAction, searchTargetId, searchActorId, startDate, endDate, page, rowsPerPage],
    queryFn: async () => {
      const result = await apiService.getAuditLogs({
        event_type: filterAction === 'all' ? undefined : filterAction,
        userId: searchActorId || undefined,
        limit: rowsPerPage,
        offset: page * rowsPerPage,
        startDate: startDate ? new Date(startDate).toISOString() : undefined,
        endDate: endDate ? new Date(endDate).toISOString() : undefined,
      });
      
      // Filter by targetId on client-side if specified (backend handles core pagination/events)
      let logs = result.logs || [];
      if (searchTargetId) {
        logs = logs.filter(
          log => log.resource_id?.toString() === searchTargetId.trim()
        );
      }
      
      return {
        logs,
        total: result.total || 0
      };
    },
    refetchInterval: 15000,
  });

  const auditLogs = data?.logs || [];
  const totalLogs = data?.total || 0;

  const handleResetFilters = () => {
    setFilterAction('all');
    setSearchTargetId('');
    setSearchActorId('');
    setStartDate('');
    setEndDate('');
    setPage(0);
    enqueueSnackbar('Filtres réinitialisés', { variant: 'info' });
  };

  const handleExportCSV = () => {
    if (!auditLogs.length) {
      enqueueSnackbar('Aucune donnée à exporter', { variant: 'warning' });
      return;
    }

    const headers = ['ID', 'Horodatage', 'Action / Événement', 'Acteur Admin', 'Type Cible', 'ID Cible', 'Détails', 'IP Address', 'User Agent'];
    const csvRows = auditLogs.map(log => [
      log.id,
      new Date(log.timestamp).toLocaleString(),
      log.event_type,
      log.user_id,
      log.resource_type || '',
      log.resource_id || '',
      `"${(log.description || '').replace(/"/g, '""')}"`,
      log.ip_address || '',
      `"${(log.user_agent || '').replace(/"/g, '""')}"`
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...csvRows.map(e => e.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `audit_logs_odycer_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    enqueueSnackbar('Export CSV des logs réussi !', { variant: 'success' });
  };

  const getEventBadgeColor = (action: string) => {
    switch (action.toLowerCase()) {
      case 'ban':
      case 'delete':
        return 'error';
      case 'mute':
      case 'kick':
      case 'freeze_inventory':
        return 'warning';
      case 'unban':
      case 'unmute':
        return 'success';
      case 'send_message':
      case 'login':
        return 'info';
      default:
        return 'default';
    }
  };

  return (
    <Box sx={{ p: 3 }} className="page-transition">
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Box>
          <Typography variant="h4" fontWeight="700" className="gradient-text">
            Logs d'Audit de Sécurité
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Traçabilité réglementaire complète de toutes les actions d'administration et de modération.
          </Typography>
        </Box>
        <Box display="flex" gap={1.5}>
          <Tooltip title="Rafraîchir les logs">
            <IconButton 
              onClick={() => { refetch(); enqueueSnackbar('Logs actualisés', { variant: 'success' }); }}
              disabled={isLoading || isFetching}
              sx={{ border: '1px solid rgba(255,255,255,0.12)' }}
            >
              <RefreshIcon className={isFetching ? 'spin' : ''} />
            </IconButton>
          </Tooltip>
          <Button
            variant="outlined"
            startIcon={<ExportIcon />}
            onClick={handleExportCSV}
            disabled={isLoading || auditLogs.length === 0}
            sx={{ borderColor: 'rgba(255,255,255,0.12)', color: 'text.primary' }}
          >
            Exporter CSV
          </Button>
        </Box>
      </Box>

      {/* Filters Card */}
      <Card className="premium-card" sx={{ mb: 4 }}>
        <CardContent>
          <Box display="flex" alignItems="center" mb={2.5} gap={1}>
            <FilterIcon sx={{ fontSize: 20, color: 'primary.main' }} />
            <Typography variant="h6" fontWeight="600">
              Filtres de recherche
            </Typography>
          </Box>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <TextField
                select
                fullWidth
                label="Action / Événement"
                value={filterAction}
                onChange={(e) => { setFilterAction(e.target.value); setPage(0); }}
                size="small"
              >
                {EVENT_TYPES.map((option) => (
                  <MenuItem key={option.value} value={option.value}>
                    {option.label}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>
            
            <Grid size={{ xs: 12, sm: 6, md: 2.5 }}>
              <TextField
                fullWidth
                label="ID Cible (Joueur...)"
                placeholder="Ex: 42"
                value={searchTargetId}
                onChange={(e) => { setSearchTargetId(e.target.value); setPage(0); }}
                size="small"
                InputProps={{
                  endAdornment: searchTargetId && (
                    <IconButton size="small" onClick={() => setSearchTargetId('')}>
                      <ClearIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                  )
                }}
              />
            </Grid>

            <Grid size={{ xs: 12, sm: 6, md: 2.5 }}>
              <TextField
                fullWidth
                label="ID Acteur Admin"
                placeholder="Ex: admin_1"
                value={searchActorId}
                onChange={(e) => { setSearchActorId(e.target.value); setPage(0); }}
                size="small"
                InputProps={{
                  endAdornment: searchActorId && (
                    <IconButton size="small" onClick={() => setSearchActorId('')}>
                      <ClearIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                  )
                }}
              />
            </Grid>

            <Grid size={{ xs: 12, sm: 6, md: 2 }}>
              <TextField
                fullWidth
                label="Date Début"
                type="date"
                value={startDate}
                onChange={(e) => { setStartDate(e.target.value); setPage(0); }}
                size="small"
                InputLabelProps={{ shrink: true }}
              />
            </Grid>

            <Grid size={{ xs: 12, sm: 6, md: 2 }}>
              <TextField
                fullWidth
                label="Date Fin"
                type="date"
                value={endDate}
                onChange={(e) => { setEndDate(e.target.value); setPage(0); }}
                size="small"
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
          </Grid>
          
          <Box display="flex" justifyContent="flex-end" mt={2}>
            <Button
              size="small"
              color="inherit"
              startIcon={<ClearIcon />}
              onClick={handleResetFilters}
              sx={{ opacity: 0.7 }}
            >
              Réinitialiser
            </Button>
          </Box>
        </CardContent>
      </Card>

      {/* Main Table */}
      <Card className="premium-card">
        <TableContainer component={Paper} sx={{ background: 'transparent', boxShadow: 'none' }}>
          <Table sx={{ minWidth: 650 }}>
            <TableHead sx={{ background: 'rgba(255, 255, 255, 0.02)' }}>
              <TableRow>
                <TableCell width={80} sx={{ fontWeight: 'bold' }}>ID</TableCell>
                <TableCell width={160} sx={{ fontWeight: 'bold' }}>Horodatage</TableCell>
                <TableCell width={160} sx={{ fontWeight: 'bold' }}>Événement</TableCell>
                <TableCell width={120} sx={{ fontWeight: 'bold' }}>Acteur</TableCell>
                <TableCell width={160} sx={{ fontWeight: 'bold' }}>Cible</TableCell>
                <TableCell sx={{ fontWeight: 'bold' }}>Description</TableCell>
                <TableCell width={140} sx={{ fontWeight: 'bold' }}>IP Address</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {auditLogs.map((log: AuditLogEntry) => (
                <TableRow key={log.id} hover sx={{ '&:last-child cell': { border: 0 } }}>
                  <TableCell sx={{ color: 'text.secondary' }}>#{log.id}</TableCell>
                  <TableCell>
                    <Typography variant="body2" sx={{ opacity: 0.9 }}>
                      {new Date(log.timestamp).toLocaleDateString()}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={log.event_type.toUpperCase()}
                      size="small"
                      color={getEventBadgeColor(log.event_type)}
                      variant="filled"
                      sx={{ fontWeight: 'bold', fontSize: '0.65rem', borderRadius: '4px' }}
                    />
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={log.user_id}
                      size="small"
                      variant="outlined"
                      sx={{ fontSize: '0.7rem' }}
                    />
                  </TableCell>
                  <TableCell>
                    {log.resource_type ? (
                      <Box>
                        <Typography variant="body2" sx={{ fontSize: '0.8rem', fontWeight: 500 }}>
                          {log.resource_type.toUpperCase()}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          ID: {log.resource_id}
                        </Typography>
                      </Box>
                    ) : (
                      <Typography variant="body2" color="text.secondary">—</Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    <Tooltip title={log.user_agent || ''} arrow>
                      <Typography variant="body2" sx={{ maxWidth: '400px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {log.description}
                      </Typography>
                    </Tooltip>
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" sx={{ fontFamily: 'monospace', fontSize: '0.8rem' }}>
                      {log.ip_address || '127.0.0.1'}
                    </Typography>
                  </TableCell>
                </TableRow>
              ))}

              {auditLogs.length === 0 && !isLoading && (
                <TableRow>
                  <TableCell colSpan={7} align="center" sx={{ py: 6 }}>
                    <ShieldIcon sx={{ fontSize: 40, color: 'text.secondary', opacity: 0.3, mb: 1 }} />
                    <Typography variant="h6" color="text.secondary" fontWeight="500">
                      Aucun log d'audit trouvé
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                      Essayez de réinitialiser vos filtres ou de modifier votre plage de recherche.
                    </Typography>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <Divider sx={{ opacity: 0.08 }} />
        <TablePagination
          component="div"
          count={totalLogs}
          page={page}
          onPageChange={(_, newPage) => setPage(newPage)}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={(e) => { setRowsPerPage(parseInt(e.target.value, 10)); setPage(0); }}
          rowsPerPageOptions={[5, 10, 25, 50]}
          labelRowsPerPage="Lignes par page:"
          labelDisplayedRows={({ from, to, count }) => `${from}-${to} sur ${count}`}
        />
      </Card>
    </Box>
  );
};

export default AuditPanel;
