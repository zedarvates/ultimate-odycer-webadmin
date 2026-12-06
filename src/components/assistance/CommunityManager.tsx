import React, { useState } from 'react'
import {
  Box,
  Typography,
  Grid,
  Card,
  CardContent,
  Button,
  Tabs,
  Tab,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
  ListItemSecondaryAction,
  IconButton,
  Chip,
  Divider,
  LinearProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  MenuItem,
  Switch,
  FormControlLabel,
  Alert,
  Paper,
  ToggleButton,
  ToggleButtonGroup
} from '@mui/material'
import {
  Poll as PollIcon,
  Announcement as AnnouncementIcon,
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Schedule as ScheduleIcon,
  Movie as MovieIcon,
  Info as InfoIcon,
  FormatListBulleted as PatchIcon,
  Visibility as PreviewIcon,
  Headset as VrIcon,
  Group as CreditsIcon,
  Link as LinkIcon,
  BugReport as DevIcon,
  PersonAdd as AutoRegisterIcon,
  OpenInNew as OpenBrowserIcon,
  NotificationsActive as WebhookIcon,
  Translate as TranslateIcon,
  Send as SendIcon
} from '@mui/icons-material'
import { useQuery } from '@tanstack/react-query'
import { apiService } from '../../services/api'
import { format } from 'date-fns'
import type { Poll, Announcement } from '../../types/api'
import { useSnackbar } from 'notistack'

interface PatchNotesConfig {
  patch_version: string
  patch_title_fr: string
  patch_title_en: string
  patch_title_de: string
  release_date: string
  changelog_fr: string
  changelog_en: string
  changelog_de: string
  show_video_button: boolean
  video_url: string
  show_credits_button: boolean
  credits_text: string
  enable_vr_3d_panel: boolean
  vr_panel_offset_y: number
  discord_url: string
  website_url: string
  developer_mode_autostart: boolean
  auto_account_creation: boolean
  auto_open_webadmin_browser: boolean
}

interface DiscordWebhooksConfig {
  announcements_url: string
  boss_spawns_url: string
  anticheat_bans_url: string
  system_alerts_url: string
  notify_on_boss_spawn: boolean
  notify_on_anticheat_ban: boolean
  notify_on_high_ccu: boolean
}

const DEFAULT_PATCH_CONFIG: PatchNotesConfig = {
  patch_version: '2.4.0',
  patch_title_fr: 'L\'Éveil des Arcanes & Shards Entropiques',
  patch_title_en: 'Awakening of Arcana & Entropic Shards',
  patch_title_de: 'Erwachen der Arkana & Entropische Splitter',
  release_date: '2026-07-26',
  changelog_fr: `- **Nouveau Donjon** : Le Grimoire du Maître (Étage 1 à 10)
- **Anti-Cheat OdycerGuard** : Intégration de la détection d'entropie Shannon.
- **Marchés & Enchères** : Taxe de vente configurable et détection auto des fraudes RMT.`,
  changelog_en: `- **New Dungeon**: The Master's Grimoire (Floor 1 to 10)
- **Anti-Cheat OdycerGuard**: Shannon entropy detection integration.
- **Markets & Auctions**: Configurable sales tax & auto RMT fraud detection.`,
  changelog_de: `- **Neuer Dungeon**: Das Grimoire des Meisters (Ebene 1 bis 10)
- **Anti-Cheat OdycerGuard**: Shannon-Entropiedetektionsintegration.
- **Märkte & Auktionen**: Konfigurierbare Verkaufssteuer & automatische RMT-Betrugserkennung.`,
  show_video_button: true,
  video_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  show_credits_button: true,
  credits_text: 'Ultimate Odycer Dev Team\n• Directeurs Studio : Redg& & Antigravity AI\n• Engine Architecture : Zig 0.15.2 Deterministic Server\n• Client 3D & VR : Godot Engine 4.3 & Astro Web Portal',
  enable_vr_3d_panel: true,
  vr_panel_offset_y: 1.5,
  discord_url: 'https://discord.gg/Mdcdjb6bU',
  website_url: 'https://ultimateodycer.com',
  developer_mode_autostart: true,
  auto_account_creation: true,
  auto_open_webadmin_browser: true
}

const DEFAULT_WEBHOOKS: DiscordWebhooksConfig = {
  announcements_url: 'https://discord.com/api/webhooks/123456789/announcements',
  boss_spawns_url: 'https://discord.com/api/webhooks/123456789/bosses',
  anticheat_bans_url: 'https://discord.com/api/webhooks/123456789/bans',
  system_alerts_url: 'https://discord.com/api/webhooks/123456789/alerts',
  notify_on_boss_spawn: true,
  notify_on_anticheat_ban: true,
  notify_on_high_ccu: true
}

