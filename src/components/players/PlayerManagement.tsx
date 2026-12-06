import { serverFetch } from "../../config/serverConnection";
import React, { useState } from 'react'
import {
  Box,
  Card,
  CardContent,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Button,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Alert,
  CircularProgress,
  IconButton,
  Tooltip,
  InputAdornment,
  Grid,
  FormControlLabel,
  Checkbox,
  FormControl,
  Select,
  InputLabel,
  MenuItem,
  Tabs,
  Tab,
  Collapse,
  Paper,
  Avatar,
  Divider,
  Switch,
} from '@mui/material'
import {
  Star as VipIcon,
  Verified as InfluencerIcon,
  Block as BanIcon,
  VolumeOff as MuteIcon,
  Search as SearchIcon,
  Refresh as RefreshIcon,
  DirectionsRun as KickIcon,
  FilterList as FilterIcon,
  Download as ExportIcon,
  MyLocation as TpIcon,
  Timeline as TimelineIcon,
  DeleteForever as GdprEraseIcon,
  Face as AppearanceIcon,
} from '@mui/icons-material'
import { useSnackbar } from 'notistack'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { apiService } from '../../services/api'
import type { Player } from '../../types/api'
import { BACKEND_BASE_URL } from '../../config/runtime.config'

const BASE_URL = BACKEND_BASE_URL

// ── GDPR Erasure Mini-Dialog ──────────────────────────

interface GdprErasureDialogProps {
  open: boolean;
  onClose: () => void;
  player: Player | null;
  onConfirm: (reason: string) => void;
  isPending: boolean;
}

