import React, { useState } from 'react';
import {
  Box,
  Typography,
  TextField,
  Paper,
  Grid,
  Chip,
  Avatar,
  Divider,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
  Button,
  CircularProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Alert,
} from '@mui/material';
import {
  Search as SearchIcon,
  Timeline as TimelineIcon,
  Login as LoginIcon,
  Payments as TradeIcon,
  Security as AlertIcon,
  Gavel as BanIcon,
  Bolt as KillIcon,
  Inventory as LootIcon,
  MyLocation as TpIcon,
  Check as CheckIcon,
  VolumeOff as MuteIcon,
  VolumeUp as UnmuteIcon,
  Warning as WarningIcon,
} from '@mui/icons-material';
import { apiService } from '../../services/api';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import { getErrorMessage } from '../../utils/errors';

const PlayerInvestigation: React.FC = () => {
  const [playerId, setPlayerId] = useState('');
  const [activePlayerId, setActivePlayerId] = useState<number | null>(null);
  const [banDialogOpen, setBanDialogOpen] = useState(false);
  const [banReason, setBanReason] = useState('');
  const [tpCoords, setTpCoords] = useState({ x: 0, y: 50, z: 0 });
  const [muteDialogOpen, setMuteDialogOpen] = useState(false);
  const [muteReason, setMuteReason] = useState('');
  const [muteDuration, setMuteDuration] = useState(60);

  // 2FA action state
  const [twoFactorOpen, setTwoFactorOpen] = useState(false);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [pendingAction, setPendingAction] = useState<{
    type: 'ban' | 'mute' | 'unmute' | 'teleport' | 'freeze';
    fn: () => void;
  } | null>(null);

  const { enqueueSnackbar } = useSnackbar();

  // 1. Fetch Player General Info
  const { data: playerInfo, isLoading: loadingPlayer, refetch: refetchPlayer, error: playerError } = useQuery({
    queryKey: ['investigatePlayer', activePlayerId],
    queryFn: () => apiService.getPlayer(activePlayerId!),
    enabled: !!activePlayerId,
    retry: false,
  });
  const playerVerified = activePlayerId !== null && playerInfo?.id === activePlayerId && !playerError && !loadingPlayer;

  // 2. Fetch Activity Timeline (Audit Logs)
  const { data: auditData, isLoading: loadingAudit, isError: auditError, refetch: refetchAudit } = useQuery({
    queryKey: ['investigateAudit', activePlayerId],
    queryFn: () => apiService.getAuditLogs({ userId: activePlayerId?.toString(), limit: 100 }),
    enabled: playerVerified,
    retry: false,
  });

  // 3. Fetch Sanctions History
  const { data: sanctionsData, isLoading: loadingSanctions, isFetching: fetchingSanctions, isError: sanctionsError, refetch: refetchSanctions } = useQuery({
    queryKey: ['investigateSanctions', activePlayerId],
    queryFn: () => apiService.getPlayerSanctions(activePlayerId!),
    enabled: playerVerified,
    retry: false,
  });

  // 4. Fetch GDPR Grace Period Status
  const { data: gdprData, isLoading: loadingGdpr, isFetching: fetchingGdpr, isError: gdprError, refetch: refetchGdpr } = useQuery({
    queryKey: ['investigateGdpr', activePlayerId],
    queryFn: () => apiService.getGdprStatus(activePlayerId!),
    enabled: playerVerified,
    retry: false,
  });

  // Action Mutations
  const banMutation = useMutation({
    mutationFn: ({ pId, reason }: { pId: number; reason: string }) =>
      apiService.banPlayer(pId, reason),
    onSuccess: () => {
      enqueueSnackbar('Joueur banni avec succès', { variant: 'success' });
      setBanDialogOpen(false);
      setBanReason('');
      refetchPlayer();
      refetchSanctions();
    },
    onError: (error: unknown) => {
      enqueueSnackbar(getErrorMessage(error, 'Échec du bannissement'), { variant: 'error' });
    }
  });

  const muteMutation = useMutation({
    mutationFn: ({ pId, reason, duration }: { pId: number; reason: string; duration: number }) =>
      apiService.mutePlayer(pId, reason, duration),
    onSuccess: () => {
      enqueueSnackbar('Joueur muté avec succès', { variant: 'success' });
      setMuteDialogOpen(false);
      setMuteReason('');
      refetchPlayer();
      refetchSanctions();
    },
    onError: (error: unknown) => {
      enqueueSnackbar(getErrorMessage(error, 'Échec du mute'), { variant: 'error' });
    }
  });

  const unmuteMutation = useMutation({
    mutationFn: (pId: number) => apiService.unmutePlayer(pId),
    onSuccess: () => {
      enqueueSnackbar('Sourdine retirée avec succès', { variant: 'success' });
      refetchPlayer();
      refetchSanctions();
    },
    onError: (error: unknown) => {
      enqueueSnackbar(getErrorMessage(error, 'Échec du retrait de sourdine'), { variant: 'error' });
    }
  });

  const teleportMutation = useMutation({
    mutationFn: ({ pId, x, y, z }: { pId: number; x: number; y: number; z: number }) =>
      apiService.teleportPlayer(pId, x, y, z),
    onSuccess: () => {
      enqueueSnackbar(`Joueur téléporté au point (${tpCoords.x}, ${tpCoords.y}, ${tpCoords.z})`, { variant: 'success' });
      refetchPlayer();
    },
    onError: (error: unknown) => {
      enqueueSnackbar(getErrorMessage(error, 'Échec de la téléportation (joueur probablement hors ligne)'), { variant: 'error' });
    }
  });

  const freezeMutation = useMutation({
    mutationFn: (pId: number) => apiService.freezePlayerInventory(pId),
    onSuccess: () => {
      enqueueSnackbar('Inventaire du joueur gelé', { variant: 'success' });
      refetchPlayer();
    },
    onError: (error: unknown) => {
      enqueueSnackbar(getErrorMessage(error, "Échec du gel d'inventaire"), { variant: 'error' });
    }
  });

  const executeWith2FA = (type: 'ban' | 'mute' | 'unmute' | 'teleport' | 'freeze', fn: () => void) => {
    setPendingAction({ type, fn });
    setTwoFactorOpen(true);
  };

  const handleConfirm2FA = () => {
    if (!twoFactorCode || twoFactorCode.trim().length !== 6) {
      enqueueSnackbar('Code 2FA invalide. Le code doit comporter 6 chiffres.', { variant: 'error' });
      return;
    }
    if (pendingAction) {
      pendingAction.fn();
      setPendingAction(null);
    }
    setTwoFactorOpen(false);
    setTwoFactorCode('');
  };

  const handleSearch = () => {
    const candidate = playerId.trim();
    const parsedId = Number(candidate);
    if (!/^\d+$/.test(candidate) || !Number.isSafeInteger(parsedId) || parsedId < 1) {
      enqueueSnackbar('Veuillez entrer un ID de joueur valide (entier positif sûr).', { variant: 'warning' });
      return;
    }
    if (parsedId !== activePlayerId) {
      setPendingAction(null);
      setTwoFactorOpen(false);
      setTwoFactorCode('');
      setBanDialogOpen(false);
      setMuteDialogOpen(false);
    } else {
      void refetchPlayer();
    }
    setActivePlayerId(parsedId);
  };

  const handleOpenBan = () => {
    if (!playerVerified || !activePlayerId) return;
    setBanDialogOpen(true);
  };

  const handleConfirmBan = () => {
    if (!playerVerified || !activePlayerId) return;
    executeWith2FA('ban', () => {
      banMutation.mutate({ pId: activePlayerId, reason: banReason || 'Triche/Infraction aux règles' });
    });
  };

  const handleTeleport = () => {
    if (!playerVerified || !activePlayerId) return;
    executeWith2FA('teleport', () => {
      teleportMutation.mutate({ pId: activePlayerId, x: tpCoords.x, y: tpCoords.y, z: tpCoords.z });
    });
  };

  const handleFreeze = () => {
    if (!playerVerified || !activePlayerId) return;
    executeWith2FA('freeze', () => {
      freezeMutation.mutate(activePlayerId);
    });
  };

  const handleOpenMute = () => {
    if (!playerVerified || !activePlayerId) return;
    setMuteDialogOpen(true);
  };

  const handleConfirmMute = () => {
    if (!playerVerified || !activePlayerId) return;
    executeWith2FA('mute', () => {
      muteMutation.mutate({ pId: activePlayerId, reason: muteReason || 'Langage inapproprié', duration: muteDuration });
    });
  };

  const handleUnmute = () => {
    if (!playerVerified || !activePlayerId) return;
    executeWith2FA('unmute', () => {
      unmuteMutation.mutate(activePlayerId);
    });
  };

  const getEventIcon = (type: string) => {
    switch (type.toLowerCase()) {
      case 'login': return <LoginIcon color="info" />;
      case 'trade': return <TradeIcon color="success" />;
      case 'cheat_alert': return <AlertIcon color="error" />;
      case 'kill': return <KillIcon color="warning" />;
      case 'loot': return <LootIcon color="secondary" />;
      default: return <TimelineIcon color="action" />;
    }
  };

  const getEventColor = (type: string) => {
    if (type.includes('cheat') || type.includes('alert')) return '#ff4444';
    if (type.includes('trade') || type.includes('gold')) return '#44ff44';
    if (type.includes('ban')) return '#ffffff';
    return '#a0a0ab';
  };

  const sanctionsKnown = playerVerified && !!sanctionsData && !loadingSanctions && !fetchingSanctions && !sanctionsError;
  const gdprKnown = playerVerified && gdprData?.user_id === activePlayerId && !loadingGdpr && !fetchingGdpr && !gdprError;
  const logs = playerVerified && !auditError ? auditData?.logs || [] : [];
  const sanctions = sanctionsKnown ? sanctionsData?.sanctions || [] : [];

  // Risk Score Calculation: (ban_count * 3) + (mute_count * 1)
  const banCount = sanctions.filter(s => s.action.toLowerCase() === 'ban').length;
  const muteCount = sanctions.filter(s => s.action.toLowerCase() === 'mute').length;
  const riskScore = sanctionsKnown ? banCount * 3 + muteCount * 1 : null;

  const displayName = playerInfo?.username || '';
  const isOnline = playerInfo?.is_online;

  return (
    <Box sx={{ p: 4 }} className="page-transition">
      <Typography variant="h4" fontWeight="bold" gutterBottom className="gradient-text">
        Investigation "Time Machine"
      </Typography>
      <Typography variant="body2" color="text.secondary" mb={4}>
        Analysez le passé d'un joueur pour identifier les fraudes, le cheating ou les abus économiques.
      </Typography>

      <Grid container spacing={4}>
        {/* Search & Actions Panel */}
        <Grid sx={{ width: { xs: '100%', md: '33.33%' } }}>
          {playerVerified && gdprError && <Alert severity="error" sx={{ mb: 2 }} action={<Button onClick={() => refetchGdpr()}>Réessayer</Button>}>Statut RGPD indisponible. L’absence de demande d’effacement n’est pas confirmée.</Alert>}
          {playerVerified && (loadingGdpr || fetchingGdpr) && <Typography>Vérification du statut RGPD…</Typography>}
          {gdprKnown && gdprData?.deletion_status === 'none' && <Alert severity="info" sx={{ mb: 2 }}>Aucune demande d’effacement enregistrée pour ce compte.</Alert>}
          {/* GDPR Deletion Warning Banner */}
          {gdprKnown && gdprData?.deletion_status === 'pending' && (
            <Box sx={{
              p: 2,
              mb: 3,
              bgcolor: 'rgba(255, 68, 68, 0.1)',
              border: '1px solid #ff4444',
              borderRadius: 2,
              display: 'flex',
              flexDirection: 'column',
              gap: 0.5
            }}>
              <Typography color="#ff4444" fontWeight="bold" variant="subtitle2" display="flex" alignItems="center" gap={1}>
                <WarningIcon sx={{ fontSize: 18 }} /> EFFACEMENT GDPR PLANIFIÉ (EN ATTENTE)
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Une demande de suppression définitive est active pour ce compte.
              </Typography>
              <Typography variant="caption" fontWeight="bold" sx={{ color: '#ff4444', mt: 0.5 }}>
                Échéance de grâce : {gdprData.grace_period_ends ? new Date(gdprData.grace_period_ends * 1000).toLocaleString() : 'N/A'}
              </Typography>
            </Box>
          )}

          {gdprKnown && gdprData && ['cancelled', 'completed'].includes(gdprData.deletion_status) && <Alert severity="info" sx={{ mb: 2 }}>Statut d’effacement enregistré : {gdprData.deletion_status}.</Alert>}
          <Paper className="premium-card" sx={{ p: 3, mb: 3 }}>
            <Box display="flex" gap={1} mb={3}>
              <TextField
                fullWidth
                label="Player ID (numérique)"
                variant="outlined"
                size="small"
                value={playerId}
                onChange={(e) => setPlayerId(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              />
              <Button variant="contained" aria-label="Rechercher le compte" onClick={handleSearch} disabled={loadingPlayer}>
                {loadingPlayer ? <CircularProgress size={24} /> : <SearchIcon />}
              </Button>
            </Box>

            {(playerError || (activePlayerId && playerInfo && playerInfo.id !== activePlayerId)) && (
              <Typography color="error" variant="body2" sx={{ mb: 2 }}>
                Fiche du compte indisponible ou identité incompatible avec la sélection.
              </Typography>
            )}

            {playerVerified && playerInfo && (
              <Box>
                <Box display="flex" alignItems="center" gap={2} mb={3}>
                  <Avatar sx={{ width: 64, height: 64, bgcolor: 'primary.main' }}>
                    {displayName[0]?.toUpperCase()}
                  </Avatar>
                  <Box>
                    <Typography variant="h6">{displayName}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      ID: {playerInfo.id} | Level {playerInfo.level}
                    </Typography>
                    <Box mt={0.5}>
                      <Chip
                        label={isOnline === undefined ? 'Statut de connexion indisponible' : isOnline ? 'En ligne' : 'Hors ligne'}
                        size="small"
                        color={isOnline ? 'success' : 'default'}
                      />
                    </Box>
                  </Box>
                </Box>

                {/* Risk Score indicator */}
                <Box mt={2} p={2} sx={{ bgcolor: 'rgba(255,255,255,0.02)', borderRadius: 2, border: '1px solid rgba(255,255,255,0.05)', mb: 3 }}>
                  <Box display="flex" justifyContent="space-between" alignItems="center">
                    <Typography variant="body2" color="text.secondary">Indice basé sur les sanctions enregistrées :</Typography>
                    <Chip
                      label={riskScore === null ? 'Score indisponible' : `Score: ${riskScore}`}
                      color={riskScore === null ? 'default' : riskScore >= 6 ? 'error' : riskScore >= 3 ? 'warning' : 'success'}
                      sx={{ fontWeight: 'bold' }}
                    />
                  </Box>
                  <Typography variant="caption" color="text.secondary" display="block" mt={1}>
                    {sanctionsKnown ? `Bans enregistrés: ${banCount} | Mutes enregistrés: ${muteCount}` : 'L’historique doit être chargé pour calculer cet indice.'}
                  </Typography>
                </Box>

                            <Typography variant="subtitle2" gutterBottom sx={{ mb: 1.5 }}>Actions de Modération</Typography>
                <Grid container spacing={1} mb={2}>
                  <Grid sx={{ width: '50%' }}>
                    <Button
                      fullWidth
                      variant="outlined"
                      color="error"
                      startIcon={<BanIcon />}
                      size="small"
                      onClick={handleOpenBan}
                      disabled={banMutation.isPending}
                    >
                      Bannir
                    </Button>
                  </Grid>
                  <Grid sx={{ width: '50%' }}>
                    <Button
                      fullWidth
                      variant="outlined"
                      color="warning"
                      startIcon={<MuteIcon />}
                      size="small"
                      onClick={handleOpenMute}
                      disabled={muteMutation.isPending}
                    >
                      Mute
                    </Button>
                  </Grid>
                  <Grid sx={{ width: '100%', mt: 0.5 }}>
                    <Button
                      fullWidth
                      variant="outlined"
                      color="success"
                      startIcon={<UnmuteIcon />}
                      size="small"
                      onClick={handleUnmute}
                      disabled={unmuteMutation.isPending}
                    >
                      Retirer Sourdine (Unmute)
                    </Button>
                  </Grid>
                </Grid>

                <Divider sx={{ my: 2, opacity: 0.1 }} />

                <Typography variant="subtitle2" gutterBottom sx={{ mb: 1 }}>Téléportation Coordonnées</Typography>
                <Grid container spacing={1} mb={2} alignItems="center">
                  <Grid sx={{ width: '30%' }}>
                    <TextField
                      label="X" size="small" type="number"
                      value={tpCoords.x}
                      onChange={(e) => setTpCoords({ ...tpCoords, x: Number(e.target.value) })}
                    />
                  </Grid>
                  <Grid sx={{ width: '30%' }}>
                    <TextField
                      label="Y" size="small" type="number"
                      value={tpCoords.y}
                      onChange={(e) => setTpCoords({ ...tpCoords, y: Number(e.target.value) })}
                    />
                  </Grid>
                  <Grid sx={{ width: '30%' }}>
                    <TextField
                      label="Z" size="small" type="number"
                      value={tpCoords.z}
                      onChange={(e) => setTpCoords({ ...tpCoords, z: Number(e.target.value) })}
                    />
                  </Grid>
                  <Grid sx={{ width: '100%', mt: 0.5 }}>
                    <Button
                      fullWidth
                      variant="outlined"
                      color="warning"
                      startIcon={<TpIcon />}
                      size="small"
                      onClick={handleTeleport}
                      disabled={teleportMutation.isPending}
                    >
                      Téléporter le Joueur
                    </Button>
                  </Grid>
                </Grid>

                <Divider sx={{ my: 2, opacity: 0.1 }} />

                <Typography variant="subtitle2" gutterBottom sx={{ mb: 1 }}>Inventaire & Objets</Typography>
                <Grid container spacing={1} mb={2}>
                  <Grid sx={{ width: '100%' }}>
                    <Button
                      fullWidth
                      variant="outlined"
                      color="info"
                      startIcon={<LootIcon />}
                      size="small"
                      onClick={handleFreeze}
                      disabled={freezeMutation.isPending}
                    >
                      Geler l'Inventaire (Freeze)
                    </Button>
                  </Grid>
                </Grid>

                <Box sx={{ mt: 2, p: 1.5, bgcolor: 'rgba(255,255,255,0.01)', borderRadius: 2, border: '1px solid rgba(255,255,255,0.03)' }}>
                  <Typography variant="caption" fontWeight="bold" display="block" mb={1} color="text.secondary">
                    Inspection Inventaire Actif
                  </Typography>
                  <Alert severity="info">L’inventaire réel n’est pas exposé par cette API. Aucun objet de démonstration n’est affiché.</Alert>

                </Box>
              </Box>
            )}
          </Paper>
        </Grid>

        {/* Timeline Panels */}
        <Grid sx={{ width: { xs: '100%', md: '66.66%' } }}>
          <Paper sx={{ p: 0, borderRadius: 4, overflow: 'hidden', bgcolor: 'rgba(5, 5, 7, 0.6)', border: '1px solid rgba(255,255,255,0.05)' }}>
            <Box sx={{ p: 2, bgcolor: 'rgba(255,255,255,0.02)', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
              <Typography variant="h6" fontWeight="bold">Timeline d'Activité</Typography>
            </Box>

            <Box sx={{ maxHeight: '70vh', overflowY: 'auto', p: 2 }}>
              {playerVerified && auditError && <Alert severity="error" action={<Button onClick={() => void refetchAudit()}>Réessayer</Button>}>L’historique d’activité du serveur est indisponible.</Alert>}
              {!auditError && !logs.length && !loadingAudit && (!activePlayerId || playerVerified) && (
                <Box textAlign="center" py={10}>
                  <TimelineIcon sx={{ fontSize: 60, opacity: 0.1, mb: 2 }} />
                  <Typography color="text.secondary">{activePlayerId ? 'Aucun événement dans l’historique renvoyé par le serveur.' : 'Recherchez un joueur pour voir son historique.'}</Typography>
                </Box>
              )}

              {activePlayerId && (loadingPlayer || loadingAudit) && (
                <Box display="flex" justifyContent="center" py={10}>
                  <CircularProgress />
                </Box>
              )}

              <List>
                {logs.map((log, index) => (
                  <React.Fragment key={log.id}>
                    <ListItem alignItems="flex-start" sx={{
                      mb: 2,
                      borderRadius: 2,
                      bgcolor: 'rgba(255,255,255,0.02)',
                      borderLeft: `4px solid ${getEventColor(log.event_type)}`
                    }}>
                      <ListItemIcon sx={{ minWidth: 40 }}>
                        {getEventIcon(log.event_type)}
                      </ListItemIcon>
                      <ListItemText
                        disableTypography
                        primary={
                          <Box display="flex" justifyContent="space-between">
                            <Typography fontWeight="bold" variant="body2">{log.event_type.toUpperCase()}</Typography>
                            <Typography variant="caption" sx={{ opacity: 0.5 }}>{new Date(log.timestamp).toLocaleString()}</Typography>
                          </Box>
                        }
                        secondary={
                          <Typography variant="body2" color="text.primary" sx={{ mt: 1, opacity: 0.8 }}>
                            {log.description}
                          </Typography>
                        }
                      />
                    </ListItem>
                    {index < logs.length - 1 && (
                      <Box sx={{ height: 20, ml: 4, borderLeft: '2px dashed rgba(255,255,255,0.1)' }} />
                    )}
                  </React.Fragment>
                ))}
              </List>
            </Box>
          </Paper>

          {/* Premium Vertical Sanctions Timeline */}
          {playerVerified && (
            <Box sx={{ mt: 4, p: 3, bgcolor: 'rgba(5, 5, 7, 0.6)', borderRadius: 4, border: '1px solid rgba(255,255,255,0.05)' }}>
              <Box display="flex" alignItems="center" gap={1} mb={3}>
                <TimelineIcon color="primary" />
                <Typography variant="h6" fontWeight="bold">Timeline des Sanctions Administratives</Typography>
              </Box>

              {sanctionsError ? (
                <Alert severity="error" action={<Button onClick={() => refetchSanctions()}>Réessayer</Button>}>Historique des sanctions indisponible. Aucun résultat vide n’a été substitué.</Alert>
              ) : loadingSanctions || fetchingSanctions || !sanctionsData ? (
                <Typography>Chargement de l’historique des sanctions…</Typography>
              ) : !sanctions.length ? (
                <Typography color="text.secondary" variant="body2" sx={{ fontStyle: 'italic', py: 2 }}>
                  Aucune sanction enregistrée pour ce joueur.
                </Typography>
              ) : (
                <List disablePadding>
                  {sanctions.map((sanction, index) => {
                    const actionLower = sanction.action.toLowerCase();
                    const isBan = actionLower === 'ban';
                    const isMute = actionLower === 'mute';
                    const isUnban = actionLower === 'unban';
                    const isUnmute = actionLower === 'unmute';

                    let actionColor = '#a0a0ab';
                    let ActionIcon = TimelineIcon;
                    if (isBan) {
                      actionColor = '#ff4444';
                      ActionIcon = BanIcon;
                    } else if (isMute) {
                      actionColor = '#ffaa00';
                      ActionIcon = MuteIcon;
                    } else if (isUnban) {
                      actionColor = '#00e676';
                      ActionIcon = CheckIcon;
                    } else if (isUnmute) {
                      actionColor = '#00b0ff';
                      ActionIcon = UnmuteIcon;
                    }

                    return (
                      <React.Fragment key={sanction.id}>
                        <ListItem alignItems="flex-start" sx={{
                          p: 2,
                          mb: 1,
                          bgcolor: 'rgba(255,255,255,0.01)',
                          borderRadius: 2,
                          border: `1px solid rgba(255,255,255,0.03)`
                        }}>
                          <ListItemIcon sx={{ minWidth: 40, mt: 0.5 }}>
                            <Avatar sx={{ width: 32, height: 32, bgcolor: actionColor }}>
                              <ActionIcon sx={{ fontSize: 18, color: '#000' }} />
                            </Avatar>
                          </ListItemIcon>
                          <ListItemText
                        disableTypography
                            primary={
                              <Box display="flex" justifyContent="space-between" alignItems="center">
                                <Typography fontWeight="bold" variant="body2" sx={{ color: actionColor }}>
                                  {sanction.action.toUpperCase()}
                                </Typography>
                                <Typography variant="caption" sx={{ opacity: 0.5 }}>
                                  {new Date(sanction.timestamp).toLocaleString()}
                                </Typography>
                              </Box>
                            }
                            secondary={
                              <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                                {sanction.details}
                              </Typography>
                            }
                          />
                        </ListItem>
                        {index < sanctions.length - 1 && (
                          <Box sx={{ height: 16, ml: 4, borderLeft: '2px dashed rgba(255,255,255,0.07)' }} />
                        )}
                      </React.Fragment>
                    );
                  })}
                </List>
              )}
            </Box>
          )}
        </Grid>
      </Grid>

      {/* Ban Dialog */}
      <Dialog open={banDialogOpen} onClose={() => setBanDialogOpen(false)}>
        <DialogTitle sx={{ fontWeight: 'bold' }}>Bannir le joueur</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>
            Saisissez le motif du bannissement pour le joueur "{displayName}" (ID: {activePlayerId}).
          </DialogContentText>
          <TextField
            autoFocus
            margin="dense"
            label="Raison du bannissement"
            type="text"
            fullWidth
            variant="outlined"
            value={banReason}
            onChange={(e) => setBanReason(e.target.value)}
          />
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={() => setBanDialogOpen(false)} variant="outlined">
            Annuler
          </Button>
          <Button
            onClick={handleConfirmBan}
            color="error"
            variant="contained"
            disabled={banMutation.isPending}
          >
            {banMutation.isPending ? <CircularProgress size={24} /> : 'Confirmer'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Mute Dialog */}
      <Dialog open={muteDialogOpen} onClose={() => setMuteDialogOpen(false)}>
        <DialogTitle sx={{ fontWeight: 'bold' }}>Muter le joueur (Sourdine)</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>
            Saisissez le motif et la durée pour le joueur "{displayName}" (ID: {activePlayerId}).
          </DialogContentText>
          <Box display="flex" flexDirection="column" gap={2} mt={1}>
            <TextField
              autoFocus
              label="Raison du Mute"
              type="text"
              fullWidth
              variant="outlined"
              value={muteReason}
              onChange={(e) => setMuteReason(e.target.value)}
            />
            <TextField
              label="Durée (minutes)"
              type="number"
              fullWidth
              variant="outlined"
              value={muteDuration}
              onChange={(e) => setMuteDuration(Number(e.target.value))}
            />
          </Box>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={() => setMuteDialogOpen(false)} variant="outlined">
            Annuler
          </Button>
          <Button
            onClick={handleConfirmMute}
            color="warning"
            variant="contained"
            disabled={muteMutation.isPending}
          >
            {muteMutation.isPending ? <CircularProgress size={24} /> : 'Confirmer'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* 2FA Validation Dialog */}
      <Dialog open={twoFactorOpen} onClose={() => setTwoFactorOpen(false)}>
        <DialogTitle sx={{ fontWeight: 'bold', color: 'primary.main' }}>Validation Sécurité 2FA</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>
            Une action sensible a été initiée ({pendingAction?.type.toUpperCase()}). Veuillez saisir votre code d'authentification administrateur à 6 chiffres pour valider l'action.
          </DialogContentText>
          <TextField
            autoFocus
            margin="dense"
            label="Code 2FA (6 chiffres)"
            type="text"
            fullWidth
            variant="outlined"
            placeholder="000000"
            value={twoFactorCode}
            onChange={(e) => setTwoFactorCode(e.target.value.replace(/\D/g, '').substring(0, 6))}
          />
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={() => { setTwoFactorOpen(false); setPendingAction(null); setTwoFactorCode(''); }} variant="outlined">
            Annuler
          </Button>
          <Button
            onClick={handleConfirm2FA}
            color="primary"
            variant="contained"
            disabled={twoFactorCode.length !== 6}
          >
            Valider l'Action
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default PlayerInvestigation;
