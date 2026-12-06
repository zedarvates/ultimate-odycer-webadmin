import { useTranslation } from 'react-i18next'
import React, { useState, useMemo } from 'react';
import {
  Box,
  Typography,
  Grid,
  Card,
  CardContent,
  Chip,
  Button,
  Switch,
  FormControlLabel,
  Divider,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Alert,
  Tabs,
  Tab,
  TextField,
  MenuItem,
  FormControl,
  InputLabel,
  Select,
  Stack,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
} from '@mui/material';
import {
  Gavel as ComplianceIcon,
  Receipt as InvoicingIcon,
  Visibility as TransparencyIcon,
  Language as GlobalIcon,
  Shield as ShieldIcon,
  PrivacyTip as GdprIcon,
  ReportProblem as WarningIcon,
  Block as BlockIcon,
  RemoveCircleOutline as KickIcon,
  FilterList as FilterIcon,
} from '@mui/icons-material';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import { apiService } from '../../services/api';
import type { AuditLogEntry, SystemConfig, AntiCheatAction, ComplianceVerificationStatus } from '../../types/api';
import GdprDashboard from './GdprDashboard';
import { getErrorMessage } from '../../utils/errors';

const defaultSystemConfig: SystemConfig = {
  source: 'unavailable',
  aiTransparency: 'unverified',
  eInvoicing: 'unverified',
  privacyGdpr: 'unverified',
  taxGlobal: 'unverified',
};

const renderVerificationStatus = (status: ComplianceVerificationStatus) => (
  <Chip
    label={status === 'verified' ? 'VÉRIFIÉ' : status === 'not_applicable' ? 'NON APPLICABLE' : 'NON VÉRIFIÉ'}
    color={status === 'verified' ? 'success' : status === 'not_applicable' ? 'default' : 'warning'}
    size="small"
    variant="outlined"
  />
);