const GdprErasureDialog: React.FC<GdprErasureDialogProps> = ({ open, onClose, player, onConfirm, isPending }) => {
  const [reason, setReason] = React.useState('');
  const [confirmed, setConfirmed] = React.useState(false);

  const handleClose = () => { setReason(''); setConfirmed(false); onClose(); };

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth
      PaperProps={{ sx: { background: 'hsl(240,10%,8%)', border: '1px solid hsl(0,80%,45%)', borderRadius: 3 } }}
    >
      <DialogTitle sx={{ color: 'hsl(0,80%,70%)', display: 'flex', alignItems: 'center', gap: 1 }}>
        <GdprEraseIcon />
        Droit à l'Effacement — {player?.username}
      </DialogTitle>
      <DialogContent>
        <Alert severity="error" variant="outlined" sx={{ mb: 2 }}>
          <Typography variant="body2" fontWeight="bold">⚠️ Action irréversible</Typography>
          <Typography variant="body2">
            Les données personnelles de {player?.username ? `"${player.username}"` : 'ce joueur'} seront
            anonymisées via BLAKE3 après la période de grâce de 30 jours.
          </Typography>
        </Alert>
        <TextField
          fullWidth label="Motif" placeholder="ex: demande explicite du joueur, obligation légale..."
          value={reason} onChange={(e) => setReason(e.target.value)}
          multiline rows={2} sx={{ mb: 2 }} required
        />
        <FormControlLabel
          control={<Switch checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} color="error" />}
          label={<Typography variant="body2">Je confirme avoir pris connaissance des implications légales</Typography>}
        />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={handleClose} variant="outlined">Annuler</Button>
        <Button
          variant="contained" color="error"
          disabled={!reason.trim() || !confirmed || isPending}
          startIcon={isPending ? <CircularProgress size={16} /> : <GdprEraseIcon />}
          onClick={() => { onConfirm(reason); handleClose(); }}
          sx={{ background: 'hsl(0,80%,45%)', '&:hover': { background: 'hsl(0,80%,38%)' } }}
        >
          {isPending ? 'Traitement...' : 'Confirmer l\'Effacement'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

// ── End GDPR Erasure Dialog ───────────────────────────

// ── Modération : Apparence (lecture seule + reset) ─────
// Vue debug/modération : les valeurs sont des indices bruts de palette
// (skin/hair/eye) et de styles — pas un rendu 3D. Suffisant pour vérifier
// qu'une apparence n'est pas utilisée à des fins de harcèlement/contournement
// de modération, sans avoir à reproduire tout le pipeline de rendu client
// dans le WebAdmin (hors de portée de cet item de plan).
interface AppearanceDialogProps {
  open: boolean;
  onClose: () => void;
  player: Player | null;
  onReset: () => void;
  isResetPending: boolean;
}

const AppearanceDialog: React.FC<AppearanceDialogProps> = ({ open, onClose, player, onReset, isResetPending }) => {
  const { data: appearance, isLoading, isError } = useQuery({
    queryKey: ['playerAppearance', player?.id],
    queryFn: () => apiService.getPlayerAppearance(player!.id),
    enabled: open && player !== null,
  });

  const [confirmReset, setConfirmReset] = React.useState(false);
  const handleClose = () => { setConfirmReset(false); onClose(); };

  const rows: [string, number | undefined][] = appearance ? [
    ['Palette peau', appearance.skin_palette_id], ['Teinte peau', appearance.skin_color_idx],
    ['Palette cheveux', appearance.hair_palette_id], ['Teinte cheveux', appearance.hair_color_idx],
    ['Style cheveux', appearance.hair_style_id],
    ['Palette yeux', appearance.eye_palette_id], ['Teinte yeux', appearance.eye_color_idx],
    ['Style pilosité faciale', appearance.facial_hair_style_id], ['Teinte pilosité faciale', appearance.facial_hair_color_idx],
    ['Style attache (cornes/ailes/queue)', appearance.attachment_style_id],
    ['Décalque tatouage', appearance.tattoo_decal_id], ['Décalque cicatrice', appearance.scar_decal_id],
  ] : [];

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="xs" fullWidth
      PaperProps={{ sx: { background: 'hsl(240,10%,8%)', border: '1px solid hsl(220,15%,25%)', borderRadius: 3 } }}
    >
      <DialogTitle>Apparence — {player?.username} (lecture seule)</DialogTitle>
      <DialogContent>
        {isLoading && <Box display="flex" justifyContent="center" py={3}><CircularProgress size={24} /></Box>}
        {isError && <Alert severity="warning">Aucun personnage trouvé pour ce joueur.</Alert>}
        {appearance && (
          <>
            {appearance.no_data && (
              <Alert severity="info" sx={{ mb: 2 }}>
                Aucune apparence personnalisée enregistrée — valeurs par défaut affichées.
              </Alert>
            )}
            <Typography variant="caption" color="text.secondary">Personnage #{appearance.character_id}</Typography>
            <Divider sx={{ my: 1 }} />
            {rows.map(([label, value]) => (
              <Box key={label} display="flex" justifyContent="space-between" py={0.4}>
                <Typography variant="body2" color="text.secondary">{label}</Typography>
                <Typography variant="body2" fontFamily="monospace">{value}</Typography>
              </Box>
            ))}
            <Divider sx={{ my: 2 }} />
            <FormControlLabel
              control={<Checkbox checked={confirmReset} onChange={(e) => setConfirmReset(e.target.checked)} />}
              label={<Typography variant="body2">Réinitialiser vers l'apparence par défaut</Typography>}
            />
          </>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={handleClose} variant="outlined">Fermer</Button>
        <Button
          variant="contained" color="warning"
          disabled={!appearance || !confirmReset || isResetPending}
          startIcon={isResetPending ? <CircularProgress size={16} /> : undefined}
          onClick={() => { onReset(); handleClose(); }}
        >
          {isResetPending ? 'Réinitialisation...' : 'Réinitialiser'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

// ── End Appearance Dialog ──────────────────────────────

interface BanMuteDialogProps {
  open: boolean
  onClose: () => void
  player: Player | Player[] | null
  action: 'ban' | 'mute' | 'kick'
  onConfirm: (reason: string, duration?: number, isGlobal?: boolean) => void
}

const BanMuteDialog: React.FC<BanMuteDialogProps> = ({
  open,
  onClose,
  player,
  action,
  onConfirm
}) => {
  const [reason, setReason] = useState('')
  const [duration, setDuration] = useState<number>(60) // minutes
  const [isGlobal, setIsGlobal] = useState(false)

  const handleConfirm = () => {
    if (!reason.trim()) return
    onConfirm(reason, duration, isGlobal)
    setReason('')
    setDuration(60)
    setIsGlobal(false)
    onClose()
  }

  const playerName = Array.isArray(player) 
    ? `${player.length} joueurs sélectionnés`
    : `le joueur ${player?.username}`;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>
        {action === 'ban' ? 'Bannir' : action === 'mute' ? 'Muter' : 'Expulser'} {playerName}
      </DialogTitle>
      <DialogContent>
        <Box sx={{ pt: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <TextField
            fullWidth
            label="Raison"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
            multiline
            rows={3}
            placeholder={`Raison du ${action === 'ban' ? 'bannissement' : action === 'mute' ? 'mute' : 'kick'}...`}
          />
          {action !== 'kick' && (
            <TextField
                fullWidth
                label="Durée (minutes)"
                type="number"
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                InputProps={{
                endAdornment: <InputAdornment position="end">min</InputAdornment>,
                }}
                helperText={action === 'ban' ? '0 = permanent' : '0 = permanent'}
            />
          )}
          {action === 'ban' && (
            <FormControlLabel
              control={
                <Checkbox 
                  checked={isGlobal} 
                  onChange={(e) => setIsGlobal(e.target.checked)} 
                  color="error"
                />
              }
              label={
                <Typography variant="body2" fontWeight="bold" color="error">
                  Bannissement Global (Tous les Royaumes)
                </Typography>
              }
            />
          )}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Annuler</Button>
        <Button
          onClick={handleConfirm}
          variant="contained"
          color={action === 'ban' ? 'error' : action === 'mute' ? 'warning' : 'primary'}
          disabled={!reason.trim()}
        >
          Confirmer
        </Button>
      </DialogActions>
    </Dialog>
  )
}

const VIP_LEVELS = [
  { id: 'none', label: 'Standard', color: 'default' },
  { id: 'silver', label: 'Argent', color: 'info' },
  { id: 'gold', label: 'Or', color: 'warning' },
  { id: 'platinum', label: 'Platine', color: 'secondary' },
  { id: 'influencer', label: 'Influenceur', color: 'primary' },
] as const;

const PlayerManagement: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedPlayers, setSelectedPlayers] = useState<number[]>([])
  const [dialogOpen, setDialogOpen] = useState(false)
  const [dialogAction, setDialogAction] = useState<'ban' | 'mute' | 'kick'>('ban')
  const [activeTab, setActiveTab] = useState(0)
  const [showFilters, setShowFilters] = useState(false)
  const [filters, setFilters] = useState({
    minLevel: 1,
    maxLevel: 100,
    faction: 'all'
  })

  const [selectedSinglePlayer, setSelectedSinglePlayer] = useState<Player | null>(null)

  const { enqueueSnackbar } = useSnackbar()
  const queryClient = useQueryClient()

  // Fetch players with new API format
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['players', activeTab, searchTerm],
    queryFn: () => apiService.getPlayers({
      search: searchTerm,
      status: activeTab === 1 ? 'online' : activeTab === 2 ? 'banned' : activeTab === 3 ? 'muted' : undefined
    }),
    refetchInterval: 30000,
  })

  const players = data?.players || []
  const totalCount = data?.total || 0

  // Mutations
  const banMutation = useMutation({
    mutationFn: ({ playerId, reason, duration, isGlobal }: { playerId: number; reason: string; duration?: number; isGlobal?: boolean }) =>
      apiService.banPlayer(playerId, reason, duration, isGlobal),
    onSuccess: () => {
      enqueueSnackbar('Action effectuée avec succès', { variant: 'success' })
      queryClient.invalidateQueries({ queryKey: ['players'] })
    },
    onError: () => enqueueSnackbar('Erreur lors de l\'action', { variant: 'error' })
  })

  const [gdprDialogPlayer, setGdprDialogPlayer] = React.useState<Player | null>(null);
  const [appearanceDialogPlayer, setAppearanceDialogPlayer] = React.useState<Player | null>(null);

  const resetAppearanceMutation = useMutation({
    mutationFn: (playerId: number) => apiService.resetPlayerAppearance(playerId),
    onSuccess: (_, playerId) => {
      enqueueSnackbar(`Apparence réinitialisée pour le joueur #${playerId}`, { variant: 'success' });
      queryClient.invalidateQueries({ queryKey: ['playerAppearance', playerId] });
    },
    onError: () => enqueueSnackbar('Échec de la réinitialisation de l\'apparence', { variant: 'error' }),
  });

  const gdprErasureMutation = useMutation({
    mutationFn: async ({ playerId, reason }: { playerId: number; reason: string }) => {
      const res = await serverFetch(`${BASE_URL}/gdpr/request_deletion`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionStorage.getItem('auth_token') || localStorage.getItem('auth_token') || ''}`,
        },
        body: JSON.stringify({ user_id: playerId, reason, confirmation_text: 'CONFIRM_DELETE' }),
      });
      if (!res.ok) throw new Error('GDPR deletion request failed');
      return res.json();
    },
    onSuccess: (_, vars) => {
      enqueueSnackbar(`Demande d'effacement enregistrée pour le joueur #${vars.playerId} (période de grâce 30j)`, { variant: 'success' });
      queryClient.invalidateQueries({ queryKey: ['players'] });
    },
    onError: () => {
      enqueueSnackbar('Erreur lors de la demande d\'effacement RGPD', { variant: 'error' });
    },
  });

  const batchActionMutation = useMutation({
    mutationFn: async ({ playerIds, action, reason }: { playerIds: number[], action: string, reason: string }) => {
        return Promise.all(playerIds.map(id => {
            if (action === 'ban') return apiService.banPlayer(id, reason);
            if (action === 'kick') return apiService.kickPlayer(id, reason);
            if (action === 'mute') return apiService.mutePlayer(id, reason);
            return Promise.resolve();
        }));
    },
    onSuccess: () => {
        enqueueSnackbar(`${selectedPlayers.length} joueurs traités avec succès`, { variant: 'success' });
        setSelectedPlayers([]);
        queryClient.invalidateQueries({ queryKey: ['players'] });
    }
  });

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedPlayers(players.map(p => p.id))
    } else {
      setSelectedPlayers([])
    }
  }

  const handleSelectOne = (playerId: number) => {
    if (selectedPlayers.includes(playerId)) {
      setSelectedPlayers(selectedPlayers.filter(id => id !== playerId))
    } else {
      setSelectedPlayers([...selectedPlayers, playerId])
    }
  }

  const handleBatchAction = (action: 'ban' | 'mute' | 'kick') => {
    setDialogAction(action)
    setDialogOpen(true)
  }

  const handleActionConfirm = (reason: string, duration?: number, isGlobal?: boolean) => {
    if (selectedPlayers.length > 1) {
        batchActionMutation.mutate({ playerIds: selectedPlayers, action: dialogAction, reason });
    } else if (selectedSinglePlayer) {
        if (dialogAction === 'ban') banMutation.mutate({ playerId: selectedSinglePlayer.id, reason, duration, isGlobal });
        else if (dialogAction === 'mute') banMutation.mutate({ playerId: selectedSinglePlayer.id, reason, duration }); 
        else apiService.kickPlayer(selectedSinglePlayer.id, reason).then(() => queryClient.invalidateQueries({ queryKey: ['players'] }));
    }
  }

  const exportToCSV = () => {
    const headers = ['ID', 'Username', 'Level', 'Status', 'Last Seen'];
    const rows = players.map(p => [p.id, p.username, p.level, p.is_online ? 'Online' : 'Offline', p.last_seen || 'Never']);
    const csvContent = "data:text/csv;charset=utf-8," + [headers, ...rows].map(e => e.join(",")).join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `players_export_${new Date().toISOString()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    enqueueSnackbar('Export CSV généré', { variant: 'info' });
  };

  const getVipChip = (status?: string) => {
      if (!status || status === 'none') return null
      const level = VIP_LEVELS.find(l => l.id === status)
      return (
          <Chip 
              icon={status === 'influencer' ? <InfluencerIcon /> : <VipIcon />}
              label={level?.label || status} 
              size="small" 
              color={level?.color || 'primary'}
              variant="outlined"
              sx={{ fontWeight: 'bold' }}
          />
      )
  }

  if (error) return <Alert severity="error">Erreur: {error.message}</Alert>;

  return (
    <Box className="page-transition">
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Box>
          <Typography variant="h4" fontWeight="bold" className="gradient-text">
            Gestion des Joueurs
          </Typography>
          <Typography variant="body2" color="text.secondary">
            CRUD Administratif & Contrôle de Population
          </Typography>
        </Box>
        <Box display="flex" gap={1}>
          <Button variant="outlined" startIcon={<ExportIcon />} onClick={exportToCSV}>Export CSV</Button>
          <Button variant="contained" startIcon={<RefreshIcon />} onClick={() => refetch()}>Actualiser</Button>
        </Box>
      </Box>

      {/* Tabs & Multi-Action Toolbar */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, borderBottom: 1, borderColor: 'divider' }}>
        <Tabs value={activeTab} onChange={(_, v) => setActiveTab(v)}>
          <Tab label={`Tous (${totalCount})`} />
          <Tab label="En Ligne" />
          <Tab label="Bannis" />
          <Tab label="Mutés" />
        </Tabs>
        
        {selectedPlayers.length > 0 && (
          <Paper elevation={4} sx={{ p: 1, px: 2, mb: 1, borderRadius: 2, bgcolor: 'primary.main', color: 'white', display: 'flex', alignItems: 'center', gap: 2 }}>
            <Typography variant="body2" fontWeight="bold">{selectedPlayers.length} sélectionnés</Typography>
            <Divider orientation="vertical" flexItem sx={{ bgcolor: 'rgba(255,255,255,0.2)' }} />
            <Box display="flex" gap={1}>
                <IconButton size="small" sx={{ color: 'white' }} onClick={() => handleBatchAction('kick')}><KickIcon /></IconButton>
                <IconButton size="small" sx={{ color: 'white' }} onClick={() => handleBatchAction('mute')}><MuteIcon /></IconButton>
                <IconButton size="small" sx={{ color: 'white' }} onClick={() => handleBatchAction('ban')}><BanIcon /></IconButton>
            </Box>
          </Paper>
        )}
      </Box>

      {/* Filters Area */}
      <Card className="premium-card" sx={{ mb: 3 }}>
        <CardContent>
          <Box display="flex" gap={2} mb={showFilters ? 2 : 0}>
            <TextField
              fullWidth
              placeholder="Rechercher par Nom, ID ou Email..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              InputProps={{
                startAdornment: <SearchIcon sx={{ mr: 1, opacity: 0.5 }} />,
                sx: { borderRadius: 3 }
              }}
              size="small"
            />
            <Button 
                variant="outlined" 
                startIcon={<FilterIcon />} 
                onClick={() => setShowFilters(!showFilters)}
                color={showFilters ? "primary" : "inherit"}
            >
                Filtres
            </Button>
          </Box>
          
          <Collapse in={showFilters}>
            <Grid container spacing={3} sx={{ mt: 1 }}>
              <Grid size={{ xs: 12, md: 4 }}>
                <Typography variant="caption" color="text.secondary">Tranche de Niveau</Typography>
                <Box display="flex" gap={2} mt={1}>
                    <TextField label="Min" type="number" size="small" value={filters.minLevel} onChange={(e) => setFilters({...filters, minLevel: parseInt(e.target.value)})} />
                    <TextField label="Max" type="number" size="small" value={filters.maxLevel} onChange={(e) => setFilters({...filters, maxLevel: parseInt(e.target.value)})} />
                </Box>
              </Grid>
              <Grid size={{ xs: 12, md: 4 }}>
                <FormControl fullWidth size="small">
                    <InputLabel>Faction</InputLabel>
                    <Select label="Faction" value={filters.faction} onChange={(e) => setFilters({...filters, faction: e.target.value})}>
                        <MenuItem value="all">Toutes</MenuItem>
                        <MenuItem value="order">Ordre</MenuItem>
                        <MenuItem value="chaos">Chaos</MenuItem>
                    </Select>
                </FormControl>
              </Grid>
            </Grid>
          </Collapse>
        </CardContent>
      </Card>

      {/* Main Table */}
      <TableContainer component={Paper} className="premium-card" sx={{ borderRadius: 4 }}>
        <Table>
          <TableHead sx={{ bgcolor: 'rgba(255,255,255,0.02)' }}>
            <TableRow>
              <TableCell padding="checkbox">
                <Checkbox 
                  indeterminate={selectedPlayers.length > 0 && selectedPlayers.length < players.length}
                  checked={players.length > 0 && selectedPlayers.length === players.length}
                  onChange={handleSelectAll}
                />
              </TableCell>
              <TableCell>Joueur</TableCell>
              <TableCell>Statut VIP</TableCell>
              <TableCell>Niveau</TableCell>
              <TableCell>Statut</TableCell>
              <TableCell>Dernière Vue</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {isLoading ? (
                <TableRow><TableCell colSpan={7} align="center" sx={{ py: 10 }}><CircularProgress /></TableCell></TableRow>
            ) : players.length === 0 ? (
                <TableRow><TableCell colSpan={7} align="center" sx={{ py: 10 }}>Aucun joueur trouvé</TableCell></TableRow>
            ) : players.map((player) => (
              <TableRow key={player.id} hover selected={selectedPlayers.includes(player.id)}>
                <TableCell padding="checkbox">
                  <Checkbox checked={selectedPlayers.includes(player.id)} onChange={() => handleSelectOne(player.id)} />
                </TableCell>
                <TableCell>
                  <Box display="flex" alignItems="center" gap={1.5}>
                    <Avatar sx={{ width: 32, height: 32, bgcolor: 'primary.main', fontSize: '0.8rem' }}>{player.username[0]}</Avatar>
                    <Box>
                        <Typography variant="body2" fontWeight="bold">{player.username}</Typography>
                        <Typography variant="caption" color="text.secondary">ID: {player.id}</Typography>
                    </Box>
                  </Box>
                </TableCell>
                <TableCell>{getVipChip(player.vip_status)}</TableCell>
                <TableCell><Chip label={`Lvl ${player.level}`} size="small" variant="outlined" /></TableCell>
                <TableCell>
                  <Chip 
                    label={player.is_online ? 'LIVE' : 'OFFLINE'} 
                    size="small" 
                    color={player.is_online ? 'success' : 'default'}
                    sx={{ fontSize: '0.65rem', height: 20 }}
                  />
                </TableCell>
                <TableCell>
                    <Typography variant="caption" color="text.secondary">
                        {player.last_seen ? new Date(player.last_seen).toLocaleDateString() : 'Jamais'}
                    </Typography>
                </TableCell>
                <TableCell align="right">
                  <Box display="flex" gap={0.5} justifyContent="flex-end">
                    <Tooltip title="Investigation Timeline"><IconButton size="small" color="primary"><TimelineIcon sx={{ fontSize: 18 }} /></IconButton></Tooltip>
                    <Tooltip title="Téléportation"><IconButton size="small" color="warning"><TpIcon sx={{ fontSize: 18 }} /></IconButton></Tooltip>
                    <Tooltip title="Sanctions"><IconButton size="small" color="error" onClick={() => { setSelectedSinglePlayer(player); setDialogAction('ban'); setDialogOpen(true); }}><BanIcon sx={{ fontSize: 18 }} /></IconButton></Tooltip>
                    <Tooltip title="Apparence (modération)"><IconButton size="small" onClick={() => setAppearanceDialogPlayer(player)}><AppearanceIcon sx={{ fontSize: 18 }} /></IconButton></Tooltip>
                    <Tooltip title="Droit à l'Effacement (RGPD)">
                      <IconButton
                        size="small"
                        id={`gdpr-erase-btn-${player.id}`}
                        onClick={() => setGdprDialogPlayer(player)}
                        sx={{ color: 'hsl(0,70%,60%)', '&:hover': { background: 'hsl(0,70%,15%)' } }}
                      >
                        <GdprEraseIcon sx={{ fontSize: 18 }} />
                      </IconButton>
                    </Tooltip>
                  </Box>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      <BanMuteDialog 
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        player={selectedPlayers.length > 1 ? players.filter(p => selectedPlayers.includes(p.id)) : selectedSinglePlayer}
        action={dialogAction}
        onConfirm={handleActionConfirm}
      />

      {/* GDPR Erasure Dialog */}
      <GdprErasureDialog
        open={gdprDialogPlayer !== null}
        onClose={() => setGdprDialogPlayer(null)}
        player={gdprDialogPlayer}
        onConfirm={(reason) => {
          if (gdprDialogPlayer) {
            gdprErasureMutation.mutate({ playerId: gdprDialogPlayer.id, reason });
          }
        }}
        isPending={gdprErasureMutation.isPending}
      />

      {/* Appearance Moderation Dialog */}
      <AppearanceDialog
        open={appearanceDialogPlayer !== null}
        onClose={() => setAppearanceDialogPlayer(null)}
        player={appearanceDialogPlayer}
        onReset={() => {
          if (appearanceDialogPlayer) resetAppearanceMutation.mutate(appearanceDialogPlayer.id);
        }}
        isResetPending={resetAppearanceMutation.isPending}
      />
    </Box>
  );
};

export default PlayerManagement;
