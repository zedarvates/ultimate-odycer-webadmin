import { useEffect, useRef, useState } from 'react'
import { Alert, Box, Button, Card, CardContent, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../../contexts/AuthContext'
import { USER_ROLES } from '../../types/api'
import { getOwnedServices, INTENT_KEY, savedIntent, SERVICE_IDS, submitOwnedService } from '../../services/ownedServices'
import type { ServiceAction, ServiceId, ServiceIntent } from '../../services/ownedServices'

const labels: Record<ServiceId, string> = { game: 'Serveur de jeu', login: 'Connexion', webadmin: 'WebAdmin' }
const actions: Record<ServiceAction, string> = { start: 'Démarrer', stop: 'Arrêter', restart: 'Redémarrer' }
const statuses = { queued: 'Demande enregistrée ; résultat en attente.', draining: 'Fermeture en cours.', starting: 'Démarrage en cours.',
  completed: 'Action terminée et confirmée par le lanceur.', blocked_shutdown: 'Fermeture bloquée : processus conservé. Vérifiez les sauvegardes avant de clore cette demande.', failed: 'Commande échouée ou refusée.' }

export default function OwnedServicesPanel() {
  const { user, hasPermission } = useAuth()
  const [intent, setIntent] = useState<ServiceIntent | null>(savedIntent)
  const [confirmation, setConfirmation] = useState<{ service: ServiceId; action: ServiceAction } | 'dismiss' | null>(null)
  const [sending, setSending] = useState(false)
  const [message, setMessage] = useState('')
  const epoch = useRef(0)
  useEffect(() => { epoch.current++; return () => { epoch.current++ } }, [user?.id])
  const { data, error, refetch } = useQuery({ queryKey: ['owned-services', user?.id], queryFn: getOwnedServices,
    enabled: !!user, retry: 1, refetchInterval: intent ? 1000 : 5000, refetchIntervalInBackground: true })
  const state = data?.available === true ? data : null
  const canManage = !!user && hasPermission(USER_ROLES.ADMIN)
  const job = state?.jobs.find(item => item.request_id === intent?.request_id)
  const scopeChanged = !!intent && !!state && (intent.instance !== state.instance || intent.staff_id !== user?.id)
  const receiptMismatch = !!job && !!intent && (job.service !== intent.service || job.action !== intent.action || job.actor_id !== intent.staff_id)
  const terminal = scopeChanged || receiptMismatch || job?.status === 'blocked_shutdown' || job?.status === 'failed'

  function clearIntent() { sessionStorage.removeItem(INTENT_KEY); setIntent(null) }
  useEffect(() => {
    if (job?.status === 'completed' && !scopeChanged && !receiptMismatch) {
      sessionStorage.removeItem(INTENT_KEY); setIntent(null); setMessage(statuses.completed)
    }
  }, [job?.status, scopeChanged, receiptMismatch])

  async function send(item: ServiceIntent) {
    if (!canManage || !state || error || state.closing || sending || item.instance !== state.instance || item.staff_id !== user?.id) return
    const generation = epoch.current
    setSending(true); setMessage('Envoi de la demande ; résultat non confirmé.')
    try {
      const received = await submitOwnedService(item)
      if (generation !== epoch.current) return
      setMessage(statuses[received.status])
      if (received.status === 'completed') clearIntent()
      await refetch()
    } catch {
      if (generation === epoch.current) setMessage('Réponse indisponible ou invalide. Vérifiez l’état ; seule une reprise explicite renverra la même demande.')
    } finally { if (generation === epoch.current) setSending(false) }
  }

  function confirm() {
    const selected = confirmation; setConfirmation(null)
    if (selected === 'dismiss') { clearIntent(); setMessage('Demande locale close ; aucun processus modifié.'); return }
    if (!selected || !canManage || !state || error || state.closing || intent || sending || !user) return
    const item: ServiceIntent = { ...selected, instance: state.instance, request_id: crypto.randomUUID().replaceAll('-', ''), confirmed: true, staff_id: user.id }
    try { sessionStorage.setItem(INTENT_KEY, JSON.stringify(item)) }
    catch { setMessage('Stockage de la demande impossible : aucune commande envoyée.'); return }
    setIntent(item); void send(item)
  }

  if (!user) return null
  const notice = scopeChanged ? 'Installation ou session différente : cette ancienne demande ne sera pas renvoyée.'
    : receiptMismatch ? 'Le reçu ne correspond pas à cette demande : aucune reprise automatique.'
    : job ? statuses[job.status] : message
  return <Card sx={{ mb: 3 }} data-testid="owned-services-panel"><CardContent>
    <Typography variant="h6" component="h2">Services de cette installation</Typography>
    <Typography color="text.secondary" variant="body2" sx={{ mb: 2 }}>Le lanceur confirme chaque fermeture et chaque démarrage. Un redémarrage attend la sauvegarde des données.</Typography>
    {!canManage && <Alert severity="info">Lecture seule : un administrateur est requis pour les commandes.</Alert>}
    {error && <Alert severity="error">État des services non confirmé. Aucune nouvelle commande n’est autorisée.</Alert>}
    {data?.available === false && <Alert severity="warning">Lanceur de services non connecté. Démarrez cette installation avec son lanceur natif.</Alert>}
    {state?.closing && <Alert severity="warning">Fermeture de l’installation en cours.</Alert>}
    {state && <Box sx={{ overflowX: 'auto' }}><Table size="small" aria-label="État des trois services"><TableHead><TableRow>
      <TableCell>Service</TableCell><TableCell>État</TableCell><TableCell>Génération</TableCell><TableCell>Commandes</TableCell>
    </TableRow></TableHead><TableBody>{SERVICE_IDS.map(id => { const item = state.services.find(service => service.id === id)!
      return <TableRow key={id} data-service={id}><TableCell>{labels[id]}</TableCell><TableCell>{item.state === 'running' ? 'En cours' : 'Arrêté'}</TableCell>
        <TableCell data-generation>{item.generation}</TableCell><TableCell><Stack direction="row" spacing={1}>
          {(['start', 'stop', 'restart'] as const).map(action => <Button key={action} data-action={action}
            disabled={!canManage || !!error || state.closing || sending || !!intent || (item.state === 'running' ? action === 'start' : action !== 'start')}
            onClick={() => setConfirmation({ service: id, action })}>{actions[action]}</Button>)}
        </Stack></TableCell></TableRow>
    })}</TableBody></Table></Box>}
    <Box role="status" aria-live="polite" data-testid="owned-services-notice" sx={{ my: 2 }}>{notice}</Box>
    <Stack direction="row" spacing={1}>
      <Button onClick={() => void refetch()} disabled={sending}>Actualiser les services</Button>
      {intent && !terminal && <Button disabled={!canManage || !state || !!error || state.closing || sending} onClick={() => void send(intent)}>Reprendre la même demande</Button>}
      {intent && terminal && <Button disabled={sending} onClick={() => setConfirmation('dismiss')}>Clore la demande locale</Button>}
    </Stack>
    <Dialog open={confirmation !== null} onClose={() => setConfirmation(null)}>
      <DialogTitle>{confirmation === 'dismiss' ? 'Clore cette demande locale ?' : 'Confirmer la commande du service'}</DialogTitle>
      <DialogContent>{confirmation === 'dismiss' ? 'Cette action efface seulement le suivi local. Elle n’annule aucune commande du lanceur.'
        : confirmation && <>{actions[confirmation.action]} : {labels[confirmation.service]} de cette installation ?
          {confirmation.service === 'webadmin' && confirmation.action === 'stop' && <Alert severity="warning" sx={{ mt: 2 }}>Cette interface deviendra indisponible. Le redémarrage devra passer par le lanceur de cette installation.</Alert>}</>}</DialogContent>
      <DialogActions><Button onClick={() => setConfirmation(null)}>Annuler</Button><Button onClick={confirm}>Confirmer</Button></DialogActions>
    </Dialog>
  </CardContent></Card>
}
