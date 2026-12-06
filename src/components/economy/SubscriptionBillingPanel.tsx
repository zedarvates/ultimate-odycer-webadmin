import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';

import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Paper,
  Snackbar,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export type Offer = {
  price_id: string;
  label: string;
  gems_per_invoice: number;
  enabled: boolean;
};

export type Subscription = {
  player_id: number;
  price_id: string;
  status: string;
  paid_through: number;
  cancel_at_period_end: boolean;
  last_invoice_id: string | null;
};

export type BillingData = {
  offers: Offer[];
  subscriptions: Subscription[];
};

export type SubscriptionBillingPanelProps = {
  load: () => Promise<BillingData>;
  save: (offer: Offer) => Promise<void>;
};

type ChipColor = 'default' | 'primary' | 'secondary' | 'error' | 'info' | 'success' | 'warning';

type SnackbarState = {
  message: string;
  severity: 'success' | 'error';
};

type OfferDialogState = {
  editing: Offer | null;
} | null;

const BILLING_QUERY_KEY = ['webadmin', 'subscription-billing'];

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return 'Une erreur est survenue.';
}

function statusColor(status: string): ChipColor {
  switch (status.toLowerCase()) {
    case 'active':
    case 'trialing':
      return 'success';
    case 'past_due':
    case 'unpaid':
    case 'incomplete':
      return 'error';
    case 'canceled':
    case 'cancelled':
    case 'paused':
      return 'warning';
    default:
      return 'default';
  }
}

