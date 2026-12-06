import { useState } from 'react'
import { Alert, Box, Button, Chip, Divider, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiService } from '../../services/api'
import { useAuth } from '../../contexts/AuthContext'
import type { SupportCrmAction } from '../../types/supportCrm'
import { format } from 'date-fns'

const statuses: Record<string, string> = { open: 'Ouvert', in_progress: 'En cours', waiting_player: 'Attente joueur', waiting_technical: 'Attente technique', resolved: 'Résolu', closed: 'Fermé' }

export default function SupportOperations() {
  const cache = useQueryClient()
  const { user, hasPermission } = useAuth()
  const query = useQuery({ queryKey: ['support-crm'], queryFn: () => apiService.getSupportCrm() })
  const [selected, setSelected] = useState<number | null>(null)
  const [search, setSearch] = useState('')
  const [note, setNote] = useState('')
  const [owner, setOwner] = useState<number | ''>('')
  const [next, setNext] = useState('')
  const [followup, setFollowup] = useState('')
  const [account, setAccount] = useState<number | ''>('')
  const [incidentTitle, setIncidentTitle] = useState('')
  const [incidentContext, setIncidentContext] = useState('')
  const [incident, setIncident] = useState<number | ''>('')
  const [resolution, setResolution] = useState('')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [evidence, setEvidence] = useState('')
  const [requestKey, setRequestKey] = useState(() => crypto.randomUUID())
  const [decision, setDecision] = useState('')
  const current = query.data?.tickets.find((ticket) => ticket.id === selected)
  const mutation = useMutation({
    mutationFn: (action: SupportCrmAction) => apiService.supportCrmAction(action),
    onSuccess: async (_, action) => {
      if (action.action === 'note') setNote('')
      if (action.action === 'compensation_request') { setRequestKey(crypto.randomUUID()); setReason(''); setEvidence(''); setAmount('') }
      await Promise.all([cache.invalidateQueries({ queryKey: ['support-crm'] }), cache.invalidateQueries({ queryKey: ['tickets'] }), cache.invalidateQueries({ queryKey: ['ticket'] })])
    },
  })
  const act = (action: string, fields: Partial<SupportCrmAction> = {}) => mutation.mutate({ action, ...(current ? { ticket_id: current.id, expected_revision: current.revision } : {}), ...fields })
  const disabled = mutation.isPending || query.isFetching || query.isError
  const active = current && !['resolved', 'closed'].includes(current.status)
  const openCase = (id: number) => {
    const ticket = query.data?.tickets.find((item) => item.id === id)
    if (!ticket) return
    setSelected(id); setOwner(ticket.assigned_to ?? ''); setNext(ticket.next_action); setAccount(ticket.player_id ?? '')
    setFollowup(ticket.next_followup_at ? format(new Date(ticket.next_followup_at * 1000), "yyyy-MM-dd'T'HH:mm") : '')
    setIncident(ticket.incident_id ?? ''); setNote(''); setDecision(''); mutation.reset()
  }
  if (query.isPending) return <Typography role="status">Chargement de l’organisation du support…</Typography>
  if (query.isError || !query.data) return <Alert severity="error" action={<Button onClick={() => query.refetch()}>Réessayer</Button>}>Organisation du support indisponible.</Alert>
  const data = query.data
  return <Stack gap={3}>
    <Typography variant="h5">Organisation & dossiers joueurs</Typography>
    <Typography color="text.secondary">Registre limité aux 200 derniers dossiers. Les notes internes sont réservées à l’équipe.</Typography>
    {mutation.isError && <Alert severity="error" action={<Button onClick={() => query.refetch()}>Actualiser</Button>}>Action refusée ou état modifié. Les textes sont conservés ; rechargez le dossier.</Alert>}
    <TextField label="Rechercher dans les dossiers" value={search} onChange={(event) => setSearch(event.target.value)} />
    <Box display="grid" gridTemplateColumns={{ xs: '1fr', md: 'minmax(220px, 1fr) 3fr' }} gap={3}>
      <Stack gap={1}>{data.tickets.filter((ticket) => `${ticket.subject} ${ticket.player_username} ${ticket.id}`.toLowerCase().includes(search.toLowerCase())).map((ticket) =>
        <Button key={ticket.id} variant={selected === ticket.id ? 'contained' : 'outlined'} disabled={mutation.isPending} onClick={() => openCase(ticket.id)} sx={{ justifyContent: 'flex-start', textAlign: 'left' }}>#{ticket.id} — {ticket.subject} · {statuses[ticket.status] ?? ticket.status}</Button>)}</Stack>
      <Stack gap={2}>
        {!current ? <Alert severity="info">Sélectionnez un dossier pour organiser sa prise en charge.</Alert> : <>
          <Typography variant="h6">#{current.id} — {current.player_username} <Chip label={statuses[current.status] ?? current.status} size="small" /></Typography>
          <Typography>{current.description}</Typography>
          <Paper variant="outlined" sx={{ p: 2 }}><Stack gap={2}>
            <Typography fontWeight="bold">Responsabilité et prochaine action</Typography>
            <TextField select label="Responsable du dossier" value={owner} onChange={(event) => setOwner(event.target.value ? Number(event.target.value) : '')}><MenuItem value="">Non attribué</MenuItem>{data.staff.map((staff) => <MenuItem key={staff.id} value={staff.id}>{staff.username}</MenuItem>)}</TextField>
            <TextField label="Prochaine action" value={next} onChange={(event) => setNext(event.target.value)} inputProps={{ maxLength: 4000 }} />
            <TextField type="datetime-local" label="Prochaine relance" InputLabelProps={{ shrink: true }} value={followup} onChange={(event) => setFollowup(event.target.value)} />
            <Button disabled={disabled} onClick={() => act('assign', { assigned_to: owner || null, next_action: next, next_followup_at: followup ? Math.floor(new Date(followup).getTime() / 1000) : null })}>Enregistrer la prise en charge</Button>
            <Stack direction="row" flexWrap="wrap" gap={1}>{['open', 'in_progress', 'waiting_player', 'waiting_technical'].map((status) => <Button key={status} disabled={disabled || !active || current.status === status} onClick={() => act('workflow', { status })}>{statuses[status]}</Button>)}</Stack>
          </Stack></Paper>
          <Paper variant="outlined" sx={{ p: 2 }}><Stack gap={2}>
            <Typography fontWeight="bold">Identité persistante du compte</Typography>
            <TextField select label="Compte du joueur" value={account} disabled={current.player_id !== null} onChange={(event) => setAccount(Number(event.target.value))}>{data.accounts.map((player) => <MenuItem key={player.id} value={player.id}>#{player.id} — {player.username}</MenuItem>)}</TextField>
            {current.player_id === null && <Button disabled={disabled || !account} onClick={() => act('bind_account', { player_id: Number(account) })}>Relier ce compte</Button>}
            {data.characters.filter((character) => character.player_id === current.player_id).map((character) => <Typography key={character.id}>Personnage #{character.id} — {character.name}, niveau {character.level}</Typography>)}
            <Typography variant="subtitle2">Demandes du même compte</Typography>
            {current.player_id === null ? <Typography>Reliez un compte pour retrouver ses demandes.</Typography> : data.tickets.filter((ticket) => ticket.player_id === current.player_id && ticket.id !== current.id).map((ticket) => <Button key={ticket.id} onClick={() => openCase(ticket.id)}>#{ticket.id} — {ticket.subject}</Button>)}
          </Stack></Paper>
          <Paper variant="outlined" sx={{ p: 2 }}><Stack gap={2}>
            <Typography fontWeight="bold">Notes internes — équipe uniquement</Typography>
            {data.notes.filter((item) => item.ticket_id === current.id).map((item) => <Box key={item.id}><Typography variant="caption">{item.author ?? `Staff #${item.actor_id}`}</Typography><Typography sx={{ whiteSpace: 'pre-wrap' }}>{item.content}</Typography></Box>)}
            <TextField label="Nouvelle note interne" multiline minRows={2} value={note} onChange={(event) => setNote(event.target.value)} inputProps={{ maxLength: 4000 }} />
            <Button disabled={disabled || !note.trim()} onClick={() => act('note', { content: note })}>Ajouter la note interne</Button>
          </Stack></Paper>
          <Paper variant="outlined" sx={{ p: 2 }}><Stack gap={2}>
            <Typography fontWeight="bold">Incident collectif</Typography>
            <TextField select label="Incident associé" value={incident} onChange={(event) => setIncident(event.target.value ? Number(event.target.value) : '')}><MenuItem value="">Aucun incident</MenuItem>{data.incidents.map((item) => <MenuItem key={item.id} value={item.id}>#{item.id} — {item.title} ({item.state})</MenuItem>)}</TextField>
            <Button disabled={disabled || !active} onClick={() => act('incident_link', { incident_id: incident || null })}>Associer l’incident</Button>
            <TextField label="Solution commune de l’incident" value={resolution} onChange={(event) => setResolution(event.target.value)} multiline />
            <Button disabled={disabled || !incident || !resolution.trim()} onClick={() => act('incident_resolve', { incident_id: Number(incident), content: resolution })}>Résoudre les dossiers liés</Button>
          </Stack></Paper>
          <Paper variant="outlined" sx={{ p: 2 }}><Stack gap={2}>
            <Typography fontWeight="bold">Compensation du compte en gems</Typography>
            <TextField type="number" label="Montant de la compensation" value={amount} onChange={(event) => setAmount(event.target.value)} inputProps={{ min: 1, max: 1000 }} />
            <TextField label="Motif de compensation" value={reason} onChange={(event) => setReason(event.target.value)} multiline />
            <TextField label="Preuves de la demande" value={evidence} onChange={(event) => setEvidence(event.target.value)} multiline />
            <Button disabled={disabled || current.player_id === null || !reason.trim() || !evidence.trim() || Number(amount) < 1 || Number(amount) > 1000} onClick={() => act('compensation_request', { amount: Number(amount), content: reason, evidence, request_key: requestKey })}>Demander la compensation</Button>
            <TextField label="Motif de décision du responsable" value={decision} onChange={(event) => setDecision(event.target.value)} multiline />
            {data.compensations.filter((item) => item.ticket_id === current.id).map((item) => <Box key={item.id}>
              <Typography>Demande #{item.id} — {item.amount} gems · {item.state}{item.ledger_id ? ` · reçu #${item.ledger_id}` : ''}</Typography>
              <Typography>{item.reason}</Typography><Typography variant="body2">Preuves : {item.evidence}</Typography>
              {item.state === 'pending' && <Stack direction="row" gap={1}><Button disabled={disabled || !decision.trim() || !hasPermission('admin') || user?.id === item.requested_by} onClick={() => act('compensation_decide', { compensation_id: item.id, content: decision, approve: true })}>Approuver #{item.id}</Button><Button disabled={disabled || !decision.trim() || !hasPermission('admin') || user?.id === item.requested_by} onClick={() => act('compensation_decide', { compensation_id: item.id, content: decision, approve: false })}>Refuser #{item.id}</Button></Stack>}
              {item.decision_reason && <Typography>Décision : {item.decision_reason}</Typography>}
            </Box>)}
          </Stack></Paper>
          <Typography fontWeight="bold">Chronologie du dossier</Typography>
          {data.events.filter((item) => item.ticket_id === current.id).map((item) => <Typography key={item.id}>{new Date(item.created_at * 1000).toLocaleString('fr-FR')} · {item.kind} · {item.detail}</Typography>)}
        </>}
      </Stack>
    </Box>
    <Divider />
    <Typography variant="h6">Créer un incident partagé</Typography>
    <TextField label="Titre de l’incident" value={incidentTitle} onChange={(event) => setIncidentTitle(event.target.value)} inputProps={{ maxLength: 256 }} />
    <TextField label="Contexte : serveur, zone ou version" value={incidentContext} onChange={(event) => setIncidentContext(event.target.value)} multiline />
    <Button disabled={disabled || !incidentTitle.trim() || !incidentContext.trim()} onClick={() => act('incident_create', { title: incidentTitle, context: incidentContext })}>Créer l’incident collectif</Button>
  </Stack>
}
