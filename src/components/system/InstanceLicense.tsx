import { useCallback, useEffect, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Divider,
  Grid,
  TextField,
  Typography,
} from '@mui/material'
import {
  CheckCircle as ActiveIcon,
  CloudQueue as AddonIcon,
  Error as EvaluationIcon,
  Shield as ShieldIcon,
  VpnKey as LicenseIcon,
} from '@mui/icons-material'
import { useSnackbar } from 'notistack'
import { apiService } from '../../services/api'
import type { LicenseStatus } from '../../types/api'

const InstanceLicense = () => {
  const { enqueueSnackbar } = useSnackbar()
  const [license, setLicense] = useState<LicenseStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [actionPending, setActionPending] = useState(false)
  const [keyDialogOpen, setKeyDialogOpen] = useState(false)
  const [deactivateDialogOpen, setDeactivateDialogOpen] = useState(false)
  const [inputKey, setInputKey] = useState('')

  const refreshLicense = useCallback(async () => {
    setLoading(true)
    setLoadError(false)
    try {
      setLicense(await apiService.getLicenseStatus())
    } catch {
      // L'absence de réponse ne permet pas de déduire le palier de l'instance.
      setLicense(null)
      setLoadError(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refreshLicense()
  }, [refreshLicense])

  const activateLicense = async () => {
    const key = inputKey.trim()
    if (!key) return

    setActionPending(true)
    try {
      const result = await apiService.changeLicense(key)
      if (!result.valid) {
        enqueueSnackbar(`Clé refusée : ${result.reason ?? 'signature invalide'}`, { variant: 'error' })
        return
      }

      await refreshLicense()
      setInputKey('')
      setKeyDialogOpen(false)
      enqueueSnackbar(`Licence ${result.tier_label ?? 'validée'} installée sur cette instance.`, { variant: 'success' })
    } catch {
      enqueueSnackbar('Serveur injoignable : la clé n’a pas été installée.', { variant: 'error' })
    } finally {
      setActionPending(false)
    }
  }

  const deactivateLicense = async () => {
    setActionPending(true)
    try {
      await apiService.deactivateLicense()
      await refreshLicense()
      setDeactivateDialogOpen(false)
      enqueueSnackbar('Licence retirée de cette instance. Le serveur reste en mode évaluation.', { variant: 'info' })
    } catch {
      enqueueSnackbar('Serveur injoignable : la licence n’a pas été retirée.', { variant: 'error' })
    } finally {
      setActionPending(false)
    }
  }

  const coverageLabel = license?.expires_at === 0
    ? 'Perpétuelle'
    : license
      ? new Date(license.expires_at * 1000).toLocaleDateString('fr-FR')
      : 'Indisponible'

  return (
    <Box p={3} className="page-transition">
      <Box display="flex" alignItems="center" gap={1.5} mb={1}>
        <LicenseIcon color="primary" sx={{ fontSize: 34 }} />
        <Typography variant="h4" className="gradient-text" fontWeight="bold">
          Licence de cette instance
        </Typography>
      </Box>
      <Typography variant="body1" color="text.secondary" paragraph>
        État signé du serveur actuellement administré. Cet écran ne gère ni les autres studios,
        ni les contrats commerciaux, ni la facturation globale d’Ultimate Odycer.
      </Typography>

      <Alert severity="info" sx={{ mb: 3 }}>
        L’émission des licences, le CRM B2B et la facturation fournisseur relèvent du portail Nexus.
        Le WebAdmin affiche uniquement les droits de l’instance du studio connecté.
      </Alert>

      {loadError && (
        <Alert
          severity="error"
          sx={{ mb: 3 }}
          action={<Button color="inherit" size="small" onClick={() => void refreshLicense()}>Réessayer</Button>}
        >
          Impossible de vérifier la licence auprès du serveur. Aucun palier de secours n’est inventé.
        </Alert>
      )}

      {loading && license === null ? (
        <Box display="flex" justifyContent="center" py={8}>
          <CircularProgress />
        </Box>
      ) : license !== null ? (
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, md: 7 }}>
            <Card className="premium-card">
              <CardContent>
                <Box display="flex" justifyContent="space-between" alignItems="center" gap={2} mb={2}>
                  <Box>
                    <Typography variant="h6" fontWeight="bold">{license.tier_label}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {license.licensed
                        ? `${license.org} — projet « ${license.project} »`
                        : 'Aucune clé valide installée sur cette instance'}
                    </Typography>
                  </Box>
                  <Chip
                    icon={license.licensed ? <ActiveIcon /> : <EvaluationIcon />}
                    label={license.licensed ? 'SOUS LICENCE' : 'ÉVALUATION'}
                    color={license.licensed ? 'success' : 'warning'}
                    variant="outlined"
                  />
                </Box>

                <Divider sx={{ my: 2, borderColor: 'rgba(255,255,255,0.08)' }} />

                <Grid container spacing={2}>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <Typography variant="caption" color="text.secondary">CCU couverts</Typography>
                    <Typography variant="h5" fontWeight="bold" color="primary">
                      {license.unlimited_ccu ? 'Illimité' : license.ccu}
                    </Typography>
                  </Grid>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <Typography variant="caption" color="text.secondary">Couverture commerciale</Typography>
                    <Typography variant="h6" fontWeight="bold">{coverageLabel}</Typography>
                  </Grid>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <Typography variant="caption" color="text.secondary">Identifiant</Typography>
                    <Typography variant="body2" fontFamily="monospace" sx={{ overflowWrap: 'anywhere' }}>
                      {license.license_id || '—'}
                    </Typography>
                  </Grid>
                </Grid>

                {license.coverage_expired && (
                  <Alert severity="warning" sx={{ mt: 3 }}>
                    La couverture commerciale est dépassée. Le serveur continue de fonctionner ;
                    cette alerte ne constitue pas un arrêt technique.
                  </Alert>
                )}

                <Box mt={3} display="flex" gap={2} flexWrap="wrap">
                  <Button variant="contained" className="shimmer-bg" onClick={() => setKeyDialogOpen(true)}>
                    Installer une clé
                  </Button>
                  {license.licensed && (
                    <Button variant="outlined" color="warning" onClick={() => setDeactivateDialogOpen(true)}>
                      Retirer la clé de cette instance
                    </Button>
                  )}
                </Box>
              </CardContent>
            </Card>
          </Grid>

          <Grid size={{ xs: 12, md: 5 }}>
            <Card className="premium-card">
              <CardContent>
                <Typography variant="h6" fontWeight="bold" gutterBottom>
                  Périmètre fonctionnel
                </Typography>
                <Chip
                  icon={<ShieldIcon />}
                  label="Moteur complet — aucun système déjà livré n’est bridé"
                  color="success"
                  variant="outlined"
                  sx={{ width: '100%', justifyContent: 'flex-start', mb: 2 }}
                />
                <Typography variant="body2" color="text.secondary" paragraph>
                  Le palier commercial définit la capacité CCU couverte. La décision vient du serveur,
                  jamais du navigateur.
                </Typography>

                {license.entitlements.length > 0 && (
                  <Box display="flex" gap={1} flexWrap="wrap">
                    <Typography variant="caption" color="text.secondary" sx={{ width: '100%' }}>
                      Add-ons associés à cette licence :
                    </Typography>
                    {license.entitlements.map((entitlement) => (
                      <Chip key={entitlement} icon={<AddonIcon />} label={entitlement} size="small" />
                    ))}
                  </Box>
                )}
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      ) : null}

      <Dialog open={keyDialogOpen} onClose={() => !actionPending && setKeyDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Installer une clé sur cette instance</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>
            La signature et le projet couvert seront vérifiés par le serveur Zig.
          </DialogContentText>
          <TextField
            autoFocus
            fullWidth
            multiline
            minRows={3}
            label="Clé ODY1 signée"
            value={inputKey}
            onChange={(event) => setInputKey(event.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setKeyDialogOpen(false)} disabled={actionPending}>Annuler</Button>
          <Button variant="contained" onClick={() => void activateLicense()} disabled={actionPending || !inputKey.trim()}>
            Vérifier et installer
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={deactivateDialogOpen} onClose={() => !actionPending && setDeactivateDialogOpen(false)}>
        <DialogTitle>Retirer la clé de cette instance ?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Cette action retire uniquement la clé locale. Elle ne résilie aucun contrat dans Nexus
            et ne modifie aucune autre instance du studio.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeactivateDialogOpen(false)} disabled={actionPending}>Annuler</Button>
          <Button color="warning" variant="contained" onClick={() => void deactivateLicense()} disabled={actionPending}>
            Retirer la clé locale
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}

export default InstanceLicense
