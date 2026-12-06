import React, { useState } from 'react'
import {
  Box,
  Typography,
  Grid,
  Card,
  CardContent,
  Chip,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  IconButton,
  TextField,
  InputAdornment,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Tabs,
  Tab,
  Alert,
  MenuItem,
} from '@mui/material'
import {
  Search as SearchIcon,
  OpenInNew as ViewIcon,
  BugReport as BugIcon,
  Support as SupportIcon,
  ReportProblem as IncidenceIcon,
  Send as SendIcon,
  Close as CloseIcon,
  Extension as AddonIcon,
  ConfirmationNumber as TicketIcon,
  Feedback as FeedbackIcon,
  Refresh as RefreshIcon,
} from '@mui/icons-material'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { apiService } from '../../services/api'
import { format } from 'date-fns'
import ServerAddonsHub from './ServerAddonsHub'
import FeedbackInbox from './FeedbackInbox'
import SupportOperations from './SupportOperations'
import type { Ticket } from '../../types/api'

const SupportTickets: React.FC = () => {
  const queryClient = useQueryClient()
  const [activeTab, setActiveTab] = useState(0)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [detailOpen, setDetailOpen] = React.useState(false)
  const [reply, setReply] = React.useState('')
  const [reason, setReason] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<Ticket['status'] | ''>('')
  const [priority, setPriority] = useState<Ticket['priority'] | ''>('')
  const draft = useMutation({ mutationFn: (id: number) => apiService.getSupportAiDraft(id) })
  
  const { data: tickets, isLoading, isError, refetch: refetchTickets } = useQuery({
    queryKey: ['tickets'],
    queryFn: () => apiService.getTickets(),
  })

  const detail = useQuery({
    queryKey: ['ticket', selectedId],
    queryFn: () => apiService.getTicket(selectedId!),
    enabled: detailOpen && selectedId !== null,
  })
  const selectedTicket = detail.isError ? undefined : detail.data

  const replyMutation = useMutation({
    mutationFn: ({ id, content }: { id: number, content: string }) => 
      apiService.commentOnTicket(id, content),
    onSuccess: async (_, variables) => {
      setReply('')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['tickets'] }),
        queryClient.invalidateQueries({ queryKey: ['ticket', variables.id] }),
      ])
    }
  })

  const resolveMutation = useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => apiService.resolveTicket(id, reason),
    onSuccess: async (_, variables) => {
      setReason('')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['tickets'] }),
        queryClient.invalidateQueries({ queryKey: ['ticket', variables.id] }),
      ])
    }
  })

  const handleViewTicket = (ticket: Ticket) => {
    setSelectedId(ticket.id)
    setReply('')
    setReason('')
    replyMutation.reset()
    resolveMutation.reset()
    draft.reset()
    setDetailOpen(true)
  }

  const handleSendReply = () => {
    if (selectedTicket && reply.trim()) {
      replyMutation.mutate({ id: selectedTicket.id, content: reply.trim() })
    }
  }

  const openCount = tickets?.filter((ticket) => ticket.status === 'open').length ?? 0
  const inProgressCount = tickets?.filter((ticket) => ticket.status === 'in_progress').length ?? 0
  const resolvedCount = tickets?.filter((ticket) => ticket.status === 'resolved').length ?? 0
  const visibleTickets = isError ? [] : (tickets ?? []).filter((ticket) => {
    const text = `${ticket.id} ${ticket.subject} ${ticket.player_username} ${ticket.description}`.toLocaleLowerCase('fr')
    return text.includes(search.trim().toLocaleLowerCase('fr')) &&
      (!status || ticket.status === status) && (!priority || ticket.priority === priority)
  })
  const relatedTickets = !isError && selectedTicket?.player_username
    ? (tickets ?? []).filter((ticket) => ticket.player_username === selectedTicket.player_username && ticket.id !== selectedTicket.id)
    : []
  const mutationPending = replyMutation.isPending || resolveMutation.isPending
  const canAct = !!selectedTicket && !detail.isFetching && !mutationPending &&
    ['open', 'in_progress', 'waiting_player', 'waiting_technical'].includes(selectedTicket.status)
  const closeDetail = () => { if (!mutationPending) setDetailOpen(false) }

  const ticketDate = (value: Ticket['created_at']) => {
    const timestamp = typeof value === 'number' && value < 1_000_000_000_000 ? value * 1000 : value
    return new Date(timestamp)
  }
  const displayDate = (value: Ticket['created_at']) => {
    const date = ticketDate(value)
    return Number.isNaN(date.getTime()) ? 'Date indisponible' : format(date, 'dd/MM/yyyy HH:mm')
  }

  const getPriorityChip = (priority: Ticket['priority']) => {
    switch (priority) {
      case 'critical': return <Chip label="Critique" size="small" color="error" />
      case 'urgent': return <Chip label="Urgente" size="small" color="error" />
      case 'high': return <Chip label="Haute" size="small" color="error" />
      case 'medium': return <Chip label="Moyenne" size="small" color="warning" />
      case 'low': return <Chip label="Basse" size="small" color="info" />
      default: return null
    }
  }

  const getStatusChip = (status: Ticket['status']) => {
    switch (status) {
      case 'open': return <Chip label="Ouvert" size="small" color="error" variant="outlined" />
      case 'in_progress': return <Chip label="En cours" size="small" color="warning" variant="outlined" />
      case 'waiting_player': return <Chip label="Attente joueur" size="small" color="warning" variant="outlined" />
      case 'waiting_technical': return <Chip label="Attente technique" size="small" color="warning" variant="outlined" />
      case 'resolved': return <Chip label="Résolu" size="small" color="success" variant="outlined" />
      case 'closed': return <Chip label="Fermé" size="small" color="default" variant="outlined" />
      default: return null
    }
  }

  const getCategoryIcon = (category: Ticket['category']) => {
    switch (category) {
      case 'bug': return <BugIcon fontSize="small" sx={{ mr: 1, color: '#f44336' }} />
      case 'support': return <SupportIcon fontSize="small" sx={{ mr: 1, color: '#2196f3' }} />
      case 'incidence': return <IncidenceIcon fontSize="small" sx={{ mr: 1, color: '#ff9800' }} />
      default: return null
    }
  }

  return (
    <Box sx={{ p: 3 }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Box>
          <Typography variant="h4" fontWeight="700" className="gradient-text">Assistance & Support</Typography>
          <Typography variant="body2" color="text.secondary">
            Dossiers joueurs, échanges et suivi des demandes de l’instance.
          </Typography>
        </Box>
      </Box>

      <Paper sx={{ mb: 3, bgcolor: 'rgba(255, 255, 255, 0.03)' }}>
        <Tabs
          value={activeTab}
          onChange={(_, val) => setActiveTab(val)}
          indicatorColor="primary"
          textColor="primary"
          variant="scrollable"
          scrollButtons="auto"
        >
          <Tab icon={<TicketIcon />} label="Tickets Assistance & Bugs" />
          <Tab icon={<FeedbackIcon />} label="Signalements & Idées" />
          <Tab icon={<AddonIcon />} label="Addons Serveur & Émulation Jeux Disparus" />
          <Tab icon={<SupportIcon />} label="Organisation & dossiers joueurs" />
        </Tabs>
      </Paper>

      {activeTab === 0 && (
        <>
          <Grid container spacing={3} mb={4}>
            <Grid size={{ xs: 12, md: 4 }}>
              <Card className="premium-card" sx={{ borderLeft: '5px solid #f44336 !important' }}>
                <CardContent>
                  <Typography variant="subtitle2" color="error" fontWeight="bold">Tickets Ouverts</Typography>
                  <Typography variant="h3" className="gradient-text">{isLoading || isError ? '—' : openCount}</Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid size={{ xs: 12, md: 4 }}>
              <Card className="premium-card" sx={{ borderLeft: '5px solid #ff9800 !important' }}>
                <CardContent>
                  <Typography variant="subtitle2" color="warning.main" fontWeight="bold">En Cours</Typography>
                  <Typography variant="h3" className="gradient-text">{isLoading || isError ? '—' : inProgressCount}</Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid size={{ xs: 12, md: 4 }}>
              <Card className="premium-card" sx={{ borderLeft: '5px solid #4caf50 !important' }}>
                <CardContent>
                  <Typography variant="subtitle2" color="success.main" fontWeight="bold">Résolus</Typography>
                  <Typography variant="h3" className="gradient-text">{isLoading || isError ? '—' : resolvedCount}</Typography>
                </CardContent>
              </Card>
            </Grid>
          </Grid>

          {isError && (
            <Alert severity="error" sx={{ mb: 3 }}>
              Registre des tickets indisponible. Aucun ticket ni compteur n’a été substitué.
            </Alert>
          )}

          <Card className="premium-card">
            <CardContent>
              <Box display="flex" gap={2} alignItems="center" flexWrap="wrap" mb={3}>
                <TextField
                  placeholder="Rechercher un ticket..."
                  label="Rechercher un dossier"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  size="small"
                  sx={{ flex: 1, minWidth: 220 }}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon color="action" />
                      </InputAdornment>
                    ),
                  }}
                />
                <TextField select label="Statut" size="small" value={status} onChange={(event) => setStatus(event.target.value as typeof status)} sx={{ minWidth: 150 }}>
                  <MenuItem value="">Tous les statuts</MenuItem>
                  <MenuItem value="open">Ouvert</MenuItem>
                  <MenuItem value="in_progress">En cours</MenuItem>
                  <MenuItem value="waiting_player">Attente joueur</MenuItem>
                  <MenuItem value="waiting_technical">Attente technique</MenuItem>
                  <MenuItem value="resolved">Résolu</MenuItem>
                  <MenuItem value="closed">Fermé</MenuItem>
                </TextField>
                <TextField select label="Priorité" size="small" value={priority} onChange={(event) => setPriority(event.target.value as typeof priority)} sx={{ minWidth: 150 }}>
                  <MenuItem value="">Toutes les priorités</MenuItem>
                  <MenuItem value="critical">Critique</MenuItem>
                  <MenuItem value="urgent">Urgente</MenuItem>
                  <MenuItem value="high">Haute</MenuItem>
                  <MenuItem value="medium">Moyenne</MenuItem>
                  <MenuItem value="low">Basse</MenuItem>
                </TextField>
                <Button onClick={() => refetchTickets()} disabled={isLoading} startIcon={<RefreshIcon />}>Actualiser</Button>
              </Box>
              {!isLoading && !isError && <Typography variant="body2" color="text.secondary" mb={2}>{visibleTickets.length} dossier(s) affiché(s) sur {tickets?.length ?? 0}</Typography>}

              <TableContainer component={Paper} elevation={0} sx={{ bgcolor: 'transparent' }}>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ color: 'text.secondary' }}>ID / Sujet</TableCell>
                      <TableCell sx={{ color: 'text.secondary' }}>Joueur</TableCell>
                      <TableCell sx={{ color: 'text.secondary' }}>Catégorie</TableCell>
                      <TableCell sx={{ color: 'text.secondary' }}>Priorité</TableCell>
                      <TableCell sx={{ color: 'text.secondary' }}>Statut</TableCell>
                      <TableCell sx={{ color: 'text.secondary' }}>Date</TableCell>
                      <TableCell align="right" sx={{ color: 'text.secondary' }}>Actions</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {visibleTickets.map((t) => (
                      <TableRow key={t.id} hover>
                        <TableCell>
                          <Typography variant="subtitle2" fontWeight="bold">#{t.id} - {t.subject}</Typography>
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2">{t.player_username || `Joueur #${t.player_id}`}</Typography>
                        </TableCell>
                        <TableCell>
                          <Box display="flex" alignItems="center">
                            {getCategoryIcon(t.category)}
                            <Typography variant="body2" sx={{ textTransform: 'capitalize' }}>{t.category}</Typography>
                          </Box>
                        </TableCell>
                        <TableCell>{getPriorityChip(t.priority)}</TableCell>
                        <TableCell>{getStatusChip(t.status)}</TableCell>
                        <TableCell>{displayDate(t.created_at)}</TableCell>
                        <TableCell align="right">
                          <IconButton aria-label={`Ouvrir le dossier #${t.id}`} size="small" onClick={() => handleViewTicket(t)}>
                            <ViewIcon fontSize="small" />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                    ))}
                    {isLoading && <TableRow><TableCell colSpan={7}>Chargement des dossiers…</TableCell></TableRow>}
                    {!isLoading && !isError && visibleTickets.length === 0 && <TableRow><TableCell colSpan={7}>Aucun dossier ne correspond aux filtres.</TableCell></TableRow>}
                  </TableBody>
                </Table>
              </TableContainer>
            </CardContent>
          </Card>
        </>
      )}

      {activeTab === 1 && <FeedbackInbox />}
      {activeTab === 2 && <ServerAddonsHub />}
      {activeTab === 3 && <SupportOperations />}

      <Dialog
        open={detailOpen}
        onClose={closeDetail}
        fullWidth
        maxWidth="md"
        sx={{ zIndex: (theme) => theme.zIndex.modal + 200 }}
        slotProps={{
          paper: {
            sx: {
              background: '#18181b',
              backgroundImage: 'none',
              m: { xs: 1.5, sm: 4 },
              width: { xs: 'calc(100% - 24px)', sm: 'calc(100% - 64px)' },
              maxHeight: { xs: 'calc(100dvh - 24px)', sm: 'calc(100dvh - 64px)' },
            },
          },
        }}
      >
        <DialogTitle>
          <Box display="flex" justifyContent="space-between" alignItems="center" gap={2}>
            <Typography variant="h6">{selectedTicket ? `#${selectedTicket.id} — ${selectedTicket.subject}` : `Dossier #${selectedId}`}</Typography>
            <IconButton aria-label="Fermer" disabled={mutationPending} onClick={closeDetail}><CloseIcon /></IconButton>
          </Box>
        </DialogTitle>
        <DialogContent dividers>
          {detail.isLoading && <Typography role="status">Chargement du dossier et de son historique…</Typography>}
          {detail.isError && <Alert severity="error" action={<Button onClick={() => detail.refetch()}>Réessayer</Button>}>Dossier indisponible. Les actions sont suspendues.</Alert>}
          {(replyMutation.isError || resolveMutation.isError) && <Alert severity="error" sx={{ mb: 2 }} action={<Button onClick={() => detail.refetch()}>Actualiser le dossier</Button>}>L’action n’a pas été confirmée par le serveur. Votre texte est conservé ; actualisez le dossier avant de réessayer.</Alert>}
          {selectedTicket && (
            <Box display="flex" flexDirection="column" gap={2}>
              <Box display="flex" gap={1} flexWrap="wrap">
                {getPriorityChip(selectedTicket.priority)}
                {getStatusChip(selectedTicket.status)}
                <Chip label={selectedTicket.category} variant="outlined" size="small" />
              </Box>
              <Typography variant="body2" color="text.secondary">
                Signalé par {selectedTicket.player_username || `Joueur #${selectedTicket.player_id}`}
              </Typography>
              <Typography sx={{ whiteSpace: 'pre-wrap' }}>{selectedTicket.description}</Typography>
              <Typography variant="subtitle1" fontWeight="bold">Historique des échanges</Typography>
              {selectedTicket.comments?.map((comment) => (
                <Paper key={comment.id} variant="outlined" sx={{ p: 2 }}>
                  <Typography variant="body2" color="text.secondary">{comment.author_username} · {displayDate(comment.created_at)}</Typography>
                  <Typography sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{comment.content}</Typography>
                </Paper>
              ))}
              {selectedTicket.comments?.length === 0 && <Typography color="text.secondary">Aucun échange enregistré.</Typography>}
              {!selectedTicket.comments && <Alert severity="warning">Historique absent de la réponse du serveur.</Alert>}
              <Typography variant="subtitle1" fontWeight="bold">Autres demandes de ce joueur</Typography>
              {isError ? <Alert severity="warning">Tickets associés indisponibles.</Alert> : relatedTickets.length === 0
                ? <Typography color="text.secondary">Aucune autre demande dans le registre chargé.</Typography>
                : relatedTickets.map((ticket) => <Button key={ticket.id} disabled={mutationPending} onClick={() => handleViewTicket(ticket)} sx={{ justifyContent: 'flex-start' }}>#{ticket.id} — {ticket.subject}</Button>)}
              {!canAct && !mutationPending && !detail.isFetching && <Alert severity="info">Ce dossier est résolu ou fermé. Les échanges restent consultables.</Alert>}
              <TextField
                label="Réponse de l'équipe"
                value={reply}
                onChange={(event) => setReply(event.target.value)}
                multiline
                minRows={4}
                inputProps={{ maxLength: 4000 }}
                disabled={!canAct}
                helperText="La réponse sera ajoutée aux échanges du joueur."
              />
              <Button disabled={!canAct || draft.isPending} onClick={() => draft.mutate(selectedTicket.id)}>Préparer avec l’assistant local</Button>
              {draft.isPending && <Typography role="status">Analyse locale du dossier…</Typography>}
              {draft.isError && <Alert severity="warning">L’assistant local n’a pas répondu.</Alert>}
              {draft.data && !draft.data.available && <Alert severity="info">{draft.data.reason ?? 'Assistant local indisponible.'}</Alert>}
              {draft.data?.available && <Paper variant="outlined" sx={{ p: 2 }}>
                <Typography fontWeight="bold">Proposition à relire · {draft.data.suggested_category}</Typography>
                <Typography>{draft.data.summary}</Typography>
                <Typography sx={{ whiteSpace: 'pre-wrap', mt: 1 }}>{draft.data.draft_reply}</Typography>
                <Button disabled={!canAct} onClick={() => setReply(draft.data?.draft_reply ?? '')}>Utiliser ce brouillon</Button>
              </Paper>}
              <TextField label="Motif de résolution" value={reason} onChange={(event) => setReason(event.target.value)} multiline minRows={2} inputProps={{ maxLength: 4000 }} disabled={!canAct} helperText="Décrivez la solution apportée avant de marquer le dossier résolu. Ce motif restera dans l’historique." />
            </Box>
          )}
        </DialogContent>
        <DialogActions sx={{ flexWrap: 'wrap', gap: 1, p: 2, '& > :not(style) ~ :not(style)': { ml: 0 } }}>
          <Button
            onClick={() => selectedTicket && resolveMutation.mutate({ id: selectedTicket.id, reason: reason.trim() })}
            disabled={!canAct || !reason.trim()}
            color="success"
            sx={{ flex: { xs: '1 1 100%', sm: '0 0 auto' } }}
          >
            Marquer résolu
          </Button>
          <Button
            onClick={handleSendReply}
            disabled={!canAct || !reply.trim()}
            variant="contained"
            startIcon={<SendIcon />}
            sx={{ flex: { xs: '1 1 100%', sm: '0 0 auto' } }}
          >
            Envoyer la réponse
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}

export default SupportTickets
