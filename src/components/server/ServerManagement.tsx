import React, { useState } from 'react'
import {
  Box,
  Typography,
  Grid,
  Card,
  CardContent,
  Button,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Tabs,
  Tab,
  Switch,
  FormControlLabel,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
  Paper,
  TextField,
  Autocomplete,
  Alert
} from '@mui/material'
import {
  Stop as StopIcon,
  Refresh as RefreshIcon,
  Public as GeoIcon,
  ToggleOn as FeatureIcon,
  Language as LanguageIcon,
  Security as LockIcon,
  Settings as SettingsIcon,
  Public as WorldIcon
} from '@mui/icons-material'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { apiService } from '../../services/api'
import { useWebSocket } from '../../hooks/useWebSocket'
import { useSnackbar } from 'notistack'
import {
  Psychology as AIIcon,
  Layers as LayersIcon,
} from '@mui/icons-material'
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { format } from 'date-fns'
import { getErrorMessage } from '../../utils/errors'
import { useAuth } from '../../contexts/AuthContext'
import { USER_ROLES } from '../../types/api'
import {
  BACKEND_CONTRACT_MISSING_MESSAGE,
  getServerControlAccess,
  validateMaintenanceActionResponse,
  validateServerActionResponse,
} from './serverControlPolicy'

interface ResourceMetric {
  time: string;
  cpu: number;
  memory: number;
}

interface HardwareMetrics {
  cpu_usage_percent: number;
  memory_used_mb: number;
}

const isHardwareMetrics = (value: unknown): value is HardwareMetrics => {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.cpu_usage_percent === 'number' &&
    typeof candidate.memory_used_mb === 'number'
  );
};

