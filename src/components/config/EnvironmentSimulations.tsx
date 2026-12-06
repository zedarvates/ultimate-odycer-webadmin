import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  Divider, FormControl, FormControlLabel, IconButton, InputLabel, MenuItem, Select, Stack, Switch,
  Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography } from '@mui/material'
import BookmarkAdd from '@mui/icons-material/BookmarkAdd'
import Pause from '@mui/icons-material/Pause'
import PlayArrow from '@mui/icons-material/PlayArrow'
import Refresh from '@mui/icons-material/Refresh'
import Restore from '@mui/icons-material/Restore'
import Stop from '@mui/icons-material/Stop'
import { useAuth } from '../../contexts/AuthContext'
import { environmentSimulations } from '../../services/environmentSimulations'
import type { EnvironmentAction, EnvironmentAudience, EnvironmentLoaded, EnvironmentOptions,
  EnvironmentReceipt, EnvironmentScope, EnvironmentSimulation, EnvironmentStart } from '../../services/environmentSimulations'
import type { EnvironmentAdmission } from '../../services/environmentSimulations'

type PendingOperation = { id: string; boot: string; session: number; execute: () => Promise<EnvironmentReceipt> }
type LocalReceipt = EnvironmentReceipt | { state: 'unknown'; request_id: string }
const scopeKey = (value: EnvironmentScope) => `${value.world}:${value.zone}:${value.partition}`
const statusLabels = { running: 'En cours', paused: 'Suspendue', closing: 'Fermeture', ended: 'Terminee' }
const limits: Array<{ key: Exclude<keyof EnvironmentOptions, 'visual_enabled'>; label: string; max: number }> = [
  { key: 'ttl_seconds', label: 'Duree (secondes)', max: 3600 },
  { key: 'max_changed_objects', label: 'Objets touches', max: 256 },
  { key: 'max_simulations', label: 'Simulations simultanees', max: 16 },
  { key: 'max_checkpoints', label: 'Points de controle', max: 4 },
  { key: 'max_participants', label: 'Participants', max: 64 },
]

