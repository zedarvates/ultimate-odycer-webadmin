import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Grid,
  Paper,
  Chip,
  LinearProgress,
  IconButton,
  Button,
  Card,
  CardContent,
  Tooltip,
  CircularProgress,
} from '@mui/material';
import {
  Dns as NodeIcon,
  Refresh as RefreshIcon,
  PowerSettingsNew as RestartIcon,
  Warning as WarningIcon,
  CheckCircle as OnlineIcon,
  Speed as SpeedIcon,
  Groups as PlayersIcon,
} from '@mui/icons-material';
import { apiService } from '../../services/api';
import type { ClusterInfo, Shard } from '../../types/api';

const ClusterManager: React.FC = () => {
  const [clusterInfo, setClusterInfo] = useState<ClusterInfo | null>(null);
  const [shards, setShards] = useState<Shard[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const fetchData = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [clusterStatus, shardsList] = await Promise.all([
        apiService.getClusterStatus(),
        apiService.getShards(),
      ]);
      setClusterInfo(clusterStatus);
      setShards(shardsList);
    } catch (err) {
      console.error('Erreur cluster/shards:', err);
      setClusterInfo(null);
      setShards([]);
      setLoadError('Topologie cluster indisponible : aucun contrat multi-nœuds mesuré n’a été fourni par cette instance.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const timer = setInterval(fetchData, 10000); // Refresh every 10s
    return () => clearInterval(timer);
  }, []);

  const getNodeColor = (load: number) => {
    if (load > 80) return '#ff4444';
    if (load > 50) return '#ffbb33';
    return '#00c851';
  };

  return (
    <Box sx={{ p: 4 }} className="page-transition">
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={4}>
        <Box>
          <Typography variant="h4" fontWeight="bold" className="gradient-text">
            Cluster Orchestrator
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Supervisez et gérez votre infrastructure multi-nœuds en temps réel.
          </Typography>
        </Box>
        <Button 
          variant="outlined" 
          startIcon={<RefreshIcon />} 
          onClick={fetchData}
          disabled={loading}
        >
          Actualiser
        </Button>
      </Box>

      {clusterInfo ? (
        <Grid container spacing={3}>
          {/* Summary Stats */}
          <Grid size={{ xs: 12 }}>
            <Paper className="premium-card" sx={{ p: 2, display: 'flex', gap: 4, bgcolor: 'rgba(106, 0, 255, 0.05)' }}>
              <Box>
                <Typography variant="caption" color="text.secondary">Statut Global</Typography>
                <Box display="flex" alignItems="center" gap={1}>
                  <OnlineIcon color="success" fontSize="small" />
                  <Typography variant="h6">Opérationnel</Typography>
                </Box>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">Nœuds Actifs</Typography>
                <Typography variant="h6">{clusterInfo.node_count} Serveurs</Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">Maître du Cluster</Typography>
                <Typography variant="h6">Node #{clusterInfo.leader_id}</Typography>
              </Box>
            </Paper>
          </Grid>

          {/* Node Cards */}
          {(clusterInfo?.nodes || []).map((node) => (
            <Grid size={{ xs: 12, md: 6, lg: 4 }} key={node.id}>
              {/* ... existing card ... */}
              <Card sx={{ 
                bgcolor: 'rgba(5, 5, 7, 0.6)', 
                border: '1px solid rgba(255,255,255,0.05)',
                position: 'relative',
                overflow: 'hidden'
              }}>
                {node.is_leader && (
                  <Box sx={{ 
                    position: 'absolute', 
                    top: 10, right: -30, 
                    bgcolor: 'primary.main', 
                    color: 'white',
                    px: 4, py: 0.5,
                    transform: 'rotate(45deg)',
                    fontSize: '0.6rem',
                    fontWeight: 'bold'
                  }}>
                    LEADER
                  </Box>
                )}
                <CardContent>
                  <Box display="flex" justifyContent="space-between" mb={2}>
                    <Box display="flex" alignItems="center" gap={1}>
                      <NodeIcon color="primary" />
                      <Typography variant="h6">Node #{node.id}</Typography>
                    </Box>
                    <Chip 
                      label={node.status.toUpperCase()} 
                      size="small" 
                      color={node.status === 'online' ? 'success' : 'error'} 
                      variant="outlined"
                    />
                  </Box>

                  <Typography variant="caption" color="text.secondary" display="block" mb={1}>
                    Host: {node.host}
                  </Typography>

                  <Box mb={2}>
                    <Box display="flex" justifyContent="space-between" mb={0.5}>
                      <Typography variant="caption">Charge Système</Typography>
                      <Typography variant="caption" sx={{ color: getNodeColor(node.load) }}>{node.load}%</Typography>
                    </Box>
                    <LinearProgress 
                      variant="determinate" 
                      value={node.load} 
                      sx={{ 
                        height: 6, 
                        borderRadius: 3,
                        bgcolor: 'rgba(255,255,255,0.05)',
                        '& .MuiLinearProgress-bar': { bgcolor: getNodeColor(node.load) }
                      }} 
                    />
                  </Box>

                  <Grid container spacing={1} mt={1}>
                    <Grid size={{ xs: 6 }}>
                      <Box display="flex" alignItems="center" gap={1}>
                        <PlayersIcon sx={{ fontSize: 16, opacity: 0.5 }} />
                        <Typography variant="body2">Auto Latence</Typography>
                      </Box>
                    </Grid>
                    <Grid size={{ xs: 6 }}>
                      <Box display="flex" alignItems="center" gap={1}>
                        <SpeedIcon sx={{ fontSize: 16, opacity: 0.5 }} />
                        <Typography variant="body2">Active</Typography>
                      </Box>
                    </Grid>
                  </Grid>

                  <Box display="flex" gap={1} mt={3}>
                    <Button fullWidth variant="outlined" size="small" startIcon={<RestartIcon />}>
                      Restart
                    </Button>
                    <Tooltip title="Mettre en maintenance">
                      <IconButton size="small" sx={{ color: 'warning.main' }}>
                        <WarningIcon />
                      </IconButton>
                    </Tooltip>
                  </Box>
                </CardContent>
              </Card>
            </Grid>
          ))}

          {/* Shards Section */}
          <Grid size={{ xs: 12 }} mt={4}>
            <Typography variant="h5" fontWeight="bold" mb={2}>
              Instance Shards
            </Typography>
            <Card className="premium-card">
              <CardContent>
                <Grid container spacing={2}>
                  {shards.length === 0 ? (
                    <Grid size={{ xs: 12 }}>
                      <Typography color="text.secondary" textAlign="center" py={4}>
                        Aucun shard actif détecté.
                      </Typography>
                    </Grid>
                  ) : shards.map((shard) => (
                    <Grid size={{ xs: 12, md: 4 }} key={shard.id}>
                      <Paper sx={{ p: 2, bgcolor: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)' }}>
                        <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
                          <Typography variant="subtitle2" fontWeight="bold">{shard.name}</Typography>
                          <Chip 
                            label={shard.status.toUpperCase()} 
                            size="small" 
                            color={shard.status === 'online' ? 'success' : shard.status === 'maint' ? 'warning' : 'error'} 
                            sx={{ height: 20, fontSize: '0.6rem' }}
                          />
                        </Box>
                        <Box display="flex" justifyContent="space-between" mb={1}>
                          <Typography variant="caption" color="text.secondary">Joueurs: {shard.players}/{shard.max_players}</Typography>
                          <Typography variant="caption" color="text.secondary">Charge: {shard.load != null ? `${shard.load}%` : 'Indisponible'}</Typography>
                        </Box>
                        <LinearProgress 
                          variant="determinate" 
                          value={shard.max_players > 0 ? (shard.players / shard.max_players) * 100 : 0}
                          sx={{ height: 4, borderRadius: 2, bgcolor: 'rgba(255,255,255,0.05)' }}
                        />
                      </Paper>
                    </Grid>
                  ))}
                </Grid>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      ) : loading ? (
        <Box textAlign="center" py={10}>
          <CircularProgress />
          <Typography mt={2}>Chargement des données du cluster...</Typography>
        </Box>
      ) : (
        <Paper sx={{ p: 3, border: '1px solid rgba(255,183,77,0.45)', bgcolor: 'rgba(255,183,77,0.08)' }}>
          <Typography color="warning.main" fontWeight="bold">Cluster indisponible</Typography>
          <Typography color="text.secondary" mt={1}>
            {loadError ?? 'Cette instance ne déclare aucun cluster. Aucune topologie ou charge de nœud n’est inventée.'}
          </Typography>
        </Paper>
      )}
    </Box>
  );
};

export default ClusterManager;