function formatPaidThrough(value: number): string {
  if (!Number.isFinite(value) || value <= 0) {
    return '—';
  }
  const milliseconds = value < 1e12 ? value * 1000 : value;
  const date = new Date(milliseconds);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

type RenewalInfo = { label: string; color: 'success' | 'warning' | 'default' };

function renewalInfo(subscription: Subscription): RenewalInfo {
  const status = subscription.status.toLowerCase();
  if (status === 'canceled' || status === 'cancelled') {
    return { label: 'Résilié', color: 'default' };
  }
  if (subscription.cancel_at_period_end) {
    return { label: 'Annulation à échéance', color: 'warning' };
  }
  return { label: 'Renouvellement actif', color: 'success' };
}

type OfferFormDialogProps = {
  open: boolean;
  editing: Offer | null;
  saving: boolean;
  onClose: () => void;
  onSubmit: (offer: Offer) => void;
};

function OfferFormDialog({ open, editing, saving, onClose, onSubmit }: OfferFormDialogProps) {
  const isEdit = editing !== null;

  const [priceId, setPriceId] = useState('');
  const [label, setLabel] = useState('');
  const [gems, setGems] = useState('');
  const [enabled, setEnabled] = useState(true);

  useEffect(() => {
    if (!open) {
      return;
    }
    setPriceId(editing?.price_id ?? '');
    setLabel(editing?.label ?? '');
    setGems(editing ? String(editing.gems_per_invoice) : '');
    setEnabled(editing?.enabled ?? true);
  }, [open, editing]);

  const gemsValue = Number(gems);
  const gemsValid = Number.isInteger(gemsValue) && gemsValue >= 1 && gemsValue <= 1_000_000;
  const formValid =
    label.trim().length > 0 &&
    gemsValid &&
    (isEdit || priceId.trim().length > 0);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!formValid) {
      return;
    }
    onSubmit({
      price_id: editing?.price_id ?? priceId.trim(),
      label: label.trim(),
      gems_per_invoice: gemsValue,
      enabled,
    });
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{isEdit ? 'Modifier l’offre' : 'Nouvelle offre'}</DialogTitle>
      <Box component="form" onSubmit={handleSubmit} noValidate>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField
              label="Identifiant (price_id)"
              value={priceId}
              onChange={(event) => setPriceId(event.target.value)}
              disabled={isEdit}
              required
              fullWidth
              helperText={
                isEdit
                  ? 'L’identifiant ne peut pas être modifié.'
                  : 'Identifiant unique de l’offre.'
              }
            />
            <TextField
              label="Libellé"
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              required
              fullWidth
            />
            <TextField
              label="Gemmes par facture"
              type="number"
              value={gems}
              onChange={(event) => setGems(event.target.value)}
              required
              fullWidth
              slotProps={{ htmlInput: { min: 1, max: 1_000_000, step: 1 } }}
              error={gems.trim() !== '' && !gemsValid}
              helperText={
                gems.trim() !== '' && !gemsValid
                  ? 'Entrez un entier entre 1 et 1 000 000.'
                  : undefined
              }
            />
            <FormControlLabel
              control={
                <Switch
                  checked={enabled}
                  onChange={(event) => setEnabled(event.target.checked)}
                />
              }
              label="Activée"
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={saving}>
            Annuler
          </Button>
          <Button type="submit" variant="contained" disabled={saving || !formValid}>
            {saving ? 'Enregistrement…' : 'Enregistrer'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

/**
 * Panneau autonome de gestion des abonnements (WebAdmin).
 * Attend un QueryClientProvider TanStack Query dans l’arbre parent.
 */
export default function SubscriptionBillingPanel({
  load,
  save,
}: SubscriptionBillingPanelProps) {
  const queryClient = useQueryClient();

  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: BILLING_QUERY_KEY,
    queryFn: load,
  });

  const saveMutation = useMutation({
    mutationFn: save,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: BILLING_QUERY_KEY }),
  });

  const [dialog, setDialog] = useState<OfferDialogState>(null);
  const [snackbar, setSnackbar] = useState<SnackbarState | null>(null);

  const offers = data?.offers ?? [];
  const subscriptions = data?.subscriptions ?? [];

  const offerByPriceId = useMemo(() => {
    const byPriceId = new Map<string, Offer>();
    for (const offer of offers) {
      byPriceId.set(offer.price_id, offer);
    }
    return byPriceId;
  }, [offers]);

  const handleSave = async (offer: Offer, onSaved?: () => void) => {
    try {
      await saveMutation.mutateAsync(offer);
      setSnackbar({
        message: 'Offre « ' + offer.label + ' » enregistrée.',
        severity: 'success',
      });
      onSaved?.();
    } catch (saveError) {
      setSnackbar({ message: errorMessage(saveError), severity: 'error' });
    }
  };

  if (isLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
        <CircularProgress aria-label="Chargement des abonnements" />
      </Box>
    );
  }

  if (isError) {
    return (
      <Alert
        severity="error"
        action={
          <Button color="inherit" size="small" onClick={() => refetch()}>
            Réessayer
          </Button>
        }
      >
        Impossible de charger les données d’abonnement. {errorMessage(error)}
      </Alert>
    );
  }

  return (
    <Stack spacing={3}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={2}>
        <Typography variant="h6" component="h2">
          Gestion des abonnements
        </Typography>
        <Button onClick={() => refetch()} disabled={isFetching}>
          {isFetching ? 'Actualisation…' : 'Actualiser'}
        </Button>
      </Stack>

      <Typography variant="body2" color="text.secondary">
        Stripe crée les factures à chaque échéance. Activez les reçus de paiement et les e-mails de
        facturation dans le compte Stripe de cet exploitant.
      </Typography>

      <Stack spacing={1}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={2}>
          <Typography variant="subtitle1" component="h3" fontWeight={600}>
            Offres
          </Typography>
          <Button
            variant="contained"
            size="small"
            onClick={() => setDialog({ editing: null })}
            disabled={saveMutation.isPending}
          >
            Nouvelle offre
          </Button>
        </Stack>

        <TableContainer component={Paper} variant="outlined">
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Offre</TableCell>
                <TableCell>Identifiant</TableCell>
                <TableCell align="right">Gemmes / facture</TableCell>
                <TableCell align="center">Activée</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {offers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} align="center" sx={{ color: 'text.secondary' }}>
                    Aucune offre.
                  </TableCell>
                </TableRow>
              ) : (
                offers.map((offer) => (
                  <TableRow key={offer.price_id} hover>
                    <TableCell>{offer.label}</TableCell>
                    <TableCell sx={{ fontFamily: 'monospace' }}>{offer.price_id}</TableCell>
                    <TableCell align="right">{offer.gems_per_invoice}</TableCell>
                    <TableCell align="center">
                      <Switch
                        checked={offer.enabled}
                        disabled={saveMutation.isPending}
                        onChange={(event, checked) => handleSave({ ...offer, enabled: checked })}
                        slotProps={{
                          input: { 'aria-label': 'Activer l’offre ' + offer.label },
                        }}
                      />
                    </TableCell>
                    <TableCell align="right">
                      <Button
                        size="small"
                        onClick={() => setDialog({ editing: offer })}
                        disabled={saveMutation.isPending}
                      >
                        Modifier
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Stack>

      <Stack spacing={1}>
        <Typography variant="subtitle1" component="h3" fontWeight={600}>
          Abonnements
        </Typography>

        <TableContainer component={Paper} variant="outlined">
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Joueur</TableCell>
                <TableCell>Offre</TableCell>
                <TableCell>Statut</TableCell>
                <TableCell>Échéance</TableCell>
                <TableCell>Référence facture</TableCell>
                <TableCell>Renouvellement</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {subscriptions.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} align="center" sx={{ color: 'text.secondary' }}>
                    Aucun abonnement.
                  </TableCell>
                </TableRow>
              ) : (
                subscriptions.map((subscription) => {
                  const offer = offerByPriceId.get(subscription.price_id);
                  const renewal = renewalInfo(subscription);
                  return (
                    <TableRow
                      key={String(subscription.player_id) + ':' + subscription.price_id}
                      hover
                    >
                      <TableCell>{subscription.player_id}</TableCell>
                      <TableCell>{offer ? offer.label : subscription.price_id}</TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          label={subscription.status}
                          color={statusColor(subscription.status)}
                        />
                      </TableCell>
                      <TableCell>{formatPaidThrough(subscription.paid_through)}</TableCell>
                      <TableCell sx={{ fontFamily: 'monospace' }}>
                        {subscription.last_invoice_id ?? '—'}
                      </TableCell>
                      <TableCell>
                        {renewal.color === 'success' ? (
                          <Typography variant="body2">{renewal.label}</Typography>
                        ) : (
                          <Chip
                            size="small"
                            label={renewal.label}
                            color={renewal.color}
                            variant="outlined"
                          />
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Stack>

      <OfferFormDialog
        open={dialog !== null}
        editing={dialog?.editing ?? null}
        saving={saveMutation.isPending}
        onClose={() => setDialog(null)}
        onSubmit={(offer) => handleSave(offer, () => setDialog(null))}
      />

      <Snackbar
        open={snackbar !== null}
        autoHideDuration={5000}
        onClose={() => setSnackbar(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          severity={snackbar?.severity}
          variant="filled"
          onClose={() => setSnackbar(null)}
          sx={{ width: '100%' }}
        >
          {snackbar?.message}
        </Alert>
      </Snackbar>
    </Stack>
  );
}

