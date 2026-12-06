import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Paper, Stack, TextField, Typography } from '@mui/material'
import { itemEditorService } from '../../services/itemEditor'
import type { ItemEditorService, ItemSnapshot } from '../../types/itemEditor'
import { ItemEditorController, contentIdentity, type DraftRef, type PendingStore } from './itemEditorState'
import ItemFields from './ItemFields'
import ItemChanges from './ItemChanges'
interface Props {
  catalogKey: string; initialDraft?: { id: string; revision: string }; service?: ItemEditorService; pendingStore?: PendingStore
  onNavigate?(key: string, draft: DraftRef | null): void; onDirty?(blocked: boolean): void; onClose?(): void
}
const warningText: Record<string, string> = {
  category_uses_material_fallback: 'Cette catégorie est traitée comme un matériau par le chargeur.',
  rarity_uses_common_fallback: 'Cette rareté est traitée comme commune par le chargeur.',
  canonical_changed_since_local_work: 'La version sur disque a évolué depuis ce travail local.',
  registry_payload_not_automatically_adapted: 'Le contenu importé reste dans son format source ; vérifiez ses propriétés de jeu avant publication.',
}
export default function ItemEditor({ catalogKey, initialDraft, service = itemEditorService, pendingStore, onNavigate, onDirty, onClose }: Props) {
  const controller = useMemo(() => new ItemEditorController(service, pendingStore), [service, pendingStore])
  const view = useSyncExternalStore(controller.subscribe, controller.getSnapshot)
  const d = view.document
  const [advanced, setAdvanced] = useState(false)
  const [duplicate, setDuplicate] = useState(false)
  const [copyKey, setCopyKey] = useState('')
  const [copyId, setCopyId] = useState('')
  const [current, setCurrent] = useState<ItemSnapshot | null>(null)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const sentLocations = useRef(new Set<string>())
  const incomingDraftId = initialDraft?.id, incomingDraftRevision = initialDraft?.revision
  const documentKey = d?.key, generation = d?.generation
  const savedDraftId = d?.draft?.id, savedDraftRevision = d?.draft?.revision, savedDraftState = d?.draft?.state
  const blocked = !!d?.dirty || view.busy || !!view.pending
  const currentVersion = current?.catalog_key === documentKey ? current : null
  useEffect(() => {
    controller.activate()
    sentLocations.current.clear()
    return controller.cancelLoad
  }, [controller])
  useEffect(() => {
    const location = JSON.stringify([catalogKey, incomingDraftId ?? null, incomingDraftRevision ?? null])
    // Router updates can arrive after a subsequent command has already committed.
    if (sentLocations.current.delete(location)) return
    sentLocations.current.clear()
    const loaded = controller.getSnapshot().document
    const sameDraft = incomingDraftId ? loaded?.draft?.id === incomingDraftId && loaded.draft.revision === incomingDraftRevision : !loaded?.draft
    if (!loaded || loaded.key !== catalogKey || !sameDraft) void controller.load(catalogKey, incomingDraftId && incomingDraftRevision ? { id: incomingDraftId, revision: incomingDraftRevision } : undefined)
  }, [controller, catalogKey, incomingDraftId, incomingDraftRevision])
  useEffect(() => {
    if (!documentKey) return
    const timer = setTimeout(() => void controller.validateCurrent(), 200)
    return () => clearTimeout(timer)
  }, [controller, documentKey, generation, savedDraftRevision])
  useEffect(() => {
    onDirty?.(blocked)
    const beforeUnload = (event: BeforeUnloadEvent) => { if (blocked) { event.preventDefault(); event.returnValue = '' } }
    window.addEventListener('beforeunload', beforeUnload)
    return () => { window.removeEventListener('beforeunload', beforeUnload); onDirty?.(false) }
  }, [blocked, onDirty])
  useEffect(() => {
    if (!documentKey || !onNavigate) return
    const sameDraft = incomingDraftId ? savedDraftId === incomingDraftId && savedDraftRevision === incomingDraftRevision : !savedDraftId
    if (documentKey !== catalogKey || !sameDraft) {
      if (sentLocations.current.size >= 32) sentLocations.current.clear()
      sentLocations.current.add(JSON.stringify([documentKey, savedDraftId ?? null, savedDraftRevision ?? null]))
      onNavigate(documentKey, savedDraftId && savedDraftRevision && savedDraftState ? { id: savedDraftId, revision: savedDraftRevision, state: savedDraftState } : null)
    }
  }, [documentKey, savedDraftId, savedDraftRevision, savedDraftState, catalogKey, incomingDraftId, incomingDraftRevision, onNavigate])
  const errors = d?.validation?.generation === d?.generation ? d?.validation?.result.errors ?? [] : []
  const identityChanged = d?.baselineRaw !== null && !!d && contentIdentity(d.raw) !== contentIdentity(d.baselineRaw)
  const formDisabled = !d || (d.fromAdvanced && (d.validation?.generation !== d.generation || !d.validation.result.valid))
  return <Paper variant="outlined" sx={{ p: { xs: 1.5, md: 3 }, minWidth: 0 }}><Stack spacing={2}>
    <Stack direction="row" spacing={2} alignItems="center" justifyContent="space-between"><Typography variant="h5" component="h2">Éditeur d'objet</Typography>{onClose && <Button onClick={onClose}>Fermer l'objet</Button>}</Stack>
    {view.error && <Alert severity="error" role="alert">{view.error}</Alert>}
    {view.notice && <Alert severity="success">{view.notice}</Alert>}
    {view.loading && <CircularProgress aria-label="Ouverture de l'objet" />}
    {view.pending && <Alert severity="warning"><Stack spacing={1}>
      <Typography>Opération en attente de résolution : {view.pending.command.operation_id}</Typography>
      <Stack direction="row" spacing={1}><Button disabled={view.busy} onClick={() => void controller.resolvePending()}>Vérifier le reçu</Button><Button disabled={view.busy} onClick={() => void controller.retryPending()}>Réessayer la même opération</Button></Stack>
    </Stack></Alert>}
    {d && <>
      <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap"><Chip label={d.dirty ? 'Modifications locales' : d.draft ? 'Brouillon enregistré' : 'Version publiée'} />
        <Typography variant="body2">Clé du catalogue : {d.key} · Identifiant en jeu : {contentIdentity(d.raw) ?? 'non validé'}</Typography></Stack>
      <Alert severity="info">La publication enregistre le document sur disque. Le rechargement à chaud des objets est indisponible.</Alert>
      {!view.capabilities?.available && <Alert severity="warning">Les commandes de contenu ne sont pas disponibles.</Alert>}
      {d.warnings.map((warning, i) => <Alert key={`${warning.code}-${i}`} severity="warning">{warningText[warning.code] ?? warning.code}</Alert>)}
      {identityChanged && <Alert severity="error">L'identifiant d'un objet publié reste inchangé. Utilisez la duplication pour créer une nouvelle identité.</Alert>}
      {errors.length > 0 && <Alert severity="warning">Validation refusée : {errors.map(error => `${error.path || 'document'} : ${error.code}`).join(' ; ')}. Le brouillon reste enregistrable si le JSON est valide.</Alert>}
      <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap"><Button variant={!advanced ? 'contained' : 'outlined'} onClick={() => setAdvanced(false)}>Formulaire</Button><Button variant={advanced ? 'contained' : 'outlined'} onClick={() => setAdvanced(true)}>JSON avancé</Button></Stack>
      {advanced ? <TextField label="Document JSON" value={d.raw} onChange={e => controller.setRaw(e.target.value)} multiline minRows={12} fullWidth sx={{ '& textarea': { fontFamily: 'monospace' } }} />
        : <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) minmax(0, 1fr)' }, gap: 2 }}>
          <ItemFields raw={d.raw} fields={d.fields} errors={errors} disabled={formDisabled} onChange={(path, value) => controller.setField(path, value)} />
          <Stack spacing={1}><Typography variant="subtitle2">Version de départ</Typography><Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{d.live.kind === 'sha256' ? d.live.value : 'Nouvelle destination — aucune version publiée'}</Typography>
            {d.draft && <><Typography variant="subtitle2">Brouillon</Typography><Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{d.draft.id} · {d.draft.state}</Typography></>}
          </Stack>
        </Box>}
      <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
        <Button variant="outlined" disabled={view.busy} onClick={() => void controller.validateCurrent()}>Valider l'objet</Button>
        <Button variant="contained" disabled={!controller.canSave()} onClick={() => void controller.saveDraft()}>Enregistrer le brouillon</Button>
        <Button variant="contained" color="success" disabled={!controller.canPublish()} onClick={() => void controller.publish()}>Publier sur disque</Button>
        <Button disabled={d.dirty || !!d.draft || d.live.kind !== 'sha256' || view.busy || !!view.pending} onClick={() => { setCopyKey(`${d.key}_copy`); setCopyId(`${contentIdentity(d.raw) ?? d.key}_copy`); setDuplicate(true) }}>Dupliquer la version publiée</Button>
        {d.draft?.state === 'editing' && <Button color="warning" disabled={view.busy || !!view.pending} onClick={() => { if (window.confirm('Abandonner ce brouillon enregistré ? La version publiée reste disponible.')) void controller.discardDraft() }}>Abandonner le brouillon</Button>}
        <Button disabled={view.busy || !!view.pending || d.dirty} onClick={() => void controller.resumeLegacy()}>Reprendre un ancien brouillon</Button>
        <Button disabled={view.busy || !!view.pending} onClick={() => { if (!d.dirty || window.confirm('Recharger la version publiée et remplacer la saisie locale ?')) void controller.reloadPublished() }}>Recharger la version publiée</Button>
      </Stack>
      {view.error && !view.pending && <Stack spacing={1}>
        <Button onClick={() => { const target = d.key; service.open(target).then(value => { if (controller.getSnapshot().document?.key === target) { setCurrent(value); setPreviewError(null) } }).catch(e => setPreviewError(e instanceof Error ? e.message : 'Version actuelle indisponible')) }}>Afficher la version actuelle</Button>
        {previewError && <Alert severity="error">{previewError}</Alert>}
        {currentVersion && <><Typography component="pre" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{currentVersion.document_json}</Typography>
          <Button color="warning" onClick={() => { if (window.confirm('Conserver votre document complet avec cette nouvelle base ? Vérifiez ensuite chaque différence avant de publier.')) void controller.newDraftFromCurrentBase() }}>Conserver ma saisie dans un nouveau brouillon</Button></>}
      </Stack>}
      {view.lastReceipt && <Typography variant="caption" sx={{ overflowWrap: 'anywhere' }}>Reçu : {view.lastReceipt.operation_id} · {view.lastReceipt.state}</Typography>}
      <ItemChanges catalogKey={d.key} raw={d.raw} baseline={d.baselineRaw} revision={d.live} service={service} refresh={view.lastReceipt?.operation_id}
        canRestore={!d.dirty && !view.busy && !view.pending} onRestore={id => { if (window.confirm('Restaurer cette version comme une nouvelle publication conditionnelle ?')) void controller.restore(id) }} />
    </>}
  </Stack>
  <Dialog open={duplicate} onClose={() => setDuplicate(false)} fullWidth maxWidth="sm"><DialogTitle>Dupliquer un objet publié</DialogTitle><DialogContent><Stack spacing={2} sx={{ mt: 1 }}>
    <TextField label="Nouvelle clé du catalogue" value={copyKey} onChange={e => setCopyKey(e.target.value)} />
    <TextField label="Nouvel identifiant en jeu" value={copyId} onChange={e => setCopyId(e.target.value)} />
    <Typography variant="body2">La copie est créée comme brouillon ; sa publication reste explicite.</Typography>
  </Stack></DialogContent><DialogActions><Button onClick={() => setDuplicate(false)}>Annuler</Button><Button onClick={() => { setDuplicate(false); void controller.duplicate(copyKey, copyId) }}>Créer la copie</Button></DialogActions></Dialog>
  </Paper>
}
