import React from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Grid,
  Stack,
  Typography,
} from '@mui/material';
import {
  DeleteForever as EraseIcon,
  Download as ExportIcon,
  Person as PersonIcon,
  PrivacyTip as PrivacyIcon,
} from '@mui/icons-material';

interface GdprDashboardProps {
  playerId?: number;
  playerName?: string;
}

const GdprDashboard: React.FC<GdprDashboardProps> = ({ playerId, playerName }) => {
  const subjectLabel = playerId
    ? playerName ?? `Joueur #${playerId}`
    : 'Aucune personne sélectionnée';

  return (
    <Box sx={{ p: 0 }} className="page-transition">
      <Box display="flex" justifyContent="space-between" alignItems="center" gap={2} mb={3}>
        <Box>
          <Typography variant="h5" fontWeight={700} className="gradient-text" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <PrivacyIcon color="primary" /> Données personnelles & RGPD
          </Typography>
          <Typography variant="body2" color="text.secondary" mt={0.5}>
            État des capacités techniques de cette instance, sans certification juridique implicite.
          </Typography>
        </Box>
        <Chip label="NON VÉRIFIÉ" color="warning" size="small" variant="outlined" />
      </Box>

      <Alert severity="warning" sx={{ mb: 3 }}>
        Ce module ne certifie pas la conformité RGPD. Aucun registre de preuves, rapport d'audit juridique ou workflow d'effacement de bout en bout n'est actuellement relié à cette vue.
      </Alert>

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 4 }}>
          <Card className="premium-card" sx={{ height: '100%' }}>
            <CardContent>
              <Typography variant="overline" color="text.secondary">Sujet concerné</Typography>
              <Box display="flex" alignItems="center" gap={1} mt={1}>
                <PersonIcon color={playerId ? 'primary' : 'disabled'} />
                <Typography fontWeight={700}>{subjectLabel}</Typography>
              </Box>
              <Typography variant="body2" color="text.secondary" mt={1.5}>
                {playerId
                  ? 'Le contexte est explicite, mais les opérations restent bloquées jusqu’à validation du workflow complet.'
                  : 'Sélectionnez explicitement une personne depuis sa fiche avant toute opération sur ses données.'}
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, md: 4 }}>
          <Card className="premium-card" sx={{ height: '100%' }}>
            <CardContent>
              <Typography variant="overline" color="text.secondary">Consentements</Typography>
              <Typography variant="h6" mt={1}>Indisponibles</Typography>
              <Typography variant="body2" color="text.secondary" mt={1.5}>
                Aucun état n’est déduit lorsque le registre de consentement ne répond pas. L’absence de données n’est jamais assimilée à un refus ou à un accord.
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, md: 4 }}>
          <Card className="premium-card" sx={{ height: '100%' }}>
            <CardContent>
              <Typography variant="overline" color="text.secondary">Rétention & purge</Typography>
              <Typography variant="h6" mt={1}>Exécution non reliée</Typography>
              <Typography variant="body2" color="text.secondary" mt={1.5}>
                Aucun délai, volume supprimé ou compte anonymisé n’est affiché sans lecture durable et résultat d’exécution audité.
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12 }}>
          <Card className="premium-card">
            <CardContent>
              <Typography variant="h6">Actions sur les données</Typography>
              <Typography variant="body2" color="text.secondary" mt={1} mb={2}>
                Les exports et effacements sont désactivés tant que l’autorisation, le sujet, le stockage, l’audit et la propagation aux snapshots ne sont pas prouvés de bout en bout.
              </Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <Button disabled variant="outlined" startIcon={<ExportIcon />}>
                  Export indisponible
                </Button>
                <Button disabled variant="outlined" color="error" startIcon={<EraseIcon />}>
                  Effacement indisponible
                </Button>
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
};

export default GdprDashboard;