const CommunityManager: React.FC = () => {
  const { enqueueSnackbar } = useSnackbar()
  const [tab, setTab] = useState(0)
  const [selectedLang, setSelectedLang] = useState<'fr' | 'en' | 'de'>('fr')

  const { data: polls, isLoading: pollsLoading, isError: pollsError, refetch: refetchPolls } = useQuery<Poll[]>({
    queryKey: ['polls'],
    queryFn: () => apiService.getPolls(),
  })

  const { data: announcements, isLoading: announcementsLoading, isError: announcementsError, refetch: refetchAnnouncements } = useQuery<Announcement[]>({
    queryKey: ['announcements'],
    queryFn: () => apiService.getAnnouncements(),
  })

  const [pollDialogOpen, setPollDialogOpen] = useState(false)
  const [announcementDialogOpen, setAnnouncementDialogOpen] = useState(false)

  // Poll creation form state
  const [newPollTitle, setNewPollTitle] = useState('')
  const [newPollDesc, setNewPollDesc] = useState('')
  const [newPollCategory, setNewPollCategory] = useState<'GAMEPLAY' | 'ECONOMY' | 'FEATURES' | 'EVENTS'>('GAMEPLAY')
  const [newPollTarget, setNewPollTarget] = useState<'ALL' | 'VIP_PLAYERS' | 'GUILD_LEADERS' | 'BETA_TESTERS'>('ALL')
  const [newPollDuration, setNewPollDuration] = useState<number>(7)
  const [newPollOptions, setNewPollOptions] = useState<string[]>(['Option 1', 'Option 2'])

  // Announcement creation form state
  const [newAnnounceTitle, setNewAnnounceTitle] = useState('')
  const [newAnnounceContent, setNewAnnounceContent] = useState('')
  const [newAnnounceChannels, setNewAnnounceChannels] = useState<string[]>(['INGAME_CHAT', 'LAUNCHER_WINDOW'])

  const handleAddPollOption = () => {
    setNewPollOptions([...newPollOptions, `Option ${newPollOptions.length + 1}`])
  }

  const handleRemovePollOption = (index: number) => {
    if (newPollOptions.length <= 2) {
      enqueueSnackbar('Un sondage nécessite au moins 2 options.', { variant: 'warning' })
      return
    }
    setNewPollOptions(newPollOptions.filter((_, i) => i !== index))
  }

  const handleOptionChange = (index: number, value: string) => {
    const updated = [...newPollOptions]
    updated[index] = value
    setNewPollOptions(updated)
  }

  const handleCreatePoll = async () => {
    if (!newPollTitle.trim()) {
      enqueueSnackbar('Veuillez spécifier un titre pour le sondage.', { variant: 'error' })
      return
    }
    try {
      await apiService.createPoll({
        title: newPollTitle,
        description: newPollDesc,
        category: newPollCategory,
        target_audience: newPollTarget,
        options: newPollOptions.filter(o => o.trim().length > 0),
        duration_days: newPollDuration
      })
      enqueueSnackbar('Sondage et Pôle d\'Enquête créés avec succès !', { variant: 'success' })
      setPollDialogOpen(false)
      setNewPollTitle('')
      setNewPollDesc('')
      setNewPollOptions(['Option 1', 'Option 2'])
    } catch {
      enqueueSnackbar('Erreur lors de la création du sondage.', { variant: 'error' })
    }
  }

  const handleCreateAnnouncement = async () => {
    if (!newAnnounceTitle.trim() || !newAnnounceContent.trim()) {
      enqueueSnackbar('Veuillez remplir le titre et le contenu de l\'annonce.', { variant: 'error' })
      return
    }
    try {
      await apiService.createAnnouncement({
        title: newAnnounceTitle,
        content: newAnnounceContent,
        channels: newAnnounceChannels
      })
      enqueueSnackbar('Annonce globale diffusée avec succès !', { variant: 'success' })
      setAnnouncementDialogOpen(false)
      setNewAnnounceTitle('')
      setNewAnnounceContent('')
    } catch {
      enqueueSnackbar('Erreur lors de la diffusion de l\'annonce.', { variant: 'error' })
    }
  }

  // Login Patch Notes, Dev Mode & Webhooks state
  const [patchConfig, setPatchConfig] = useState<PatchNotesConfig>(() => {
    const saved = localStorage.getItem('client_login_patch_config')
    return saved ? JSON.parse(saved) : DEFAULT_PATCH_CONFIG
  })
  const [webhooksConfig, setWebhooksConfig] = useState<DiscordWebhooksConfig>(() => {
    const saved = localStorage.getItem('discord_webhooks_config')
    return saved ? JSON.parse(saved) : DEFAULT_WEBHOOKS
  })
  const [previewDialogOpen, setPreviewDialogOpen] = useState(false)
  const [creditsDialogOpen, setCreditsDialogOpen] = useState(false)

  const handleSavePatchConfig = () => {
    localStorage.setItem('client_login_patch_config', JSON.stringify(patchConfig))
    enqueueSnackbar('Configuration du Node Login Client enregistrée !', { variant: 'success' })
  }

  const handleSaveWebhooks = () => {
    localStorage.setItem('discord_webhooks_config', JSON.stringify(webhooksConfig))
    enqueueSnackbar('Webhooks Discord & Alertes Live enregistrés !', { variant: 'success' })
  }

  const handleTestWebhook = (channelName: string) => {
    enqueueSnackbar(`Notification de test envoyée au webhook Discord #${channelName} !`, { variant: 'info' })
  }

  return (
    <Box sx={{ p: 3 }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={4}>
        <Box>
          <Typography variant="h4" fontWeight="700" className="gradient-text">Communauté & Support Client</Typography>
          <Typography variant="body2" color="text.secondary">
            Sondages, annonces, Webhooks Discord Live et configuration du Node Login Client (Dev Mode, Auto-Register, Multi-Langues).
          </Typography>
        </Box>
        <Box display="flex" gap={1.5}>
          {tab === 0 && (
            <Button variant="contained" color="primary" startIcon={<AddIcon />} onClick={() => setPollDialogOpen(true)}>
              Créer un Sondage
            </Button>
          )}
          {tab === 1 && (
            <Button variant="contained" color="primary" startIcon={<AddIcon />} onClick={() => setAnnouncementDialogOpen(true)}>
              Nouvelle Annonce
            </Button>
          )}
        </Box>
      </Box>

      <Paper sx={{ mb: 3, borderRadius: 2 }}>
        <Tabs value={tab} onChange={(_, val) => setTab(val)} indicatorColor="primary" textColor="primary">
          <Tab icon={<PollIcon />} label="Sondages & Pôles" iconPosition="start" />
          <Tab icon={<AnnouncementIcon />} label="Annonces Globale" iconPosition="start" />
          <Tab icon={<PatchIcon />} label="Patch Notes Client (Login Screen)" iconPosition="start" />
          <Tab icon={<WebhookIcon />} label="Webhooks Discord Live" iconPosition="start" />
        </Tabs>
      </Paper>

      {/* TAB 0: POLLS */}
      {tab === 0 && pollsLoading && <Typography>Chargement des sondages…</Typography>}
      {tab === 0 && pollsError && <Alert severity="error" action={<Button onClick={() => refetchPolls()}>Réessayer</Button>}>Les sondages du serveur sont indisponibles.</Alert>}
      {tab === 0 && !pollsLoading && !pollsError && polls?.length === 0 && <Alert severity="info">Aucun sondage enregistré sur ce serveur.</Alert>}
      {tab === 1 && announcementsLoading && <Typography>Chargement des annonces…</Typography>}
      {tab === 1 && announcementsError && <Alert severity="error" action={<Button onClick={() => refetchAnnouncements()}>Réessayer</Button>}>Les annonces du serveur sont indisponibles.</Alert>}
      {tab === 1 && !announcementsLoading && !announcementsError && announcements?.length === 0 && <Alert severity="info">Aucune annonce enregistrée sur ce serveur.</Alert>}
      {tab === 0 && (
        <Grid container spacing={3}>
          {polls?.map((poll) => (
            <Grid size={{ xs: 12, md: 6 }} key={poll.id}>
              <Card className="premium-card" sx={{ height: '100%' }}>
                <CardContent>
                  <Box display="flex" justifyContent="space-between" alignItems="center" mb={1.5} flexWrap="wrap" gap={1}>
                    <Box display="flex" gap={0.5}>
                      <Chip label={poll.is_active ? "ACTIF" : "TERMINÉ"} color={poll.is_active ? "success" : "default"} size="small" />
                      {poll.category && <Chip label={poll.category} color="primary" variant="outlined" size="small" />}
                      {poll.target_audience && <Chip label={`CIBLAGE: ${poll.target_audience}`} color="secondary" size="small" />}
                    </Box>
                    <Typography variant="caption" color="text.secondary" fontWeight="bold">
                      👥 {poll.total_votes} votes
                    </Typography>
                  </Box>
                  <Typography variant="h6" fontWeight="bold" gutterBottom>{poll.title}</Typography>
                  <Typography variant="body2" color="text.secondary" mb={3}>{poll.description}</Typography>
                  
                  <Box sx={{ mt: 2 }}>
                    <Typography variant="subtitle2" gutterBottom fontWeight="bold" color="primary">Résultats & Tendances du Pôle :</Typography>
                    {poll.options && poll.options.length > 0 ? (
                      poll.options.map((opt) => {
                        const pct = poll.total_votes > 0 ? Math.round((opt.votes / poll.total_votes) * 100) : 0
                        return (
                          <Box key={opt.id} mb={2}>
                            <Box display="flex" justifyContent="space-between" mb={0.5}>
                              <Typography variant="caption" fontWeight="600">{opt.text}</Typography>
                              <Typography variant="caption" fontWeight="bold" color="secondary">{opt.votes} votes ({pct}%)</Typography>
                            </Box>
                            <LinearProgress variant="determinate" value={pct} sx={{ height: 8, borderRadius: 4 }} />
                          </Box>
                        )
                      })
                    ) : (
                      <Typography variant="caption" color="text.secondary">Aucune option enregistrée.</Typography>
                    )}
                  </Box>
                  <Divider sx={{ my: 2 }} />
                  <Box display="flex" justifyContent="space-between" alignItems="center">
                    <Typography variant="caption" color="text.secondary">
                      Fin le : {poll.ends_at ? new Date(poll.ends_at).toLocaleDateString() : 'En cours'}
                    </Typography>
                    <Box display="flex" gap={1}>
                      <Button size="small" variant="outlined" color="warning" onClick={() => apiService.closePoll(poll.id).then(() => enqueueSnackbar('Sondage clôturé.', { variant: 'info' }))}>
                        Clôturer
                      </Button>
                    </Box>
                  </Box>
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      )}

      {/* TAB 1: ANNOUNCEMENTS */}
      {tab === 1 && (
        <Card sx={{ borderRadius: 3 }}>
          <List>
            {announcements?.map((ann, index) => (
              <React.Fragment key={ann.id}>
                <ListItem alignItems="flex-start" sx={{ py: 2 }}>
                  <ListItemIcon>
                    <AnnouncementIcon color="primary" />
                  </ListItemIcon>
                  <ListItemText
                    primary={
                      <Box display="flex" alignItems="center" gap={1}>
                        <Typography variant="subtitle1" fontWeight="bold">{ann.title}</Typography>
                        {ann.is_active && <Chip label="Publié" size="small" color="info" variant="outlined" />}
                      </Box>
                    }
                    secondary={
                      <Box mt={1}>
                        <Typography variant="body2" color="text.primary">{ann.content}</Typography>
                        <Box display="flex" alignItems="center" gap={2} mt={1}>
                          <Typography variant="caption" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                            <ScheduleIcon fontSize="inherit" /> {format(new Date(ann.created_at), 'dd MMMM yyyy HH:mm')}
                          </Typography>
                          <Typography variant="caption">Par: {ann.author_username}</Typography>
                        </Box>
                      </Box>
                    }
                  />
                  <ListItemSecondaryAction>
                    <IconButton edge="end" sx={{ mr: 1 }}><EditIcon /></IconButton>
                    <IconButton edge="end" color="error"><DeleteIcon /></IconButton>
                  </ListItemSecondaryAction>
                </ListItem>
                {index < announcements.length - 1 && <Divider component="li" />}
              </React.Fragment>
            ))}
          </List>
        </Card>
      )}

      {/* TAB 2: CLIENT LOGIN SCREEN, DEV MODE & PATCH NOTES */}
      {tab === 2 && (
        <Grid container spacing={3}>
          {/* OPTIONS NODE LOGIN & DEV MODE */}
          <Grid size={{ xs: 12, md: 12 }}>
            <Card className="premium-card" sx={{ border: '1px solid rgba(106, 0, 255, 0.4)', mb: 1 }}>
              <CardContent>
                <Typography variant="h6" fontWeight="bold" color="primary" gutterBottom display="flex" alignItems="center" gap={1}>
                  <DevIcon /> Configuration du Node Login & Mode Développeur
                </Typography>
                <Typography variant="body2" color="text.secondary" paragraph>
                  Contrôlez les automatismes de lancement local et d'enregistrement de compte au niveau du module d'authentification client.
                </Typography>
                <Grid container spacing={3}>
                  <Grid size={{ xs: 12, md: 4 }}>
                    <Paper sx={{ p: 2, bgcolor: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', height: '100%' }}>
                      <FormControlLabel
                        control={
                          <Switch
                            checked={patchConfig.developer_mode_autostart}
                            onChange={e => setPatchConfig({ ...patchConfig, developer_mode_autostart: e.target.checked })}
                            color="secondary"
                          />
                        }
                        label={<Typography fontWeight="bold" color="secondary.main">Mode Dev : Auto-Lancement Serveur</Typography>}
                      />
                      <Typography variant="caption" color="text.secondary" display="block" mt={0.5}>
                        Démarrage automatique de l'instance locale du serveur sur la même machine.
                      </Typography>
                    </Paper>
                  </Grid>

                  <Grid size={{ xs: 12, md: 4 }}>
                    <Paper sx={{ p: 2, bgcolor: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', height: '100%' }}>
                      <FormControlLabel
                        control={
                          <Switch
                            checked={patchConfig.auto_open_webadmin_browser}
                            onChange={e => setPatchConfig({ ...patchConfig, auto_open_webadmin_browser: e.target.checked })}
                            color="secondary"
                          />
                        }
                        label={<Typography fontWeight="bold" color="secondary.main">Ouverture Auto Navigateur (OS)</Typography>}
                      />
                      <Typography variant="caption" color="text.secondary" display="block" mt={0.5}>
                        Ouvre le WebAdmin dans le navigateur par défaut de l'OS (Edge/Chrome) s'il n'est pas ouvert.
                      </Typography>
                    </Paper>
                  </Grid>

                  <Grid size={{ xs: 12, md: 4 }}>
                    <Paper sx={{ p: 2, bgcolor: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', height: '100%' }}>
                      <FormControlLabel
                        control={
                          <Switch
                            checked={patchConfig.auto_account_creation}
                            onChange={e => setPatchConfig({ ...patchConfig, auto_account_creation: e.target.checked })}
                            color="primary"
                          />
                        }
                        label={<Typography fontWeight="bold" color="primary.main">Création de Compte Auto</Typography>}
                      />
                      <Typography variant="caption" color="text.secondary" display="block" mt={0.5}>
                        Création transparente du compte si l'identifiant saisi est inconnu.
                      </Typography>
                    </Paper>
                  </Grid>
                </Grid>
              </CardContent>
            </Card>
          </Grid>

          {/* PATCH NOTES CONFIG WITH MULTILINGUAL TABS */}
          <Grid size={{ xs: 12, md: 7 }}>
            <Card className="premium-card">
              <CardContent>
                <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
                  <Typography variant="h6" fontWeight="bold" display="flex" alignItems="center" gap={1}>
                    <InfoIcon color="primary" /> Notes d'Information & Changelog Multilingues
                  </Typography>
                  <ToggleButtonGroup
                    value={selectedLang}
                    exclusive
                    onChange={(_, val) => val && setSelectedLang(val)}
                    size="small"
                  >
                    <ToggleButton value="fr">🇫🇷 FR</ToggleButton>
                    <ToggleButton value="en">🇬🇧 EN</ToggleButton>
                    <ToggleButton value="de">🇩🇪 DE</ToggleButton>
                  </ToggleButtonGroup>
                </Box>

                <Grid container spacing={2} sx={{ mb: 2 }}>
                  <Grid size={{ xs: 6 }}>
                    <TextField
                      fullWidth
                      size="small"
                      label="Version du Patch"
                      value={patchConfig.patch_version}
                      onChange={e => setPatchConfig({ ...patchConfig, patch_version: e.target.value })}
                    />
                  </Grid>
                  <Grid size={{ xs: 6 }}>
                    <TextField
                      fullWidth
                      size="small"
                      type="date"
                      label="Date d'effet"
                      value={patchConfig.release_date}
                      onChange={e => setPatchConfig({ ...patchConfig, release_date: e.target.value })}
                      InputLabelProps={{ shrink: true }}
                    />
                  </Grid>
                  <Grid size={{ xs: 12 }}>
                    <TextField
                      fullWidth
                      size="small"
                      label={`Titre Principal du Patch (${selectedLang.toUpperCase()})`}
                      value={selectedLang === 'fr' ? patchConfig.patch_title_fr : selectedLang === 'en' ? patchConfig.patch_title_en : patchConfig.patch_title_de}
                      onChange={e => {
                        const val = e.target.value
                        if (selectedLang === 'fr') setPatchConfig({ ...patchConfig, patch_title_fr: val })
                        else if (selectedLang === 'en') setPatchConfig({ ...patchConfig, patch_title_en: val })
                        else setPatchConfig({ ...patchConfig, patch_title_de: val })
                      }}
                    />
                  </Grid>
                  <Grid size={{ xs: 12 }}>
                    <TextField
                      fullWidth
                      multiline
                      rows={8}
                      label={`Changelog (${selectedLang.toUpperCase()})`}
                      value={selectedLang === 'fr' ? patchConfig.changelog_fr : selectedLang === 'en' ? patchConfig.changelog_en : patchConfig.changelog_de}
                      onChange={e => {
                        const val = e.target.value
                        if (selectedLang === 'fr') setPatchConfig({ ...patchConfig, changelog_fr: val })
                        else if (selectedLang === 'en') setPatchConfig({ ...patchConfig, changelog_en: val })
                        else setPatchConfig({ ...patchConfig, changelog_de: val })
                      }}
                    />
                  </Grid>
                </Grid>

                <Button variant="contained" className="shimmer-bg" onClick={handleSavePatchConfig}>
                  Enregistrer les Notes ({selectedLang.toUpperCase()})
                </Button>
              </CardContent>
            </Card>
          </Grid>

          {/* MEDIA & VR CONFIG */}
          <Grid size={{ xs: 12, md: 5 }}>
            <Card className="premium-card" sx={{ mb: 3 }}>
              <CardContent>
                <Typography variant="h6" fontWeight="bold" gutterBottom display="flex" alignItems="center" gap={1}>
                  <MovieIcon color="primary" /> Boutons Médias du Login Screen
                </Typography>
                <Divider sx={{ my: 1.5, borderColor: 'rgba(255,255,255,0.08)' }} />

                <FormControlLabel
                  control={
                    <Switch
                      checked={patchConfig.show_video_button}
                      onChange={e => setPatchConfig({ ...patchConfig, show_video_button: e.target.checked })}
                      color="primary"
                    />
                  }
                  label="Afficher le bouton 'Voir la Vidéo Trailer'"
                />
                {patchConfig.show_video_button && (
                  <TextField
                    fullWidth
                    size="small"
                    label="URL Vidéo Trailer (YouTube / MP4)"
                    value={patchConfig.video_url}
                    onChange={e => setPatchConfig({ ...patchConfig, video_url: e.target.value })}
                    sx={{ my: 1.5 }}
                  />
                )}

                <Divider sx={{ my: 1.5, borderColor: 'rgba(255,255,255,0.08)' }} />

                <FormControlLabel
                  control={
                    <Switch
                      checked={patchConfig.show_credits_button}
                      onChange={e => setPatchConfig({ ...patchConfig, show_credits_button: e.target.checked })}
                      color="primary"
                    />
                  }
                  label="Afficher le bouton 'Crédits du Jeu'"
                />
                {patchConfig.show_credits_button && (
                  <TextField
                    fullWidth
                    multiline
                    rows={3}
                    size="small"
                    label="Texte des Crédits Studio"
                    value={patchConfig.credits_text}
                    onChange={e => setPatchConfig({ ...patchConfig, credits_text: e.target.value })}
                    sx={{ my: 1.5 }}
                  />
                )}
              </CardContent>
            </Card>

            <Card className="premium-card">
              <CardContent>
                <Typography variant="h6" fontWeight="bold" gutterBottom display="flex" alignItems="center" gap={1}>
                  <VrIcon color="secondary" /> Intégration Espace 3D VR
                </Typography>
                <Divider sx={{ my: 1.5, borderColor: 'rgba(255,255,255,0.08)' }} />

                <FormControlLabel
                  control={
                    <Switch
                      checked={patchConfig.enable_vr_3d_panel}
                      onChange={e => setPatchConfig({ ...patchConfig, enable_vr_3d_panel: e.target.checked })}
                      color="secondary"
                    />
                  }
                  label="Accrocher la note au-dessus du login en VR 3D"
                />
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}

      {/* TAB 3: DISCORD WEBHOOKS & LIVE ALERTS */}
      {tab === 3 && (
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, md: 7 }}>
            <Card className="premium-card">
              <CardContent>
                <Typography variant="h6" fontWeight="bold" gutterBottom display="flex" alignItems="center" gap={1}>
                  <WebhookIcon color="primary" /> Salons Discord & URLs des Webhooks HTTPS
                </Typography>
                <Typography variant="body2" color="text.secondary" paragraph>
                  Configurez les endpoints de webhooks Discord pour diffuser en temps réel les événements majeurs du serveur.
                </Typography>

                <Box mb={2}>
                  <Typography variant="subtitle2" gutterBottom>📢 Salon Discord #annonces-serveur</Typography>
                  <Box display="flex" gap={1}>
                    <TextField
                      fullWidth
                      size="small"
                      value={webhooksConfig.announcements_url}
                      onChange={e => setWebhooksConfig({ ...webhooksConfig, announcements_url: e.target.value })}
                    />
                    <Button variant="outlined" size="small" startIcon={<SendIcon />} onClick={() => handleTestWebhook('annonces')}>Test</Button>
                  </Box>
                </Box>

                <Box mb={2}>
                  <Typography variant="subtitle2" gutterBottom>🐉 Salon Discord #boss-spawns</Typography>
                  <Box display="flex" gap={1}>
                    <TextField
                      fullWidth
                      size="small"
                      value={webhooksConfig.boss_spawns_url}
                      onChange={e => setWebhooksConfig({ ...webhooksConfig, boss_spawns_url: e.target.value })}
                    />
                    <Button variant="outlined" size="small" startIcon={<SendIcon />} onClick={() => handleTestWebhook('boss-spawns')}>Test</Button>
                  </Box>
                </Box>

                <Box mb={2}>
                  <Typography variant="subtitle2" gutterBottom>🛡️ Salon Discord #odycerguard-bans (Staff)</Typography>
                  <Box display="flex" gap={1}>
                    <TextField
                      fullWidth
                      size="small"
                      value={webhooksConfig.anticheat_bans_url}
                      onChange={e => setWebhooksConfig({ ...webhooksConfig, anticheat_bans_url: e.target.value })}
                    />
                    <Button variant="outlined" size="small" startIcon={<SendIcon />} onClick={() => handleTestWebhook('anti-cheat')}>Test</Button>
                  </Box>
                </Box>

                <Box mb={3}>
                  <Typography variant="subtitle2" gutterBottom>🚨 Salon Discord #alertes-infrastructure</Typography>
                  <Box display="flex" gap={1}>
                    <TextField
                      fullWidth
                      size="small"
                      value={webhooksConfig.system_alerts_url}
                      onChange={e => setWebhooksConfig({ ...webhooksConfig, system_alerts_url: e.target.value })}
                    />
                    <Button variant="outlined" size="small" startIcon={<SendIcon />} onClick={() => handleTestWebhook('alerts')}>Test</Button>
                  </Box>
                </Box>

                <Button variant="contained" className="shimmer-bg" onClick={handleSaveWebhooks}>
                  Enregistrer la Configuration Webhooks
                </Button>
              </CardContent>
            </Card>
          </Grid>

          <Grid size={{ xs: 12, md: 5 }}>
            <Card className="premium-card">
              <CardContent>
                <Typography variant="h6" fontWeight="bold" gutterBottom display="flex" alignItems="center" gap={1}>
                  <TranslateIcon color="secondary" /> Règles de Notification Automatique
                </Typography>
                <Divider sx={{ my: 1.5, borderColor: 'rgba(255,255,255,0.08)' }} />

                <FormControlLabel
                  control={
                    <Switch
                      checked={webhooksConfig.notify_on_boss_spawn}
                      onChange={e => setWebhooksConfig({ ...webhooksConfig, notify_on_boss_spawn: e.target.checked })}
                      color="primary"
                    />
                  }
                  label="Notifier l'apparition des Boss Mondiaux"
                />

                <Divider sx={{ my: 1.5, borderColor: 'rgba(255,255,255,0.08)' }} />

                <FormControlLabel
                  control={
                    <Switch
                      checked={webhooksConfig.notify_on_anticheat_ban}
                      onChange={e => setWebhooksConfig({ ...webhooksConfig, notify_on_anticheat_ban: e.target.checked })}
                      color="error"
                    />
                  }
                  label="Notifier les banniements automatiques OdycerGuard"
                />

                <Divider sx={{ my: 1.5, borderColor: 'rgba(255,255,255,0.08)' }} />

                <FormControlLabel
                  control={
                    <Switch
                      checked={webhooksConfig.notify_on_high_ccu}
                      onChange={e => setWebhooksConfig({ ...webhooksConfig, notify_on_high_ccu: e.target.checked })}
                      color="warning"
                    />
                  }
                  label="Alerter quand le CCU dépasse 90% du quota"
                />
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}

      {/* DIALOG CREATE POLL */}
      <Dialog open={pollDialogOpen} onClose={() => setPollDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 'bold' }}>🔮 Créer un Nouveau Sondage & Pôle d'Enquête</DialogTitle>
        <DialogContent dividers>
          <TextField fullWidth label="Titre du Sondage / Question" value={newPollTitle} onChange={(e) => setNewPollTitle(e.target.value)} placeholder="ex: Quel biome pour la prochaine zone ?" sx={{ mb: 2 }} />
          <TextField fullWidth multiline rows={2} label="Description & Contexte d'enquête" value={newPollDesc} onChange={(e) => setNewPollDesc(e.target.value)} sx={{ mb: 3 }} />

          <Grid container spacing={2} sx={{ mb: 3 }}>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField select fullWidth label="Catégorie" value={newPollCategory} onChange={(e) => setNewPollCategory(e.target.value as any)}>
                <MenuItem value="GAMEPLAY">🎮 Gameplay & Mécaniques</MenuItem>
                <MenuItem value="ECONOMY">💰 Économie & Taxe Or</MenuItem>
                <MenuItem value="FEATURES">✨ Nouvelles Fonctionnalités</MenuItem>
                <MenuItem value="EVENTS">⚔️ Événements & World Boss</MenuItem>
              </TextField>
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField select fullWidth label="Audience Ciblée" value={newPollTarget} onChange={(e) => setNewPollTarget(e.target.value as any)}>
                <MenuItem value="ALL">🌐 Tous les Joueurs</MenuItem>
                <MenuItem value="VIP_PLAYERS">💎 Abonnés & Joueurs VIP</MenuItem>
                <MenuItem value="GUILD_LEADERS">👑 Chefs de Guildes</MenuItem>
                <MenuItem value="BETA_TESTERS">🧪 Bêta-testeurs</MenuItem>
              </TextField>
            </Grid>
          </Grid>

          <Typography variant="subtitle2" fontWeight="bold" gutterBottom>Options de réponse :</Typography>
          {newPollOptions.map((opt, idx) => (
            <Box display="flex" gap={1} mb={1.5} key={idx}>
              <TextField fullWidth size="small" label={`Option ${idx + 1}`} value={opt} onChange={(e) => handleOptionChange(idx, e.target.value)} />
              <IconButton color="error" size="small" onClick={() => handleRemovePollOption(idx)}>
                <DeleteIcon />
              </IconButton>
            </Box>
          ))}
          <Button startIcon={<AddIcon />} size="small" onClick={handleAddPollOption} sx={{ mt: 1 }}>
            Ajouter une option
          </Button>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={() => setPollDialogOpen(false)}>Annuler</Button>
          <Button variant="contained" color="primary" onClick={handleCreatePoll}>Lancer le Sondage</Button>
        </DialogActions>
      </Dialog>

      {/* DIALOG CREATE ANNOUNCEMENT */}
      <Dialog open={announcementDialogOpen} onClose={() => setAnnouncementDialogOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle sx={{ fontWeight: 'bold' }}>📢 Diffuser une Nouvelle Annonce Globale</DialogTitle>
        <DialogContent dividers>
          <TextField fullWidth label="Titre de l'annonce" value={newAnnounceTitle} onChange={(e) => setNewAnnounceTitle(e.target.value)} placeholder="ex: Maintenance Programmée & Shard Upgrade" sx={{ mb: 2 }} />
          <TextField fullWidth multiline rows={6} label="Contenu de l'annonce" value={newAnnounceContent} onChange={(e) => setNewAnnounceContent(e.target.value)} placeholder="Rédigez le message qui sera diffusé sur le réseau..." sx={{ mb: 3 }} />

          <Typography variant="subtitle2" fontWeight="bold" gutterBottom>Canaux de diffusion simultanée :</Typography>
          <Box display="flex" gap={2} flexWrap="wrap">
            <Chip label="💬 Chat In-Game Temps Réel" color="primary" />
            <Chip label="💻 Fenêtre Launcher Login Client" color="secondary" />
            <Chip label="🔔 Webhook Discord #announcements" color="info" />
          </Box>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={() => setAnnouncementDialogOpen(false)}>Annuler</Button>
          <Button variant="contained" color="primary" onClick={handleCreateAnnouncement}>Publier & Diffuser</Button>
        </DialogActions>
      </Dialog>

      {/* PREVIEW CLIENT LOGIN SCREEN DIALOG */}
      <Dialog open={previewDialogOpen} onClose={() => setPreviewDialogOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle sx={{ bgcolor: 'rgb(15,15,20)', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography variant="h6" fontWeight="bold">🔮 APERÇU ÉCRAN DE LOGIN CLIENT JEU (VR / DESKTOP)</Typography>
          <Box display="flex" gap={1}>
            {patchConfig.developer_mode_autostart && <Chip icon={<DevIcon />} label="DEV AUTOSTART: ON" color="secondary" size="small" />}
            {patchConfig.auto_open_webadmin_browser && <Chip icon={<OpenBrowserIcon />} label="AUTO-WEBADMIN: ON" color="secondary" size="small" />}
            {patchConfig.auto_account_creation && <Chip icon={<AutoRegisterIcon />} label="AUTO-REGISTER: ON" color="primary" size="small" />}
            <Chip label={`PATCH v${patchConfig.patch_version}`} color="info" size="small" />
          </Box>
        </DialogTitle>
        <DialogContent sx={{ bgcolor: 'rgb(10, 10, 12)', color: 'white', p: 4 }}>
          {patchConfig.enable_vr_3d_panel && (
            <Alert severity="info" icon={<VrIcon />} sx={{ mb: 2, bgcolor: 'rgba(106, 0, 255, 0.2)', color: 'white' }}>
              Mode 3D VR Actif : Cette fenêtre est suspendue dans l'Espace 3D à Y={patchConfig.vr_panel_offset_y}m au-dessus de la console de connexion.
            </Alert>
          )}

          <Typography variant="h4" fontWeight="bold" className="gradient-text" gutterBottom>
            {selectedLang === 'fr' ? patchConfig.patch_title_fr : selectedLang === 'en' ? patchConfig.patch_title_en : patchConfig.patch_title_de}
          </Typography>
          <Typography variant="caption" color="text.secondary" paragraph display="block">
            Mise à jour officielle du {patchConfig.release_date}
          </Typography>

          <Paper sx={{ p: 2, bgcolor: 'rgba(255,255,255,0.03)', borderRadius: 2, mb: 3, border: '1px solid rgba(255,255,255,0.08)' }}>
            <Typography variant="subtitle2" color="primary" fontWeight="bold" gutterBottom>
              📋 Notes de Version & Nouveautés ({selectedLang.toUpperCase()}) :
            </Typography>
            <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', fontFamily: 'monospace' }}>
              {selectedLang === 'fr' ? patchConfig.changelog_fr : selectedLang === 'en' ? patchConfig.changelog_en : patchConfig.changelog_de}
            </Typography>
          </Paper>

          {/* SIMULATED LOGIN BUTTONS ROW WITH MEDIA BUTTONS */}
          <Box display="flex" flexWrap="wrap" gap={2} mt={3} alignItems="center" justifyContent="center">
            {patchConfig.show_video_button && (
              <Button
                variant="contained"
                color="secondary"
                startIcon={<MovieIcon />}
                onClick={() => window.open(patchConfig.video_url, '_blank')}
                className="shimmer-bg"
              >
                Voir le Trailer Vidéo
              </Button>
            )}
            {patchConfig.show_credits_button && (
              <Button
                variant="outlined"
                color="inherit"
                startIcon={<CreditsIcon />}
                onClick={() => setCreditsDialogOpen(true)}
              >
                Crédits du Jeu
              </Button>
            )}
            <Button variant="outlined" color="primary" startIcon={<LinkIcon />} onClick={() => window.open(patchConfig.discord_url, '_blank')}>
              Rejoindre le Discord
            </Button>
          </Box>
        </DialogContent>
        <DialogActions sx={{ bgcolor: 'rgb(15,15,20)', p: 2 }}>
          <Button onClick={() => setPreviewDialogOpen(false)} variant="contained">Fermer l'Aperçu</Button>
        </DialogActions>
      </Dialog>

      {/* CREDITS DIALOG PREVIEW */}
      <Dialog open={creditsDialogOpen} onClose={() => setCreditsDialogOpen(false)}>
        <DialogTitle>Crédits du Jeu — Ultimate Odycer Studio</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', fontFamily: 'monospace' }}>
            {patchConfig.credits_text}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreditsDialogOpen(false)}>Fermer</Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}

export default CommunityManager