const OdycerGuard: React.FC = () => {
  const { t } = useTranslation()
  const [activeTab, setActiveTab] = useState(0);

  const [selectedPlayerId, setSelectedPlayerId] = useState<string>('');
  const [filterCheatType, setFilterCheatType] = useState<string>('all');
  const [filterSeverity, setFilterSeverity] = useState<string>('all');

  // 2FA action state, same pattern as PlayerInvestigation.tsx
  const [twoFactorOpen, setTwoFactorOpen] = useState(false);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [pendingAction, setPendingAction] = useState<{
    playerId: string;
    action: AntiCheatAction;
  } | null>(null);

  const queryClient = useQueryClient();

  const {
    data: violationsData,
    isLoading: violationsLoading,
    isError: violationsError,
  } = useQuery({
    queryKey: ['anticheat-violations', selectedPlayerId, filterCheatType],
    queryFn: () =>
      apiService.getAntiCheatViolations({
        limit: 100,
        playerId: selectedPlayerId ? Number(selectedPlayerId) : undefined,
        cheatType: filterCheatType !== 'all' ? filterCheatType : undefined,
      }),
    refetchInterval: 15000,
  });

  const violations = useMemo(() => violationsData?.violations ?? [], [violationsData]);

  const sanctionMutation = useMutation({
    mutationFn: ({ playerId, action, twoFactorCode: code }: { playerId: string; action: AntiCheatAction; twoFactorCode?: string }) =>
      apiService.executeAntiCheatSanction(playerId, action, 'Sanction Odycer Guard', code),
    onSuccess: (_data, variables) => {
      enqueueSnackbar(`Sanction "${variables.action}" appliquée au joueur ${variables.playerId}`, { variant: 'success' });
      queryClient.invalidateQueries({ queryKey: ['anticheat-violations'] });
    },
    onError: (error: unknown) => {
      enqueueSnackbar(getErrorMessage(error, "Échec de l'application de la sanction"), { variant: 'error' });
    },
  });

  const executeWith2FA = (playerId: string, action: AntiCheatAction) => {
    setPendingAction({ playerId, action });
    setTwoFactorOpen(true);
  };

  const handleConfirm2FA = () => {
    if (!twoFactorCode || twoFactorCode.trim().length !== 6) {
      enqueueSnackbar('Code 2FA invalide. Le code doit comporter 6 chiffres.', { variant: 'error' });
      return;
    }
    if (pendingAction) {
      sanctionMutation.mutate({ ...pendingAction, twoFactorCode: twoFactorCode.trim() });
      setPendingAction(null);
    }
    setTwoFactorOpen(false);
    setTwoFactorCode('');
  };

  const { data: auditData, isLoading: logsLoading } = useQuery({
    queryKey: ['audit-logs'],
    queryFn: () => apiService.getAuditLogs({}) as Promise<{ logs: AuditLogEntry[], total: number }>,
    refetchInterval: 10000,
  });

  const { data: config, isError: configError } = useQuery({
    queryKey: ['system-config'],
    queryFn: () => apiService.getSystemConfig(),
  });

  const { enqueueSnackbar } = useSnackbar();

  const auditLogs = auditData?.logs || [];
  const complianceLayers = config ?? defaultSystemConfig;

  return (
    <Box sx={{ p: 3 }} className="page-transition">
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Box>
          <Typography variant="h4" fontWeight="700" className="gradient-text">Odycer Guard</Typography>
          <Typography variant="body2" color="text.secondary">
            Contrôles de sécurité et état des preuves de conformité propres à cette instance.
          </Typography>
        </Box>
        <Chip
          icon={<ShieldIcon />}
          label="PREUVES INCOMPLÈTES"
          color="warning"
          variant="outlined"
          sx={{ fontWeight: 'bold' }}
        />
      </Box>

      {/* Tab Navigation */}
      <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 3 }}>
        <Tabs value={activeTab} onChange={(_, v) => setActiveTab(v)}>
          <Tab label="Vue Globale" />
          <Tab
            label="RGPD & Données"
            icon={<GdprIcon sx={{ fontSize: 16 }} />}
            iconPosition="start"
            sx={{ gap: 0.5 }}
          />
          <Tab label={t('interface.antiCheatJournal', { defaultValue: 'Journal Anti-Cheat' })} />
        </Tabs>
      </Box>

      {/* Tab 1: GDPR Dashboard */}
      {activeTab === 1 && (
        <GdprDashboard />
      )}

      {/* Tab 0: Global Compliance View */}
      {activeTab === 0 && <>

      {/* Grid of Compliance Status */}
      <Grid container spacing={3} mb={4}>
        <Grid size={{ xs: 12, md: 6, lg: 3 }}>
          <Card className="premium-card" sx={{ height: '100%', borderLeft: '4px solid #6a00ff !important' }}>
            <CardContent>
              <Box display="flex" alignItems="center" mb={2}>
                <TransparencyIcon sx={{ color: '#6a00ff', mr: 1 }} />
                <Typography variant="h6">IA Transparence</Typography>
              </Box>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                Présence d'un registre de décisions et d'une preuve d'audit IA.
              </Typography>
              <Box mt={2}>
                {renderVerificationStatus(complianceLayers.aiTransparency)}
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, md: 6, lg: 3 }}>
          <Card className="premium-card" sx={{ height: '100%', borderLeft: '4px solid #00d2ff !important' }}>
            <CardContent>
              <Box display="flex" alignItems="center" mb={2}>
                <InvoicingIcon sx={{ color: '#00d2ff', mr: 1 }} />
                <Typography variant="h6">Facturation de l'instance</Typography>
              </Box>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                Preuve d'un flux de facturation électronique relié à l'instance.
              </Typography>
              <Box mt={2}>
                {renderVerificationStatus(complianceLayers.eInvoicing)}
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, md: 6, lg: 3 }}>
          <Card className="premium-card" sx={{ height: '100%', borderLeft: '4px solid #4caf50 !important' }}>
            <CardContent>
              <Box display="flex" alignItems="center" mb={2}>
                <ComplianceIcon sx={{ color: '#4caf50', mr: 1 }} />
                <Typography variant="h6">Confidentialité</Typography>
              </Box>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                Preuve des contrôles RGPD réellement configurés et opérés.
              </Typography>
              <Box mt={2}>
                {renderVerificationStatus(complianceLayers.privacyGdpr)}
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, md: 6, lg: 3 }}>
          <Card className="premium-card" sx={{ height: '100%', borderLeft: '4px solid #ff9800 !important' }}>
            <CardContent>
              <Box display="flex" alignItems="center" mb={2}>
                <GlobalIcon sx={{ color: '#ff9800', mr: 1 }} />
                <Typography variant="h6">Fiscalité Globale</Typography>
              </Box>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                Preuve d'un moteur fiscal applicable aux juridictions déclarées.
              </Typography>
              <Box mt={2}>
                {renderVerificationStatus(complianceLayers.taxGlobal)}
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Grid container spacing={3}>
        {/* Settings Panel */}
        <Grid size={{ xs: 12, md: 5 }}>
          <Card className="premium-card">
            <CardContent>
              <Typography variant="h6" gutterBottom>Capacités déclarées</Typography>
              <Typography variant="body2" color="text.secondary" mb={3}>
                État de preuve fourni par le serveur Zig. Un module présent n'est pas une preuve de conformité.
              </Typography>
              <Alert severity={configError ? 'error' : 'warning'} sx={{ mb: 3 }}>
                {configError
                  ? "Registre de capacités indisponible : tous les états restent non vérifiés."
                  : "Aucun registre de preuves n'est connecté : ces capacités restent non vérifiées."}
              </Alert>

              <Box display="flex" flexDirection="column" gap={2}>
                <FormControlLabel
                  control={<Switch checked={complianceLayers.aiTransparency === 'verified'} disabled />}
                  label={<Box display="flex" alignItems="center" gap={1}>Journal de décisions IA {renderVerificationStatus(complianceLayers.aiTransparency)}</Box>}
                />
                <Divider sx={{ opacity: 0.1 }} />
                <FormControlLabel
                  control={<Switch checked={complianceLayers.eInvoicing === 'verified'} disabled />}
                  label={<Box display="flex" alignItems="center" gap={1}>Facturation électronique {renderVerificationStatus(complianceLayers.eInvoicing)}</Box>}
                />
                <Divider sx={{ opacity: 0.1 }} />
                <FormControlLabel
                  control={<Switch checked={complianceLayers.privacyGdpr === 'verified'} disabled />}
                  label={<Box display="flex" alignItems="center" gap={1}>Contrôles de données personnelles {renderVerificationStatus(complianceLayers.privacyGdpr)}</Box>}
                />
                <Divider sx={{ opacity: 0.1 }} />
                <FormControlLabel
                  control={<Switch checked={complianceLayers.taxGlobal === 'verified'} disabled />}
                  label={<Box display="flex" alignItems="center" gap={1}>Moteur fiscal multi-juridictions {renderVerificationStatus(complianceLayers.taxGlobal)}</Box>}
                />
              </Box>

              <Box mt={4}>
                <Button
                    variant="outlined"
                    fullWidth
                    disabled
                >
                    Rapport de conformité indisponible
                </Button>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        {/* Audit Log */}
        <Grid size={{ xs: 12, md: 7 }}>
          <Card className="premium-card">
            <CardContent>
              <Typography variant="h6" gutterBottom>Journal d'audit de l'instance</Typography>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ color: 'text.secondary' }}>Module</TableCell>
                      <TableCell sx={{ color: 'text.secondary' }}>Événement</TableCell>
                      <TableCell sx={{ color: 'text.secondary' }}>Temps</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {auditLogs.map((log: AuditLogEntry) => (
                      <TableRow key={log.id} hover>
                        <TableCell>
                          <Chip label={log.event_type} size="small" variant="outlined" sx={{ fontSize: '0.7rem' }} />
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2">{log.description}</Typography>
                        </TableCell>
                        <TableCell>
                          <Typography variant="caption" color="text.secondary">{new Date(log.timestamp).toLocaleTimeString()}</Typography>
                        </TableCell>
                      </TableRow>
                    ))}
                    {auditLogs.length === 0 && !logsLoading && (
                      <TableRow>
                        <TableCell colSpan={3} align="center">
                          <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                            Aucun événement d'audit récent.
                          </Typography>
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </TableContainer>

              <Box mt={3}>
                <Alert severity="warning" variant="outlined" sx={{ borderStyle: 'dashed' }}>
                  Ce journal ne constitue pas un rapport de conformité. Aucun moteur d'analyse réglementaire multi-régions n'est connecté.
                </Alert>
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* End Tab 0 */}
      </>
      }

      {/* Tab 2: Anti-Cheat Logs & Drill-Down */}
      {activeTab === 2 && (
        <Box className="page-transition">
          {/* Filters card */}
          <Card className="premium-card" sx={{ mb: 4 }}>
            <CardContent>
              <Box display="flex" alignItems="center" mb={2.5} gap={1}>
                <FilterIcon sx={{ fontSize: 20, color: 'primary.main' }} />
                <Typography variant="h6" fontWeight="600">Filtres du Journal Anti-Cheat</Typography>
              </Box>
              <Grid container spacing={2}>
                <Grid size={{ xs: 12, sm: 4 }}>
                  <TextField
                    fullWidth
                    label="Rechercher par ID Joueur"
                    placeholder="Ex: 101"
                    value={selectedPlayerId}
                    onChange={(e) => setSelectedPlayerId(e.target.value)}
                    size="small"
                  />
                </Grid>
                <Grid size={{ xs: 12, sm: 4 }}>
                  <FormControl size="small" fullWidth>
                    <InputLabel>Type de Triche</InputLabel>
                    <Select
                      value={filterCheatType}
                      label="Type de Triche"
                      onChange={(e) => setFilterCheatType(e.target.value)}
                    >
                      <MenuItem value="all">Tous</MenuItem>
                      <MenuItem value="speed_hack">Speed Hack</MenuItem>
                      <MenuItem value="teleport">Teleport</MenuItem>
                      <MenuItem value="fly_hack">Fly Hack</MenuItem>
                      <MenuItem value="multi_attack">Multi Attack</MenuItem>
                      <MenuItem value="modified_client">Modified Client</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>
                <Grid size={{ xs: 12, sm: 4 }}>
                  <FormControl size="small" fullWidth>
                    <InputLabel>Sévérité</InputLabel>
                    <Select
                      value={filterSeverity}
                      label="Sévérité"
                      onChange={(e) => setFilterSeverity(e.target.value)}
                    >
                      <MenuItem value="all">Toutes</MenuItem>
                      <MenuItem value="low">Low</MenuItem>
                      <MenuItem value="medium">Medium</MenuItem>
                      <MenuItem value="high">High</MenuItem>
                      <MenuItem value="critical">Critical</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>
              </Grid>
              {selectedPlayerId && (
                <Box display="flex" justifyContent="flex-end" mt={2}>
                  <Button size="small" onClick={() => setSelectedPlayerId('')}>
                    Effacer le filtre joueur
                  </Button>
                </Box>
              )}
            </CardContent>
          </Card>

          <Grid container spacing={3}>
            {/* Logs Table */}
            <Grid size={{ xs: 12, md: selectedPlayerId ? 7 : 12 }}>
              <Card className="premium-card">
                <CardContent>
                  <Typography variant="h6" gutterBottom>Detections Violations</Typography>
                  {violationsError && (
                    <Alert severity="error" sx={{ mb: 2 }}>
                      Journal anti-cheat indisponible : le serveur n'a pas répondu.
                    </Alert>
                  )}
                  <TableContainer>
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell sx={{ color: 'text.secondary' }}>Joueur</TableCell>
                          <TableCell sx={{ color: 'text.secondary' }}>Type</TableCell>
                          <TableCell sx={{ color: 'text.secondary' }}>Sévérité</TableCell>
                          <TableCell sx={{ color: 'text.secondary' }}>Détails</TableCell>
                          <TableCell sx={{ color: 'text.secondary' }}>Temps</TableCell>
                          <TableCell sx={{ color: 'text.secondary' }}>Sanction</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {violations
                          .filter(v => {
                            if (selectedPlayerId && String(v.playerId) !== selectedPlayerId.trim()) return false;
                            if (filterSeverity !== 'all' && v.severity !== filterSeverity) return false;
                            return true;
                          })
                          .map((v) => (
                            <TableRow
                              key={v.id}
                              hover
                              onClick={() => setSelectedPlayerId(String(v.playerId))}
                              sx={{ cursor: 'pointer', bgcolor: String(v.playerId) === selectedPlayerId ? 'rgba(255,255,255,0.03)' : 'transparent' }}
                            >
                              <TableCell>
                                <Typography variant="body2" fontWeight="bold">{v.playerName || 'Inconnu'}</Typography>
                                <Typography variant="caption" color="text.secondary">ID: {v.playerId}</Typography>
                              </TableCell>
                              <TableCell>
                                <Chip label={v.cheatType.replace('_', ' ')} size="small" variant="outlined" sx={{ fontSize: '0.7rem' }} />
                              </TableCell>
                              <TableCell>
                                <Chip
                                  label={v.severity.toUpperCase()}
                                  size="small"
                                  color={v.severity === 'critical' ? 'error' : v.severity === 'high' ? 'warning' : 'default'}
                                  sx={{ fontSize: '0.65rem', fontWeight: 'bold' }}
                                />
                              </TableCell>
                              <TableCell>
                                <Typography variant="body2" sx={{ maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {v.details}
                                </Typography>
                              </TableCell>
                              <TableCell>
                                <Typography variant="caption">{new Date(Number(v.timestamp)).toLocaleTimeString()}</Typography>
                              </TableCell>
                              <TableCell>
                                <Chip
                                  label={v.actionTaken.toUpperCase()}
                                  size="small"
                                  color={v.actionTaken === 'banned' ? 'error' : v.actionTaken === 'kicked' ? 'warning' : v.actionTaken === 'warned' ? 'info' : 'default'}
                                  variant="outlined"
                                  sx={{ fontSize: '0.65rem' }}
                                />
                              </TableCell>
                            </TableRow>
                          ))}
                        {!violationsLoading && !violationsError && violations.length === 0 && (
                          <TableRow>
                            <TableCell colSpan={6} align="center">
                              <Typography variant="body2" color="text.secondary" sx={{ py: 3 }}>
                                Aucune violation anti-cheat enregistrée.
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

            {/* Drill-down panel */}
            {selectedPlayerId && (
              <Grid size={{ xs: 12, md: 5 }}>
                <Card className="premium-card" sx={{ borderLeft: '4px solid #ff9800 !important' }}>
                  <CardContent>
                    <Typography variant="h6" fontWeight="bold" gutterBottom>Drill-Down : Joueur #{selectedPlayerId}</Typography>

                    {violations.filter(v => String(v.playerId) === selectedPlayerId).length > 0 ? (
                      <Box mt={2}>
                        <Box display="flex" justifyContent="space-between" mb={2}>
                          <Typography variant="body2" color="text.secondary">Nom Joueur :</Typography>
                          <Typography variant="body2" fontWeight="bold">
                            {violations.find(v => String(v.playerId) === selectedPlayerId)?.playerName || 'Inconnu'}
                          </Typography>
                        </Box>
                        <Box display="flex" justifyContent="space-between" mb={2}>
                          <Typography variant="body2" color="text.secondary">Total Violations :</Typography>
                          <Typography variant="body2" fontWeight="bold" color="warning.main">
                            {violations.filter(v => String(v.playerId) === selectedPlayerId).length}
                          </Typography>
                        </Box>

                        <Divider sx={{ my: 2, opacity: 0.1 }} />

                        <Typography variant="subtitle2" gutterBottom sx={{ fontWeight: 'bold', mb: 1 }}>Historique du Joueur</Typography>
                        <Stack spacing={1}>
                          {violations
                            .filter(v => String(v.playerId) === selectedPlayerId)
                            .map(v => (
                              <Box key={v.id} sx={{ p: 1.5, bgcolor: 'rgba(255,255,255,0.02)', borderRadius: 2, border: '1px solid rgba(255,255,255,0.05)' }}>
                                <Box display="flex" justifyContent="space-between" mb={0.5}>
                                  <Chip label={v.cheatType} size="small" color="warning" variant="outlined" sx={{ height: 18, fontSize: '0.6rem' }} />
                                  <Typography variant="caption" color="text.secondary">{new Date(Number(v.timestamp)).toLocaleTimeString()}</Typography>
                                </Box>
                                <Typography variant="body2" sx={{ fontSize: '0.8rem' }}>{v.details}</Typography>
                              </Box>
                            ))}
                        </Stack>

                        <Divider sx={{ my: 3, opacity: 0.1 }} />

                        <Typography variant="subtitle2" gutterBottom sx={{ fontWeight: 'bold' }}>Actions Modérateur</Typography>
                        <Grid container spacing={1} sx={{ mt: 1 }}>
                          <Grid size={{ xs: 4 }}>
                            <Button
                              variant="outlined"
                              color="info"
                              fullWidth
                              size="small"
                              startIcon={<WarningIcon />}
                              disabled={sanctionMutation.isPending}
                              onClick={() => executeWith2FA(selectedPlayerId, 'warned')}
                            >
                              Avertir
                            </Button>
                          </Grid>
                          <Grid size={{ xs: 4 }}>
                            <Button
                              variant="outlined"
                              color="warning"
                              fullWidth
                              size="small"
                              startIcon={<KickIcon />}
                              disabled={sanctionMutation.isPending}
                              onClick={() => executeWith2FA(selectedPlayerId, 'kicked')}
                            >
                              Kick
                            </Button>
                          </Grid>
                          <Grid size={{ xs: 4 }}>
                            <Button
                              variant="contained"
                              color="error"
                              fullWidth
                              size="small"
                              startIcon={<BlockIcon />}
                              disabled={sanctionMutation.isPending}
                              onClick={() => executeWith2FA(selectedPlayerId, 'banned')}
                            >
                              Ban
                            </Button>
                          </Grid>
                        </Grid>
                      </Box>
                    ) : (
                      <Typography variant="body2" color="text.secondary">Aucun log disponible pour ce joueur.</Typography>
                    )}
                  </CardContent>
                </Card>
              </Grid>
            )}
          </Grid>
        </Box>
      )}

      {/* 2FA Validation Dialog for destructive anti-cheat sanctions */}
      <Dialog open={twoFactorOpen} onClose={() => setTwoFactorOpen(false)}>
        <DialogTitle sx={{ fontWeight: 'bold', color: 'primary.main' }}>Validation Sécurité 2FA</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>
            Une action de modération a été initiée ({pendingAction?.action.toUpperCase()}) sur le joueur {pendingAction?.playerId}.
            Veuillez saisir votre code d'authentification administrateur à 6 chiffres pour valider l'action.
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

export default OdycerGuard;
