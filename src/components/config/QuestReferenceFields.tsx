import { useState } from 'react'
import { Alert, Button, Stack, TextField } from '@mui/material'
import { apiService } from '../../services/api'
import { dataStudioService } from '../../services/dataStudio'
import { resolveTemplateList } from '../../utils/templateList'
import { addRegionTargets, questGivers, questReferences, type QuestCatalog } from '../../utils/questReferences'

async function list(type: string) {
  const result = resolveTemplateList(await apiService.getTemplates(type))
  if (result.unavailable) throw Error('Catalogue indisponible : ' + type)
  return result.ids
}

async function itemIds() {
  const ids = new Set<string>()
  let cursor: string | null = null
  do {
    const page = await dataStudioService.read({ schema_version: 1, resource_id: 'templates:item', limit: 100, filters: [], cursor })
    for (const row of page.rows) {
      const cell = row.cells.document
      if (cell?.type !== 'json') throw Error('Document objet indisponible')
      const item = JSON.parse(cell.value)
      const id = item.id ?? item.item_id
      if (typeof id === 'string') ids.add(id)
    }
    cursor = page.next_cursor
  } while (cursor)
  return [...ids].sort()
}

export default function QuestReferenceFields({ raw, onChange }: { raw: string; onChange: (raw: string) => void }) {
  const [catalog, setCatalog] = useState<QuestCatalog | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  let document: unknown
  try { document = JSON.parse(raw) } catch { return null }
  const fields = questReferences(document)
  const givers = questGivers(document)
  if (!fields.length && !givers.length) return null
  async function load() {
    setLoading(true)
    setError('')
    try {
      const [npcs, monsters, item, regions] = await Promise.all([list('npcs'), list('monsters'), itemIds(), list('regions')])
      const next: QuestCatalog = { npcs, monsters, item }
      for (const id of regions) {
        const { template } = await apiService.getTemplate('regions', id)
        addRegionTargets(next, typeof template === 'string' ? JSON.parse(template) : template)
      }
      setCatalog(next)
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)) }
    finally { setLoading(false) }
  }
  return <Stack spacing={1}>
    {givers.map((giver, index) => <TextField key={giver.label + '-' + index + '-' + giver.value}
      size="small" label={giver.label + ' · identifiant du donneur'} defaultValue={giver.value}
      helperText="Identifiant numérique du serveur. Le nom du template de PNJ se choisit sur l’objectif de dialogue."
      onBlur={event => {
        const rawId = event.target.value.trim()
        if (rawId === giver.value) return
        if (!giver.change(rawId)) { setError('Identifiant de donneur invalide pour ' + giver.label); return }
        setError('')
        onChange(JSON.stringify(document, null, 2))
      }} />)}
    {fields.length > 0 && <Button onClick={load} disabled={loading}>{loading ? 'Lecture des catalogues…' : 'Charger les références de quête'}</Button>}
    {error && <Alert severity="error">{error}</Alert>}
    {catalog && fields.map((field, index) => {
      const options = catalog[field.category] ?? []
      const missing = !options.includes(field.value)
      return <TextField key={index} select size="small" label={field.label} value={field.value} error={missing}
        helperText={missing ? 'Cible absente du catalogue ' + field.category + ' : ' + (field.value || '∅') : field.category}
        SelectProps={{ native: true }} InputLabelProps={{ shrink: true }}
        onChange={event => { field.change(event.target.value); onChange(JSON.stringify(document, null, 2)) }}>
        {missing && <option value={field.value}>{field.value || 'Choisir une cible'}</option>}
        {options.map(id => <option key={id} value={id}>{id}</option>)}
      </TextField>
    })}
  </Stack>
}