export default function EnvironmentSimulations() {
  const { hasPermission, user } = useAuth()
  const allowed = hasPermission('admin')
  const identity = `${user?.id ?? 'none'}:${user?.role ?? 'none'}:${allowed}`
  const identityRef = useRef(identity), session = useRef(0)
  if (identityRef.current !== identity) { identityRef.current = identity; session.current++ }
  const allowedRef = useRef(allowed)
  allowedRef.current = allowed
  const mounted = useRef(true), epoch = useRef(0), inFlight = useRef(false)
  const [data, setData] = useState<EnvironmentLoaded | null>(null)
  const [draft, setDraft] = useState<EnvironmentOptions | null>(null)
  const [validated, setValidated] = useState<string | null>(null)
  const [loading, setLoading] = useState(false), [writing, setWriting] = useState(false)
  const [error, setError] = useState(''), [receipt, setReceipt] = useState<LocalReceipt | null>(null)
  const [pending, setPending] = useState<PendingOperation | null>(null)
  const [zoneKey, setZoneKey] = useState(''), [audienceKind, setAudienceKind] = useState<EnvironmentAudience['kind']>('zone')
  const [recipient, setRecipient] = useState('')
  const [admission, setAdmission] = useState<EnvironmentAdmission>('live')
  const [confirmation, setConfirmation] = useState<{ layer: EnvironmentSimulation; action: 'restore' | 'end' } | null>(null)
  const unresolved = receipt?.state === 'queued' || receipt?.state === 'unknown'
  const locked = loading || writing || unresolved
  const ready = allowed && data?.catalog.visual_ready === true
  const fingerprint = data && draft ? `${data.catalog.boot_id}:${data.config.revision}:${JSON.stringify(draft)}` : ''

  const load = useCallback(async () => {
    if (!allowedRef.current) return
    const requestEpoch = ++epoch.current
    setLoading(true); setError(''); setValidated(null)
    try {
      const value = await environmentSimulations.load()
      if (!mounted.current || !allowedRef.current || requestEpoch !== epoch.current) return
      setData(value); setDraft({ ...value.config.options })
      setZoneKey(previous => value.catalog.zones.some(zone => scopeKey(zone) === previous) ? previous
        : value.catalog.zones[0] ? scopeKey(value.catalog.zones[0]) : '')
    } catch {
      if (mounted.current && allowedRef.current && requestEpoch === epoch.current) {
        setData(null); setError('Serveur indisponible ou contrat incompatible.'); setValidated(null)
      }
    } finally { if (mounted.current && requestEpoch === epoch.current) setLoading(false) }
  }, [])
  useEffect(() => {
    mounted.current = true
    setData(null); setDraft(null); setPending(null); setReceipt(null); setConfirmation(null); setValidated(null)
    if (allowed) void load()
    else epoch.current++
    return () => { mounted.current = false; epoch.current++ }
  }, [allowed, identity, load])

  const current = () => mounted.current && allowedRef.current
  async function adopt(result: EnvironmentReceipt) {
    if (!current()) return
    setReceipt(result)
    if (result.state === 'refused') setValidated(null)
    if (result.state === 'applied') await load()
  }
  async function execute(operation: PendingOperation) {
    if (!ready || inFlight.current || !current() || operation.session !== session.current || data?.catalog.boot_id !== operation.boot) return
    inFlight.current = true; setWriting(true); setError(''); setPending(operation)
    try { const result = await operation.execute(); if (operation.session === session.current) await adopt(result) }
    catch { if (current() && operation.session === session.current) setReceipt({ state: 'unknown', request_id: operation.id }) }
    finally { inFlight.current = false; if (mounted.current) setWriting(false) }
  }
  async function submit(make: (id: string) => () => Promise<EnvironmentReceipt>) {
    if (!ready || locked || inFlight.current || !data || !current()) return
    const id = crypto.randomUUID().replaceAll('-', '')
    await execute({ id, boot: data.catalog.boot_id, session: session.current, execute: make(id) })
  }
  async function validate() {
    if (!ready || locked || inFlight.current || !data || !draft) return
    inFlight.current = true; setWriting(true); setError(''); setValidated(null)
    const expected = fingerprint
    const owner = session.current
    try {
      const result = await environmentSimulations.validate(data.config.revision, draft)
      if (!current() || owner !== session.current) return
      if (result.valid && result.revision_matches) setValidated(expected)
      else setError('Validation refusee. Rechargez la revision du serveur.')
    } catch { if (current() && owner === session.current) setError('Validation refusee. Verifiez les bornes et la revision du serveur.') }
    finally { inFlight.current = false; if (mounted.current) setWriting(false) }
  }
  async function checkStatus() {
    if (!pending || pending.session !== session.current || inFlight.current || !current()) return
    inFlight.current = true; setWriting(true); setError('')
    try { const result = await environmentSimulations.status(pending.id); if (pending.session === session.current) await adopt(result) }
    catch { if (current() && pending.session === session.current) { setReceipt({ state: 'unknown', request_id: pending.id }); setError('Statut non confirme par le serveur.') } }
    finally { inFlight.current = false; if (mounted.current) setWriting(false) }
  }
  function update(key: keyof EnvironmentOptions, value: boolean | number) {
    if (draft) { setDraft({ ...draft, [key]: value }); setValidated(null) }
  }
  const selectedZone = data?.catalog.zones.find(zone => scopeKey(zone) === zoneKey)
  const players = data?.catalog.players.filter(player => scopeKey(player) === zoneKey) ?? []
  const groups = data?.catalog.groups.filter(group => scopeKey(group) === zoneKey) ?? []
  const selectedRecipient = audienceKind === 'player' ? players.some(player => player.id === recipient)
    : audienceKind === 'group' ? groups.some(group => String(group.id) === recipient) : true

  async function start() {
    if (!data || !draft || !selectedZone || !selectedRecipient || !data.config.active_options.visual_enabled) return
    const audience: EnvironmentAudience = audienceKind === 'player' ? { kind: 'player', character_id: recipient }
      : audienceKind === 'group' ? { kind: 'group', group_id: Number(recipient) } : { kind: audienceKind }
    await submit(id => {
      const payload: EnvironmentStart = { request_id: id, expected_revision: data.config.revision,
        boot_id: data.catalog.boot_id, world: selectedZone.world, zone: selectedZone.zone, partition: selectedZone.partition,
        content_hash: selectedZone.content_hash, mode: 'visual', audience,
        admission: audienceKind === 'cohort' ? 'frozen_at_t' : admission, ttl_seconds: draft.ttl_seconds, priority: 0 }
      return () => environmentSimulations.start(payload)
    })
  }
  async function act(layer: EnvironmentSimulation, action: EnvironmentAction) {
    if (!data) return
    await submit(id => {
      const payload = { request_id: id, boot_id: data.catalog.boot_id, simulation_id: layer.id,
        expected_generation: layer.generation, expected_revision: layer.revision, action,
        ...(action === 'restore' ? { checkpoint_id: layer.checkpoints[layer.checkpoints.length - 1] } : {}) }
      return () => environmentSimulations.command(payload)
    })
  }
  async function nextPage() {
    if (!data?.page.next_after_id || loading || writing) return
    const requestEpoch = ++epoch.current
    setLoading(true); setError('')
    try {
      const page = await environmentSimulations.list(data.page.next_after_id)
      if (current() && epoch.current === requestEpoch) setData(previous => previous ? { ...previous, page } : null)
    } catch { if (current()) setError('Page de simulations indisponible.') }
    finally { if (current() && epoch.current === requestEpoch) setLoading(false) }
  }
  function tool(layer: EnvironmentSimulation, label: string, icon: React.ReactNode, action: EnvironmentAction, disabled = false) {
    return <Tooltip title={label}><span><IconButton aria-label={`${label} ${layer.id}`} size="small"
      disabled={!ready || locked || disabled} sx={{ width: 36, height: 36 }} onClick={() => {
        if (action === 'restore' || action === 'end') setConfirmation({ layer, action })
        else void act(layer, action)
      }}>{icon}</IconButton></span></Tooltip>
  }

  if (!allowed) return <Alert severity="warning">{'Acc\u00e8s administrateur requis.'}</Alert>
  return <Stack spacing={2} sx={{ minWidth: 0 }}>
    <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1}>
      <Typography variant="h5" component="h1" sx={{ fontSize: 24, letterSpacing: 0 }}>PlantLab</Typography>
      <Tooltip title="Recharger"><span><IconButton aria-label="Recharger" disabled={loading || writing} onClick={() => void load()}>
        {loading ? <CircularProgress size={20} /> : <Refresh />}</IconButton></span></Tooltip>
    </Stack>
    {error && <Alert severity="error">{error}</Alert>}
    {receipt && <Alert severity={receipt.state === 'applied' ? 'success' : receipt.state === 'refused' ? 'error' : 'info'}>
      <Typography component="span">{receipt.state === 'queued' ? "En attente d'application" : receipt.state === 'unknown'
        ? 'Statut a confirmer' : receipt.state === 'applied' ? `Commande appliquee - revision ${receipt.revision}` : `Commande refusee : ${receipt.code}`}</Typography>
      <Typography variant="caption" display="block" sx={{ overflowWrap: 'anywhere' }}>{receipt.request_id}</Typography>
      {unresolved && <Stack direction="row" flexWrap="wrap" gap={1} sx={{ mt: 1 }}>
        <Button size="small" startIcon={<Refresh />} disabled={writing || loading} onClick={() => void checkStatus()}>Verifier le statut</Button>
        {receipt.state === 'unknown' && pending && <Button size="small" disabled={!ready || loading || writing || data?.catalog.boot_id !== pending.boot}
          onClick={() => void execute(pending)}>Reessayer</Button>}
      </Stack>}
    </Alert>}
    {data && draft && <>
      <Stack direction="row" flexWrap="wrap" gap={1} alignItems="center">
        <Chip size="small" sx={{ borderRadius: 1 }} label={ready ? 'Visuel disponible' : 'Indisponible'} color={ready ? 'success' : 'default'} />
        <Typography variant="body2">Revision enregistree : {data.config.revision} - appliquee : {data.config.applied_revision}</Typography>
      </Stack>
      {!ready && <Alert severity="warning">{data.catalog.reason ?? 'Runtime non disponible.'}</Alert>}
      <Box component="section" aria-label="Configuration visuelle">
        <Typography component="h2" variant="subtitle1" fontWeight={600}>Configuration</Typography>
        <Stack direction="row" flexWrap="wrap" gap={2} alignItems="center">
          <FormControlLabel label="Effets visuels" control={<Switch checked={draft.visual_enabled} disabled={!ready || locked}
            onChange={(_, value) => update('visual_enabled', value)} />} />
          <Typography variant="body2">Actif : {data.config.active_options.visual_enabled ? 'oui' : 'non'}</Typography>
          <FormControlLabel label="Destruction physique" control={<Switch checked={false} disabled />} />
        </Stack>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(3, minmax(0, 1fr))' }, gap: 2, mt: 1 }}>
          {limits.map(limit => <TextField key={limit.key} label={limit.label} type="number" size="small" value={draft[limit.key]}
            disabled={!ready || locked} slotProps={{ htmlInput: { min: 1, max: limit.max, step: 1 } }}
            onChange={event => update(limit.key, Number(event.target.value))} />)}
        </Box>
        <Stack direction="row" gap={1} sx={{ mt: 2 }}>
          <Button variant="outlined" disabled={!ready || locked} onClick={() => void validate()}>Valider</Button>
          <Button variant="contained" disabled={!ready || locked || validated !== fingerprint} onClick={() => {
            if (validated === fingerprint) void submit(id => {
              const payload = { request_id: id, expected_revision: data.config.revision, options: { ...draft } }
              return () => environmentSimulations.save(payload)
            })
          }}>Enregistrer</Button>
        </Stack>
      </Box>
      <Divider />
      <Box component="section" aria-label="Nouvelle simulation">
        <Typography component="h2" variant="subtitle1" fontWeight={600} sx={{ mb: 1 }}>Nouvelle simulation</Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(3, minmax(0, 1fr))' }, gap: 2 }}>
          <FormControl size="small" fullWidth disabled={!ready || locked}>
            <InputLabel id="environment-zone">Zone / layer</InputLabel><Select labelId="environment-zone" label="Zone / layer" value={selectedZone ? zoneKey : ''}
              onChange={event => { setZoneKey(event.target.value); setRecipient('') }}>
              {data.catalog.zones.map(zone => <MenuItem key={scopeKey(zone)} value={scopeKey(zone)} sx={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>{zone.label} - monde {zone.world}, zone {zone.zone}, layer {zone.partition}</MenuItem>)}
            </Select>
          </FormControl>
          <FormControl size="small" fullWidth disabled={!ready || locked || audienceKind === 'cohort'}>
            <InputLabel id="environment-admission">Arrivants</InputLabel><Select labelId="environment-admission" label="Arrivants"
              value={audienceKind === 'cohort' ? 'frozen_at_t' : admission} onChange={event => setAdmission(event.target.value as EnvironmentAdmission)}>
              <MenuItem value="live">Admission continue</MenuItem><MenuItem value="frozen_at_t">Liste figee a T</MenuItem><MenuItem value="explicit_only">Admission explicite</MenuItem>
            </Select>
          </FormControl>
          <FormControl size="small" fullWidth disabled={!ready || locked}>
            <InputLabel id="environment-audience">Audience</InputLabel><Select labelId="environment-audience" label="Audience" value={audienceKind}
              onChange={event => { setAudienceKind(event.target.value as EnvironmentAudience['kind']); setRecipient('') }}>
              <MenuItem value="zone">Zone partagee</MenuItem><MenuItem value="layer">Layer</MenuItem>
              <MenuItem value="player">Joueur</MenuItem><MenuItem value="group">Groupe</MenuItem><MenuItem value="cohort">Presents a T</MenuItem>
            </Select>
          </FormControl>
          {(audienceKind === 'player' || audienceKind === 'group') && <FormControl size="small" fullWidth disabled={!ready || locked}>
            <InputLabel id="environment-recipient">{audienceKind === 'player' ? 'Personnage' : 'Groupe'}</InputLabel>
            <Select labelId="environment-recipient" label={audienceKind === 'player' ? 'Personnage' : 'Groupe'} value={selectedRecipient ? recipient : ''}
              onChange={event => setRecipient(event.target.value)}>
              {audienceKind === 'player' ? players.map(player => <MenuItem key={player.id} value={player.id}>{player.label}</MenuItem>)
                : groups.map(group => <MenuItem key={group.id} value={String(group.id)}>{group.label}</MenuItem>)}
            </Select>
          </FormControl>}
        </Box>
        <Button variant="contained" startIcon={<PlayArrow />} sx={{ mt: 2 }}
          disabled={!ready || locked || !selectedZone || !selectedRecipient || !data.config.active_options.visual_enabled} onClick={() => void start()}>Demarrer</Button>
      </Box>
      <Divider />
      <Box component="section" aria-label="Simulations actives" sx={{ minWidth: 0 }}>
        <Typography component="h2" variant="subtitle1" fontWeight={600}>Simulations</Typography>
        <Box sx={{ overflowX: 'auto', maxWidth: '100%' }}><Table size="small" sx={{ minWidth: 640 }}>
          <TableHead><TableRow><TableCell>Identite / zone</TableCell><TableCell>Etat</TableCell><TableCell>Generation / revision</TableCell><TableCell>Participants / objets</TableCell><TableCell align="right">Actions</TableCell></TableRow></TableHead>
          <TableBody>{data.page.entries.map(layer => <TableRow key={layer.id}>
            <TableCell sx={{ maxWidth: 180, overflowWrap: 'anywhere' }}>{layer.id}<Typography variant="caption" display="block">Zone {layer.zone} - layer {layer.partition}</Typography></TableCell>
            <TableCell>{statusLabels[layer.status]}</TableCell><TableCell sx={{ overflowWrap: 'anywhere' }}>{layer.generation} / {layer.revision}</TableCell>
            <TableCell>{layer.participants} / {layer.changed_objects}</TableCell>
            <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
              {layer.status === 'paused' ? tool(layer, 'Reprendre', <PlayArrow />, 'resume') : tool(layer, 'Suspendre', <Pause />, 'pause', layer.status !== 'running')}
              {tool(layer, 'Point de controle', <BookmarkAdd />, 'checkpoint', layer.status === 'closing' || layer.status === 'ended' || layer.checkpoints.length >= data.config.active_options.max_checkpoints)}
              {tool(layer, 'Restaurer', <Restore />, 'restore', !layer.checkpoints.length || layer.status === 'closing' || layer.status === 'ended')}
              {tool(layer, 'Terminer', <Stop />, 'end', layer.status === 'closing' || layer.status === 'ended')}
            </TableCell>
          </TableRow>)}</TableBody>
        </Table></Box>
        {!data.page.entries.length && <Typography variant="body2" sx={{ py: 2 }}>Aucune simulation.</Typography>}
        {data.page.next_after_id && <Button size="small" disabled={loading || writing} onClick={() => void nextPage()}>Page suivante</Button>}
      </Box>
    </>}
    <Dialog open={confirmation !== null} onClose={() => setConfirmation(null)} maxWidth="xs" fullWidth>
      <DialogTitle>{confirmation?.action === 'restore' ? 'Restaurer le point de controle ?' : 'Terminer la simulation ?'}</DialogTitle>
      <DialogContent><Typography sx={{ overflowWrap: 'anywhere' }}>{confirmation?.layer.id}</Typography></DialogContent>
      <DialogActions><Button onClick={() => setConfirmation(null)}>Annuler</Button><Button variant="contained" disabled={!ready || locked} onClick={() => {
        if (confirmation) { void act(confirmation.layer, confirmation.action); setConfirmation(null) }
      }}>Confirmer</Button></DialogActions>
    </Dialog>
  </Stack>
}
