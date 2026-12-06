import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Alert, Box, Button, Chip, CircularProgress, List, ListItemButton, ListItemText, Paper, Stack, Tab, Tabs, TextField, Typography } from '@mui/material'
import { dataStudioService, parsePage, validateReadRequest } from '../../services/dataStudio'
import type { Catalog, Cell, DataStudioService, Filter, Page, Pane, Resource, StudioRow } from '../../types/dataStudio'
import ResourceGrid from './ResourceGrid'
import ItemEditor from './ItemEditor'
import { itemEditorService } from '../../services/itemEditor'
import type { ItemEditorService } from '../../types/itemEditor'
import type { DraftRef } from './itemEditorState'
const panes: { id: Pane; label: string }[] = [{ id: 'content', label: 'Contenu du jeu' }, { id: 'players', label: 'Joueurs et comptes' }, { id: 'database', label: 'Bases de données' }]
const authority = { canonical_file: 'Fichier canonique', persisted_snapshot: 'État persisté — peut différer du jeu en cours', owner_snapshot: 'Vue fournie par le serveur' }
function idFilter(field: string, value: string): Filter {
  if (!/^[1-9][0-9]*$/.test(value) || BigInt(value) > 9223372036854775807n) throw new Error('Identifiant de compte ou de personnage invalide')
  return { field, op: 'eq', value: { type: 'int64', value } }
}
function checkPage(resource: Resource, page: Page): void {
  if (page.resource_id !== resource.id) throw new Error('Ressource incohérente')
  if (page.schema_hash !== resource.schema_hash || page.authority !== resource.authority) throw new Error('Le schéma a changé ; rechargez le catalogue')
  const keys = resource.fields.filter(f => f.key_order !== null).sort((a, b) => a.key_order! - b.key_order!)
  const seen = new Set<string>()
  for (const row of page.rows) {
    if (Object.keys(row.cells).length !== resource.fields.length) throw new Error('Colonnes incohérentes')
    for (const field of resource.fields) {
      const cell = row.cells[field.id]
      if (!cell || (cell.type !== field.type && cell.type !== 'unsupported' && !(field.nullable && cell.type === 'null'))) throw new Error('Type de cellule incohérent')
    }
    if (resource.pageable && (row.key === null || keys.length === 0)) throw new Error('Identité de ligne incohérente')
    if (row.key !== null) {
      if (Object.keys(row.key).length !== keys.length || keys.some(f => row.key![f.id] !== String(row.cells[f.id].value))) throw new Error('Identité de ligne incohérente')
      const signature = JSON.stringify(keys.map(f => row.key![f.id]))
      if (seen.has(signature)) throw new Error('Identité de ligne incohérente')
      seen.add(signature)
    }
  }
}
export default function DataStudio({ service = dataStudioService, itemService = itemEditorService }: { service?: DataStudioService; itemService?: ItemEditorService }) {
  const [query, setQuery] = useSearchParams()
  const itemKey = query.get('item')
  const draftId = query.get('draft'), draftRevision = query.get('draft_revision')
  const itemDirty = useRef(false)
  const onItemDirty = useCallback((blocked: boolean) => { itemDirty.current = blocked }, [])
  const navigateItem = useCallback((key: string | null, draft: DraftRef | null = null) => {
    setQuery(previous => {
      const next = new URLSearchParams(previous)
      if (key) next.set('item', key); else next.delete('item')
      if (draft) { next.set('draft', draft.id); next.set('draft_revision', draft.revision) }
      else { next.delete('draft'); next.delete('draft_revision') }
      return next
    }, { replace: true })
  }, [setQuery])
  const canLeaveItem = () => !itemDirty.current || window.confirm('Quitter cet objet ? Le travail local reste disponible dans cet onglet ; résolvez toute opération en attente avant une nouvelle publication.')
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [catalogVersion, setCatalogVersion] = useState(0)
  const [pane, setPane] = useState<Pane>('content')
  const [resourceId, setResourceId] = useState('templates:item')
  const [page, setPage] = useState<Page | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [account, setAccount] = useState('')
  const [character, setCharacter] = useState('')
  const [filterField, setFilterField] = useState('')
  const [filterValue, setFilterValue] = useState('')
  const [filterOp, setFilterOp] = useState<'eq' | 'is_null'>('eq')
  const sequence = useRef(0)
  const invalidatePending = useCallback(() => { ++sequence.current }, [])
  const resource = catalog?.resources.find(r => r.id === resourceId)
  const invalidate = () => { ++sequence.current; setPage(null); setLoading(false); setError(null) }
  useEffect(() => {
    let alive = true
    setCatalog(null)
    service.catalog().then(result => { if (alive) { setCatalog(result); setError(null) } }).catch(e => { if (alive) setError(e instanceof Error ? e.message : 'Catalogue indisponible') })
    return () => { alive = false; invalidatePending() }
  }, [service, catalogVersion, invalidatePending])
  const choose = (id: string) => { if (!canLeaveItem()) return false; invalidate(); setResourceId(id); setFilterField(''); setFilterValue(''); if (id !== 'templates:item') navigateItem(null); return true }
  const changePane = (id: Pane) => { if (choose(catalog?.resources.find(r => r.pane === id)?.id ?? '')) setPane(id) }
  async function load(cursor: string | null = null) {
    if (!resource || !resource.available) return
    const current = ++sequence.current
    setLoading(true); setPage(null); setError(null)
    try {
      const filters: Filter[] = []
      if (resource.id === 'players:characters' || resource.id === 'players:inventory') filters.push(idFilter('player_id', account))
      if (resource.id === 'players:characters' && character) filters.push(idFilter('id', character))
      if (resource.id === 'players:inventory') filters.push(idFilter('character_id', character))
      if (filterField) {
        const field = resource.fields.find(f => f.id === filterField)
        if (!field || filters.some(f => f.field === filterField)) throw new Error('Ce filtre est déjà défini par la sélection')
        let value: Cell
        if (filterOp === 'is_null') value = { type: 'null', value: null }
        else if (field.type === 'bool') { if (!['true', 'false'].includes(filterValue)) throw new Error('Utilisez true ou false'); value = { type: 'bool', value: filterValue === 'true' } }
        else if (field.type === 'null' || field.type === 'unsupported') throw new Error('Filtre indisponible')
        else value = { type: field.type, value: filterValue }
        filters.push({ field: filterField, op: filterOp, value })
      }
      const request = validateReadRequest({ schema_version: 1, resource_id: resource.id, limit: 50, cursor, filters })
      const result = parsePage(await service.read(request))
      if (current !== sequence.current) return
      checkPage(resource, result)
      setPage(result)
    } catch (e) { if (current === sequence.current) setError(e instanceof Error ? e.message : 'Lecture indisponible') }
    finally { if (current === sequence.current) setLoading(false) }
  }
  const selectRow = (row: StudioRow) => {
    const id = row.key?.id
    if (!id) return
    if (resourceId === 'templates:item') { if (canLeaveItem()) navigateItem(id) }
    else if (resourceId === 'players:accounts') { setAccount(id); setCharacter(''); choose('players:characters') }
    else if (resourceId === 'players:characters') { setCharacter(id); choose('players:inventory') }
  }
  return <Stack spacing={2}>
    <Stack direction="row" justifyContent="space-between" alignItems="center"><Box><Typography variant="h4">Atelier de données</Typography><Typography color="text.secondary">Consulter les données et préparer les objets du jeu</Typography></Box><Chip label={itemKey && pane === 'content' ? 'Édition du contenu' : 'Consultation'} variant="outlined" /></Stack>
    <Tabs value={pane} onChange={(_, v: Pane) => changePane(v)} variant="scrollable">{panes.map(p => <Tab key={p.id} value={p.id} label={p.label} />)}</Tabs>
    {error && <Alert severity="error" role="alert">{error}</Alert>}
    <Button onClick={() => { invalidate(); setCatalogVersion(v => v + 1) }} size="small" sx={{ alignSelf: 'flex-start' }}>Recharger le catalogue</Button>
    {!catalog ? (!error && <CircularProgress aria-label="Chargement du catalogue" />) : <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '260px minmax(0, 1fr)' }, gap: 2 }}>
      <Paper><List aria-label="Ressources">{catalog.resources.filter(r => r.pane === pane).map(r => <ListItemButton key={r.id} selected={r.id === resourceId} onClick={() => choose(r.id)} aria-label={r.label}><ListItemText primary={r.label} secondary={r.available ? 'Lecture disponible' : 'Indisponible'} /></ListItemButton>)}</List></Paper>
      <Stack spacing={2} sx={{ minWidth: 0 }}>
        {resource && <><Typography variant="h6">{resource.label}</Typography><Typography variant="body2" color="text.secondary">{authority[resource.authority]}</Typography>
          {!resource.available ? <Alert severity="info">{resource.unavailable_reason}</Alert> : <>
            {pane === 'players' && resource.id !== 'players:accounts' && <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField label="Compte" value={account} onChange={e => { invalidate(); setAccount(e.target.value); setCharacter('') }} size="small" />
              <TextField label="Personnage" value={character} onChange={e => { invalidate(); setCharacter(e.target.value) }} size="small" helperText={resource.id === 'players:characters' ? 'Facultatif : identifiant exact' : 'Identifiant exact requis'} />
            </Stack>}
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems="center">
              <label>Champ de filtre <select aria-label="Champ de filtre" value={filterField} onChange={e => { invalidate(); setFilterField(e.target.value) }}><option value="">Sans filtre supplémentaire</option>{resource.fields.filter(f => f.type !== 'unsupported').map(f => <option key={f.id} value={f.id}>{f.label}</option>)}</select></label>
              {filterField && <><select aria-label="Opérateur" value={filterOp} onChange={e => { invalidate(); setFilterOp(e.target.value as 'eq' | 'is_null') }}><option value="eq">Égal à</option><option value="is_null">Est NULL</option></select>{filterOp === 'eq' && <TextField size="small" label="Valeur du filtre" value={filterValue} onChange={e => { invalidate(); setFilterValue(e.target.value) }} />}</>}
              <Button variant="contained" onClick={() => void load()}>Charger</Button>
            </Stack>
            {loading && <CircularProgress aria-label="Lecture des données" />}
            {page && <><ResourceGrid resource={resource} page={page} onChoose={resourceId === 'templates:item' || resourceId === 'players:accounts' || resourceId === 'players:characters' ? selectRow : undefined} />
              <Stack direction="row" spacing={2} alignItems="center"><Typography variant="body2">{page.rows.length} résultat(s)</Typography>{page.next_cursor && <Button onClick={() => void load(page.next_cursor)}>Page suivante</Button>}{page.truncated && !page.next_cursor && <Alert severity="info">Lecture limitée : cette ressource ne possède pas de clé de reprise.</Alert>}</Stack></>}
            {pane === 'content' && <Button href="/templates" sx={{ alignSelf: 'flex-start' }}>Ouvrir le gestionnaire de templates</Button>}
            {resourceId === 'templates:item' && itemKey && <ItemEditor catalogKey={itemKey} initialDraft={draftId && draftRevision ? { id: draftId, revision: draftRevision } : undefined}
              service={itemService} onDirty={onItemDirty} onNavigate={navigateItem} onClose={() => { if (canLeaveItem()) navigateItem(null) }} />}
          </>}
        </>}
      </Stack>
    </Box>}
  </Stack>
}
