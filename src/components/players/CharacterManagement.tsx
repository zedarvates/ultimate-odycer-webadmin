import React, { useState } from 'react';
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
  TextField,
  Grid,
  Alert,
  CircularProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
} from '@mui/material';
import {
  Face as FaceIcon,
  Restore as ResetIcon,
  Search as SearchIcon,
  Settings as ConfigIcon,
} from '@mui/icons-material';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import { apiService } from '../../services/api';
import { getErrorMessage } from '../../utils/errors';

const CharacterManagement: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [selectedPlayerId, setSelectedPlayerId] = useState<number | null>(null);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const { enqueueSnackbar } = useSnackbar();
  const queryClient = useQueryClient();

  const {
    data: playersData,
    isLoading: playersLoading,
    isError: playersError,
  } = useQuery({
    queryKey: ['characterManagementPlayers', activeSearch],
    queryFn: () => apiService.getPlayers({ search: activeSearch || undefined, limit: 50 }),
  });

  const players = playersData?.players ?? [];
  const selectedPlayer = players.find((p) => p.id === selectedPlayerId);

  const {
    data: appearance,
    isLoading: appearanceLoading,
    isError: appearanceError,
  } = useQuery({
    queryKey: ['playerAppearance', selectedPlayerId],
    queryFn: () => apiService.getPlayerAppearance(selectedPlayerId!),
    enabled: !!selectedPlayerId,
  });

  const resetMutation = useMutation({
    mutationFn: (playerId: number) => apiService.resetPlayerAppearance(playerId),
    onSuccess: () => {
      enqueueSnackbar(`Apparence de ${selectedPlayer?.username ?? selectedPlayerId} réinitialisée avec succès`, { variant: 'success' });
      setResetDialogOpen(false);
      setTwoFactorCode('');
      queryClient.invalidateQueries({ queryKey: ['playerAppearance', selectedPlayerId] });
    },
    onError: (error: unknown) => {
      enqueueSnackbar(getErrorMessage(error, "Échec de la réinitialisation de l'apparence"), { variant: 'error' });
    },
  });

  const handleConfirmReset = () => {
    if (!selectedPlayerId) return;
    if (!twoFactorCode || twoFactorCode.trim().length !== 6) {
      enqueueSnackbar('Code 2FA invalide. Le code doit comporter 6 chiffres.', { variant: 'error' });
      return;
    }
    resetMutation.mutate(selectedPlayerId);
  };

  return (
    <Box sx={{ p: 4 }} className="page-transition">
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Box>
          <Typography variant="h4" fontWeight="bold" className="gradient-text">
            Gestion des Personnages & Apparences
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Recherche joueur, inspection de l'apparence persistée et réinitialisation modérée.
          </Typography>
        </Box>
        <Chip
          icon={<FaceIcon />}
          label="MODÉRATION VISUELLE"
          color="info"
          variant="filled"
          sx={{ fontWeight: 'bold' }}
        />
      </Box>

      <Grid container spacing={3}>
        {/* Players List */}
        <Grid size={{ xs: 12, md: 7 }}>
          <Card className="premium-card">
            <CardContent>
              <Box display="flex" gap={1} mb={3}>
                <TextField
                  fullWidth
                  label="Rechercher un joueur"
                  placeholder="Ex: AetherKnight"
                  size="small"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && setActiveSearch(searchTerm)}
                />
                <Button variant="contained" onClick={() => setActiveSearch(searchTerm)}>
                  <SearchIcon />
                </Button>
              </Box>

              {playersError && (
                <Alert severity="error" sx={{ mb: 2 }}>
                  Liste des joueurs indisponible : le serveur n'a pas répondu.
                </Alert>
              )}

              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ color: 'text.secondary' }}>ID</TableCell>
                      <TableCell sx={{ color: 'text.secondary' }}>Nom</TableCell>
                      <TableCell sx={{ color: 'text.secondary' }}>Classe</TableCell>
                      <TableCell sx={{ color: 'text.secondary' }}>Niveau</TableCell>
                      <TableCell sx={{ color: 'text.secondary' }}>Statut</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {players.map((p) => (
                      <TableRow
                        key={p.id}
                        hover
                        onClick={() => setSelectedPlayerId(p.id)}
                        sx={{
                          cursor: 'pointer',
                          bgcolor: selectedPlayerId === p.id ? 'rgba(255,255,255,0.03)' : 'transparent',
                        }}
                      >
                        <TableCell>{p.id}</TableCell>
                        <TableCell>
                          <Typography variant="body2" fontWeight="bold">
                            {p.username}
                          </Typography>
                        </TableCell>
                        <TableCell>{p.class || '—'}</TableCell>
                        <TableCell>{p.level}</TableCell>
                        <TableCell>
                          <Chip
                            label={p.is_online ? 'En ligne' : 'Hors ligne'}
                            size="small"
                            color={p.is_online ? 'success' : 'default'}
                            sx={{ fontSize: '0.65rem' }}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                    {!playersLoading && !playersError && players.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={5} align="center">
                          <Typography variant="body2" color="text.secondary" sx={{ py: 3 }}>
                            Aucun joueur trouvé.
                          </Typography>
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
            </CardContent>
          </Card>
        </Grid>

        {/* Character Detail & Moderation controls */}
        {selectedPlayerId && (
          <Grid size={{ xs: 12, md: 5 }}>
            <Card className="premium-card">
              <CardContent>
                <Box display="flex" alignItems="center" gap={1.5} mb={2.5}>
                  <ConfigIcon color="primary" />
                  <Typography variant="h6" fontWeight="bold">
                    Apparence de {selectedPlayer?.username ?? `#${selectedPlayerId}`}
                  </Typography>
                </Box>

                {appearanceLoading && (
                  <Box display="flex" justifyContent="center" py={4}>
                    <CircularProgress size={28} />
                  </Box>
                )}

                {appearanceError && (
                  <Alert severity="error" sx={{ mb: 2 }}>
                    Apparence indisponible : le serveur n'a pas répondu.
                  </Alert>
                )}

                {!appearanceLoading && !appearanceError && appearance?.no_data && (
                  <Alert severity="info" sx={{ mb: 2 }}>
                    Aucune apparence enregistrée pour ce personnage (jamais personnalisée).
                  </Alert>
                )}

                {!appearanceLoading && !appearanceError && appearance && !appearance.no_data && (
                  <Grid container spacing={2} mb={3}>
                    <Grid size={{ xs: 6 }}>
                      <Typography variant="caption" color="text.secondary">Skin (palette / couleur)</Typography>
                      <Typography variant="body2">{appearance.skin_palette_id} / {appearance.skin_color_idx}</Typography>
                    </Grid>
                    <Grid size={{ xs: 6 }}>
                      <Typography variant="caption" color="text.secondary">Coiffure (style / couleur)</Typography>
                      <Typography variant="body2">{appearance.hair_style_id} / {appearance.hair_color_idx}</Typography>
                    </Grid>
                    <Grid size={{ xs: 6 }}>
                      <Typography variant="caption" color="text.secondary">Yeux (palette / couleur)</Typography>
                      <Typography variant="body2">{appearance.eye_palette_id} / {appearance.eye_color_idx}</Typography>
                    </Grid>
                    <Grid size={{ xs: 6 }}>
                      <Typography variant="caption" color="text.secondary">Pilosité faciale</Typography>
                      <Typography variant="body2">{appearance.facial_hair_style_id} / {appearance.facial_hair_color_idx}</Typography>
                    </Grid>
                    <Grid size={{ xs: 6 }}>
                      <Typography variant="caption" color="text.secondary">Tatouage</Typography>
                      <Typography variant="body2">{appearance.tattoo_decal_id > 0 ? `#${appearance.tattoo_decal_id}` : 'Aucun'}</Typography>
                    </Grid>
                    <Grid size={{ xs: 6 }}>
                      <Typography variant="caption" color="text.secondary">Cicatrice</Typography>
                      <Typography variant="body2">{appearance.scar_decal_id > 0 ? `#${appearance.scar_decal_id}` : 'Aucune'}</Typography>
                    </Grid>
                  </Grid>
                )}

                <Button
                  variant="contained"
                  color="warning"
                  fullWidth
                  startIcon={<ResetIcon />}
                  onClick={() => setResetDialogOpen(true)}
                  disabled={appearanceLoading || resetMutation.isPending}
                >
                  Réinitialiser l'Apparence
                </Button>

                <Alert severity="info" variant="outlined" sx={{ mt: 3, borderStyle: 'dashed' }}>
                  Historique des personnalisations indisponible : aucune API d'audit dédiée à l'apparence n'est
                  exposée pour l'instant côté serveur.
                </Alert>
              </CardContent>
            </Card>
          </Grid>
        )}
      </Grid>

      {/* 2FA confirmation for the destructive appearance reset */}
      <Dialog open={resetDialogOpen} onClose={() => setResetDialogOpen(false)}>
        <DialogTitle sx={{ fontWeight: 'bold' }}>Confirmer la réinitialisation</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>
            Cette action réinitialise définitivement l'apparence de "{selectedPlayer?.username ?? selectedPlayerId}"
            à ses valeurs par défaut. Saisissez votre code 2FA à 6 chiffres pour confirmer.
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
          <Button onClick={() => { setResetDialogOpen(false); setTwoFactorCode(''); }} variant="outlined">
            Annuler
          </Button>
          <Button
            onClick={handleConfirmReset}
            color="warning"
            variant="contained"
            disabled={twoFactorCode.length !== 6 || resetMutation.isPending}
          >
            {resetMutation.isPending ? <CircularProgress size={20} /> : 'Confirmer'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default CharacterManagement;