const ServerManagement: React.FC = () => {
  const queryClient = useQueryClient()
  const { hasPermission } = useAuth()
  const canManageServer = hasPermission(USER_ROLES.ADMIN)
  const [tabValue, setTabValue] = useState(0)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [actionType, setActionType] = useState<'restart' | 'shutdown' | null>(null)
  const [maintenanceConfirmation, setMaintenanceConfirmation] = useState<boolean | null>(null)
  const [resourceHistory, setResourceHistory] = useState<ResourceMetric[]>([])

  // Graceful Restart States
  const [gracefulDelay, setGracefulDelay] = useState(5); // in minutes
  const [gracefulMessage, setGracefulMessage] = useState('Le serveur va redémarrer pour maintenance dans 5 minutes. Veuillez vous déconnecter.');
  const [enableDrain, setEnableDrain] = useState(true);

  // Local states for Zig features
  const [zigFeatures, setZigFeatures] = useState({
    aetherBridge: true,
    physicsEngine: true,
    npcAi: true,
    dynamicPhasing: false
  })

  const [allowedCountries, setAllowedCountries] = useState(['France', 'Belgique', 'Suisse', 'Canada'])

  // Fetch status
  const { data: status } = useQuery({
    queryKey: ['server-status'],
    queryFn: () => apiService.getServerStatus(),
    refetchInterval: (query) => {
      if (query.state.status === 'error') {
        const failureCount = query.state.errorUpdateCount;
        // Progressive delay: 5s, 10s, 20s, up to 60s max
        return Math.min(5000 * Math.pow(2, failureCount), 60000);
      }
      return 5000;
    },
  })

  const { enqueueSnackbar } = useSnackbar();

  const restartAccess = getServerControlAccess('restart', canManageServer)
  const shutdownAccess = getServerControlAccess('shutdown', canManageServer)
  const maintenanceAccess = getServerControlAccess('maintenance', canManageServer)
  const currentMaintenanceMode =
    status?.maintenance_scope === 'cluster' && typeof status.maintenance_mode === 'boolean'
      ? status.maintenance_mode
      : null
  const reloadAccess = getServerControlAccess('reload_config', canManageServer)
  const saveStateAccess = getServerControlAccess('save_state', canManageServer)
  const gracefulRestartAccess = getServerControlAccess('graceful_restart', canManageServer)
  const regionalControlsAccess = getServerControlAccess('regional_controls', canManageServer)
  const engineModulesAccess = getServerControlAccess('engine_modules', canManageServer)

  // Mutations for actions
  const restartMutation = useMutation({
    mutationFn: () => apiService.restartServer(),
    onSuccess: (data) => {
      const validation = validateServerActionResponse(data)
      if (!validation.valid) {
        enqueueSnackbar(validation.message, { variant: 'error' })
        return
      }
      if (!validation.response.success) {
        enqueueSnackbar(validation.response.message, { variant: 'error' })
        return
      }
      enqueueSnackbar(validation.response.message, { variant: 'success' })
      queryClient.invalidateQueries({ queryKey: ['server-status'] })
    },
    onError: (error: unknown) => {
      enqueueSnackbar(getErrorMessage(error, 'Échec du redémarrage serveur'), { variant: 'error' })
    },
  })
  const restartServer = restartMutation.mutate

  const shutdownMutation = useMutation({
    mutationFn: () => apiService.shutdownServer(),
    onSuccess: (data) => {
      const validation = validateServerActionResponse(data)
      if (!validation.valid) {
        enqueueSnackbar(validation.message, { variant: 'error' })
        return
      }
      if (!validation.response.success) {
        enqueueSnackbar(validation.response.message, { variant: 'error' })
        return
      }
      enqueueSnackbar(validation.response.message, { variant: 'warning' })
      queryClient.invalidateQueries({ queryKey: ['server-status'] })
    },
    onError: (error: unknown) => {
      enqueueSnackbar(getErrorMessage(error, "Échec de l'arrêt serveur"), { variant: 'error' })
    },
  })

  const maintenanceMutation = useMutation({
    mutationFn: (enabled: boolean) => apiService.setServerMaintenanceMode(enabled),
    onSuccess: (data) => {
      const validation = validateMaintenanceActionResponse(data)
      if (!validation.valid) {
        enqueueSnackbar(validation.message, { variant: 'error' })
        return
      }
      if (!validation.response.success) {
        enqueueSnackbar(validation.response.message, { variant: 'error' })
        return
      }
      enqueueSnackbar(validation.response.message, { variant: 'success' })
      queryClient.invalidateQueries({ queryKey: ['server-status'] })
    },
    onError: (error: unknown) => {
      enqueueSnackbar(getErrorMessage(error, 'Échec de la mise à jour du mode maintenance'), { variant: 'error' })
    },
  })

  // WebSocket for real-time hardware data
  useWebSocket({
    onMessage: (message) => {
      const metrics = message.data;
      if (message.type === 'metrics' && isHardwareMetrics(metrics)) {
        setResourceHistory(prev => [
          ...prev.slice(-29),
          {
            time: format(new Date(), 'HH:mm:ss'),
            cpu: metrics.cpu_usage_percent,
            memory: metrics.memory_used_mb
          }
        ])
      }
    }
  })

  const handleAction = (type: 'restart' | 'shutdown') => {
    const access = type === 'restart' ? restartAccess : shutdownAccess
    if (!access.available) {
      enqueueSnackbar(access.message || 'Action serveur indisponible.', { variant: 'warning' })
      return
    }
    setActionType(type)
    setConfirmOpen(true)
  }

  const executeAction = () => {
    if (!actionType) return

    const access = actionType === 'restart' ? restartAccess : shutdownAccess
    if (!access.available) {
      enqueueSnackbar(access.message || 'Action serveur indisponible.', { variant: 'warning' })
      setConfirmOpen(false)
      return
    }

    if (actionType === 'restart') restartServer()
    if (actionType === 'shutdown') shutdownMutation.mutate()
    setConfirmOpen(false)
  }

  const requestMaintenanceChange = (enabled: boolean) => {
    if (!maintenanceAccess.available) {
      enqueueSnackbar(maintenanceAccess.message || 'Action serveur indisponible.', { variant: 'warning' })
      return
    }
    if (typeof currentMaintenanceMode !== 'boolean') {
      enqueueSnackbar('État de maintenance partagé indisponible : aucune modification envoyée.', { variant: 'warning' })
      return
    }
    if (enabled === currentMaintenanceMode) return
    setMaintenanceConfirmation(enabled)
  }

  const confirmMaintenanceChange = () => {
    if (maintenanceConfirmation === null) return
    if (!maintenanceAccess.available || typeof currentMaintenanceMode !== 'boolean') {
      enqueueSnackbar('État ou permission de maintenance invalide : aucune modification envoyée.', { variant: 'warning' })
      setMaintenanceConfirmation(null)
      return
    }
    maintenanceMutation.mutate(maintenanceConfirmation)
    setMaintenanceConfirmation(null)
  }

  const getStatusColor = (s: string) => {
    if (s === 'online' || s === 'running') return 'success'
    if (s === 'offline' || s === 'stopped') return 'error'
    return 'warning'
  }

  return (
    <Box sx={{ p: 3 }} className="page-transition">
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={4}>
        <Box>
          <Typography variant="h4" component="h1" className="gradient-text">
            Gestion du Serveur Zig
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Contrôle opérationnel et télémétrie temps réel de l'instance Ultimate Odycer.
          </Typography>
        </Box>
        <Box display="flex" alignItems="center" gap={2}>
            <Chip
                label={status?.tps != null ? `Cadence observée: ${status.tps.toFixed(1)} Hz` : 'Cadence observée: Indisponible'}
                color={status?.tps != null && status.tps > 18 ? 'success' : 'default'}
                sx={{ fontWeight: 'bold' }}
            />
            <Chip
                label={status?.status?.toUpperCase() || 'OFFLINE'}
                color={getStatusColor(status?.status || '')}
                variant="outlined"
                sx={{ fontWeight: 'bold' }}
            />
        </Box>
      </Box>

      <Paper className="premium-card" sx={{ mb: 4 }}>
        <Tabs
            value={tabValue}
            onChange={(_, v) => setTabValue(v)}
            sx={{ borderBottom: 1, borderColor: 'rgba(255,255,255,0.05)' }}
            variant="fullWidth"
        >
            <Tab label="Opérations & Métriques" icon={<SettingsIcon fontSize="small" />} iconPosition="start" />
            <Tab label="Localité & Restrictions" icon={<GeoIcon fontSize="small" />} iconPosition="start" />
            <Tab label="Moteur Zig (Modules)" icon={<FeatureIcon fontSize="small" />} iconPosition="start" />
        </Tabs>

        <Box sx={{ p: 3 }}>
            {tabValue === 0 && (
              <>
                {!canManageServer && (
                  <Alert severity="warning" sx={{ mb: 3 }}>
                    Mode lecture seule : les télémétries restent visibles, mais le rôle administrateur est requis pour redémarrer ou arrêter le serveur.
                  </Alert>
                )}
                <Alert severity="info" sx={{ mb: 3 }}>
                  {BACKEND_CONTRACT_MISSING_MESSAGE} Hot reload, sauvegarde manuelle et redémarrage planifié restent des surfaces non exécutables.
                </Alert>
                <Grid container spacing={3}>
                    <Grid size={{ xs: 12, md: 8 }}>
                        <Card sx={{ bgcolor: 'rgba(255,255,255,0.02)', height: '100%' }}>
                            <CardContent>
                                <Typography variant="h6" gutterBottom>Utilisation des Ressources</Typography>
                                <Box sx={{ height: 300, mt: 2 }}>
                                    <ResponsiveContainer width="100%" height="100%">
                                        <LineChart data={resourceHistory}>
                                            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                                            <XAxis dataKey="time" stroke="rgba(255,255,255,0.5)" />
                                            <YAxis stroke="rgba(255,255,255,0.5)" />
                                            <Tooltip contentStyle={{ backgroundColor: '#131313', border: '1px solid #333' }} />
                                            <Line type="monotone" dataKey="cpu" stroke="#6a00ff" strokeWidth={2} dot={false} name="CPU %" />
                                            <Line type="monotone" dataKey="memory" stroke="#00d2ff" strokeWidth={2} dot={false} name="RAM (MB)" />
                                        </LineChart>
                                    </ResponsiveContainer>
                                </Box>
                            </CardContent>
                        </Card>
                    </Grid>

                    <Grid size={{ xs: 12, md: 4 }}>
                        <Card sx={{ bgcolor: 'rgba(255,255,255,0.02)', mb: 3 }}>
                            <CardContent>
                                <Typography variant="h6" gutterBottom>Actions Système & Config</Typography>
                                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 2 }}>
                                    <Button
                                        variant="contained"
                                        color="warning"
                                        startIcon={<RefreshIcon />}
                                        disabled={!reloadAccess.available}
                                        title={reloadAccess.message}
                                        fullWidth
                                    >
                                        Recharger Config (Indisponible)
                                    </Button>
                                    <Button
                                        variant="contained"
                                        color="success"
                                        startIcon={<RefreshIcon />}
                                        disabled={!saveStateAccess.available}
                                        title={saveStateAccess.message}
                                        fullWidth
                                    >
                                        Sauvegarde Manuelle (Indisponible)
                                    </Button>
                                </Box>
                            </CardContent>
                        </Card>

                        <Card sx={{ bgcolor: 'rgba(255,255,255,0.02)', mb: 3 }}>
                            <CardContent>
                                <Typography variant="h6" gutterBottom>Maintenance & Reboot</Typography>
                                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, mt: 2 }}>
                                    <Button
                                        variant="contained"
                                        color="warning"
                                        startIcon={<RefreshIcon />}
                                        onClick={() => handleAction('restart')}
                                        disabled={!restartAccess.available || restartMutation.isPending || shutdownMutation.isPending}
                                        title={restartAccess.message}
                                        fullWidth
                                    >
                                        Redémarrer immédiatement
                                    </Button>
                                    <TextField
                                        label="Délai d'avertissement (minutes)"
                                        type="number"
                                        size="small"
                                        value={gracefulDelay}
                                        onChange={(e) => setGracefulDelay(Math.max(1, Number(e.target.value)))}
                                        disabled={!gracefulRestartAccess.available}
                                        fullWidth
                                    />
                                    <TextField
                                        label="Message in-game de maintenance"
                                        type="text"
                                        size="small"
                                        multiline
                                        rows={2}
                                        value={gracefulMessage}
                                        onChange={(e) => setGracefulMessage(e.target.value)}
                                        disabled={!gracefulRestartAccess.available}
                                        fullWidth
                                    />
                                    <FormControlLabel
                                        control={
                                            <Switch
                                                checked={enableDrain}
                                                onChange={(e) => setEnableDrain(e.target.checked)}
                                                disabled={!gracefulRestartAccess.available}
                                            />
                                        }
                                        label="Drain de joueurs (Bloquer connexions)"
                                    />
                                    <Button
                                        variant="contained"
                                        color="error"
                                        disabled={!gracefulRestartAccess.available}
                                        title={gracefulRestartAccess.message}
                                        fullWidth
                                    >
                                        Redémarrage planifié (Indisponible)
                                    </Button>
                                    <Button
                                        variant="outlined"
                                        color="error"
                                        startIcon={<StopIcon />}
                                        onClick={() => handleAction('shutdown')}
                                        disabled={!shutdownAccess.available || restartMutation.isPending || shutdownMutation.isPending}
                                        title={shutdownAccess.message}
                                        fullWidth
                                    >
                                        Arrêt Immédiat (Urgence)
                                    </Button>
                                </Box>
                            </CardContent>
                        </Card>

                        <Card sx={{ bgcolor: 'rgba(255,255,255,0.02)' }}>
                            <CardContent>
                                <Typography variant="h6" gutterBottom>Infos Système</Typography>
                                <Box sx={{ mt: 2, display: 'flex', flexDirection: 'column', gap: 1 }}>
                                    <Typography variant="body2" color="text.secondary">Version Engine: <b>{status?.version}</b></Typography>
                                    <Typography variant="body2" color="text.secondary">Uptime: <b>{status ? `${Math.floor(status.uptime_seconds / 3600)}h` : 'Indisponible'}</b></Typography>
                                    <Typography variant="body2" color="text.secondary">Charge CPU: <b>{status?.cpu_usage_percent != null ? `${status.cpu_usage_percent.toFixed(1)}%` : 'Indisponible'}</b></Typography>
                                </Box>
                            </CardContent>
                        </Card>
                    </Grid>

                    {/* Cluster Info (if enabled) */}
                    {status?.cluster_info?.is_cluster_enabled && (
                        <Grid size={{ xs: 12 }}>
                            <Card sx={{ bgcolor: 'rgba(255,255,255,0.02)' }}>
                                <CardContent>
                                    <Typography variant="h6" gutterBottom>Nœuds du Cluster: {status.cluster_info.cluster_name}</Typography>
                                    <Grid container spacing={2} sx={{ mt: 1 }}>
                                        {status.cluster_info.nodes.map(node => (
                                            <Grid key={node.id} size={{ xs: 12, sm: 6, md: 3 }}>
                                                <Paper sx={{ p: 2, bgcolor: 'rgba(255,255,255,0.03)', border: node.is_leader ? '1px solid #4caf50' : 'none' }}>
                                                    <Typography variant="subtitle2">Noeud #{node.id} {node.is_leader && '(Leader)'}</Typography>
                                                    <Typography variant="caption" color="text.secondary">{node.host}</Typography>
                                                    <Box sx={{ mt: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
                                                        <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: node.status === 'online' ? '#4caf50' : '#f44336' }} />
                                                        <Typography variant="body2">Charge: {node.load}%</Typography>
                                                    </Box>
                                                </Paper>
                                            </Grid>
                                        ))}
                                    </Grid>
                                </CardContent>
                            </Card>
                        </Grid>
                    )}
                </Grid>
              </>
            )}

            {tabValue === 1 && (
              <>
                <Alert severity="info" sx={{ mb: 3 }}>
                  {regionalControlsAccess.message} Le geo-fencing et la whitelist restent en lecture seule ; la maintenance partagée utilise l’autorité PostgreSQL du cluster.
                </Alert>
                <Grid container spacing={3}>
                    <Grid size={{ xs: 12, md: 6 }}>
                        <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
                            <GeoIcon sx={{ verticalAlign: 'middle', mr: 1 }} /> Geo-Fencing (Restrictions IP)
                        </Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                            Autorisez ou bloquez l'accès au serveur selon la provenance géographique des joueurs.
                        </Typography>

                        <Autocomplete
                            multiple
                            options={['France', 'Belgique', 'Suisse', 'Canada', 'USA', 'UK', 'Allemagne', 'Espagne']}
                            value={allowedCountries}
                            onChange={(_, newValue) => setAllowedCountries(newValue)}
                            disabled={!regionalControlsAccess.available}
                            renderInput={(params) => (
                                <TextField {...params} variant="outlined" label="Pays Autorisés" placeholder="Ajouter un pays" />
                            )}
                            sx={{ mb: 3 }}
                        />

                        <FormControlLabel
                            control={<Switch color="error" disabled={!regionalControlsAccess.available} />}
                            label="Bloquer tout trafic hors zone (Hard Lock)"
                        />
                    </Grid>

                    <Grid size={{ xs: 12, md: 6 }}>
                        <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
                            <LockIcon sx={{ verticalAlign: 'middle', mr: 1 }} /> Maintenance du cluster
                        </Typography>
                        <List>
                            <ListItem sx={{ bgcolor: 'rgba(255,255,255,0.02)', borderRadius: 2, mb: 1 }}>
                                <ListItemText
                                    primary="Maintenance partagée du cluster"
                                    secondary={
                                        typeof currentMaintenanceMode !== 'boolean'
                                            ? "État PostgreSQL partagé indisponible — aucune modification n'est permise."
                                            : currentMaintenanceMode
                                                ? "Active — les nouvelles authentifications et handshakes sont refusés sur les instances reliées à cette base."
                                                : "Inactive — les nouvelles authentifications et handshakes sont autorisés sur les instances reliées à cette base."
                                    }
                                />
                                <ListItemSecondaryAction>
                                    <Switch
                                        checked={currentMaintenanceMode === true}
                                        onChange={(e) => requestMaintenanceChange(e.target.checked)}
                                        color="warning"
                                        disabled={
                                            !maintenanceAccess.available ||
                                            typeof currentMaintenanceMode !== 'boolean' ||
                                            maintenanceMutation.isPending
                                        }
                                        slotProps={{ input: { 'aria-label': 'Maintenance partagée du cluster' } }}
                                    />
                                </ListItemSecondaryAction>
                            </ListItem>
                            <ListItem sx={{ bgcolor: 'rgba(255,255,255,0.02)', borderRadius: 2 }}>
                                <ListItemText primary="Mode 'Whitelist Uniquement'" secondary="Seuls les admins et VIP peuvent se connecter." />
                                <ListItemSecondaryAction>
                                    <Switch color="primary" disabled={!regionalControlsAccess.available} />
                                </ListItemSecondaryAction>
                            </ListItem>
                        </List>
                    </Grid>
                </Grid>
              </>
            )}

            {tabValue === 2 && (
              <>
                <Alert severity="info" sx={{ mb: 3 }}>
                  {engineModulesAccess.message} Aucun module serveur ne sera modifié depuis cet écran.
                </Alert>
                <Grid container spacing={3}>
                    <Grid size={{ xs: 12 }}>
                        <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
                            <FeatureIcon sx={{ verticalAlign: 'middle', mr: 1 }} /> Modules du Moteur Zig
                        </Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                            Activez ou désactivez les fonctionnalités bas niveau du serveur sans redémarrage.
                        </Typography>

                        <Grid container spacing={2}>
                            {[
                                { id: 'aetherBridge', label: 'Pont Aethérique (Cross-server)', icon: <LanguageIcon />, desc: 'Gère la communication entre les instances de mondes.' },
                                { id: 'physicsEngine', label: 'Moteur Physique 3D', icon: <WorldIcon />, desc: 'Calculs de collisions et gravité en temps réel.' },
                                { id: 'npcAi', label: 'IA des PNJs', icon: <AIIcon />, desc: 'Système de comportement autonome des entités.' },
                                { id: 'dynamicPhasing', label: 'Phasing Dynamique', icon: <LayersIcon />, desc: 'Instanciation automatique des zones surchargées.' },
                            ].map((feature) => (
                                <Grid size={{ xs: 12, md: 6 }} key={feature.id}>
                                    <Paper sx={{ p: 2, display: 'flex', alignItems: 'center', bgcolor: 'rgba(255,255,255,0.02)' }}>
                                        <Box sx={{ p: 1, borderRadius: 1, bgcolor: 'rgba(255,255,255,0.05)', mr: 2 }}>
                                            {feature.icon}
                                        </Box>
                                        <Box flexGrow={1}>
                                            <Typography variant="body1" fontWeight="bold">{feature.label}</Typography>
                                            <Typography variant="caption" color="text.secondary">{feature.desc}</Typography>
                                        </Box>
                                        <Switch
                                            checked={(zigFeatures as Record<string, boolean>)[feature.id]}
                                            onChange={(e) => setZigFeatures({...zigFeatures, [feature.id]: (e.target as HTMLInputElement).checked})}
                                            disabled={!engineModulesAccess.available}
                                        />
                                    </Paper>
                                </Grid>
                            ))}
                        </Grid>
                    </Grid>
                </Grid>
              </>
            )}
        </Box>
      </Paper>

      <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)}>
        <DialogTitle>Confirmer l'action serveur</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {actionType === 'restart' && "Êtes-vous sûr de vouloir redémarrer le serveur ? Tous les joueurs seront déconnectés."}
            {actionType === 'shutdown' && "L'arrêt d'urgence coupera immédiatement tous les services."}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmOpen(false)}>Annuler</Button>
          <Button
            onClick={executeAction}
            color={actionType === 'shutdown' ? 'error' : 'primary'}
            disabled={restartMutation.isPending || shutdownMutation.isPending}
            autoFocus
          >
            Confirmer
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={maintenanceConfirmation !== null}
        onClose={() => !maintenanceMutation.isPending && setMaintenanceConfirmation(null)}
      >
        <DialogTitle>Confirmer le mode maintenance</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {maintenanceConfirmation
              ? "Activer la maintenance refusera les nouvelles authentifications et handshakes sur toutes les instances reliées à cette base PostgreSQL."
              : "Désactiver la maintenance autorisera de nouveau les authentifications et handshakes sur toutes les instances reliées à cette base PostgreSQL."}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button
            onClick={() => setMaintenanceConfirmation(null)}
            disabled={maintenanceMutation.isPending}
          >
            Annuler
          </Button>
          <Button
            onClick={confirmMaintenanceChange}
            color="warning"
            disabled={maintenanceMutation.isPending}
            autoFocus
          >
            Confirmer la maintenance
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}

export default ServerManagement
