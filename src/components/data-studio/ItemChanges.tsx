import { useEffect, useMemo, useRef, useState } from 'react'
import { Accordion, AccordionDetails, AccordionSummary, Alert, Button, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material'
import type { ItemEditorService, ItemHistory, Revision } from '../../types/itemEditor'
import { contentChanges } from './itemContentDiff'
function download(name: string, raw: string, mime: string) {
  const url = URL.createObjectURL(new Blob([raw], { type: mime }))
  const link = document.createElement('a'); link.href = url; link.download = name; link.click()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
function date(value: string) {
  const n = BigInt(value)
  return n >= -8640000000000000n && n <= 8640000000000000n ? new Date(Number(n)).toLocaleString('fr-FR') : value
}
export default function ItemChanges({ catalogKey, raw, baseline, revision, service, refresh, canRestore, onRestore }: {
  catalogKey: string; raw: string; baseline: string | null; revision: Revision; service: ItemEditorService
  refresh: string | undefined; canRestore: boolean; onRestore(id: string): void
}) {
  const [historyState, setHistory] = useState<{ key: string; stamp: string | undefined; value: ItemHistory } | null>(null)
  const [errorState, setError] = useState<{ key: string; stamp: string | undefined; message: string } | null>(null)
  const [versionState, setVersion] = useState<{ key: string; stamp: string | undefined; raw: string } | null>(null)
  const sequence = useRef(0)
  const history = historyState?.key === catalogKey && historyState.stamp === refresh ? historyState.value : null
  const error = errorState?.key === catalogKey && errorState.stamp === refresh ? errorState.message : null
  const version = versionState?.key === catalogKey && versionState.stamp === refresh ? versionState.raw : null
  const changes = useMemo(() => { try { return contentChanges(baseline, raw) } catch { return null } }, [baseline, raw])
  useEffect(() => {
    let alive = true
    ++sequence.current
    service.history(catalogKey).then(result => { if (alive) { setHistory({ key: catalogKey, stamp: refresh, value: result }); setError(null) } }).catch(e => { if (alive) setError({ key: catalogKey, stamp: refresh, message: e instanceof Error ? e.message : 'Historique indisponible' }) })
    return () => { alive = false }
  }, [catalogKey, service, refresh])
  const name = catalogKey.replaceAll('/', '_')
  return <Stack spacing={2}>
    <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
      <Button size="small" onClick={() => download(`${name}.json`, raw, 'application/json')}>Exporter le document</Button>
      <Button size="small" disabled={!changes || (baseline === null && revision.kind !== 'absent')} onClick={() => download(`${name}.changes.json`, JSON.stringify({ schema_version: 1, resource_id: 'templates:item', catalog_key: catalogKey, expected_live: revision, changes }, null, 2), 'application/json')}>Exporter les changements</Button>
    </Stack>
    <Accordion defaultExpanded><AccordionSummary>Différences depuis la version de départ</AccordionSummary><AccordionDetails>
      {baseline === null && revision.kind !== 'absent' ? <Alert severity="info">La base historique n'est pas disponible ; aucune comparaison n'est inventée.</Alert>
        : !changes ? <Alert severity="info">Corrigez le JSON pour calculer les différences.</Alert> : <>
          <Typography variant="body2">{changes.length} changement(s)</Typography>
          <Table size="small" aria-label="Différences de l'objet"><TableHead><TableRow><TableCell>Champ</TableCell><TableCell>Avant</TableCell><TableCell>Après</TableCell></TableRow></TableHead>
            <TableBody>{changes.slice(0, 1000).map(change => <TableRow key={change.path}><TableCell sx={{ overflowWrap: 'anywhere' }}>{change.path}</TableCell>
              <TableCell sx={{ overflowWrap: 'anywhere', maxWidth: 360 }}>{change.before_json ?? 'Absent'}</TableCell><TableCell sx={{ overflowWrap: 'anywhere', maxWidth: 360 }}>{change.after_json ?? 'Absent'}</TableCell></TableRow>)}</TableBody></Table>
          {changes.length > 1000 && <Alert severity="info">Affichage limité à 1 000 champs ; l'export conserve tous les changements.</Alert>}
        </>}
    </AccordionDetails></Accordion>
    <Accordion><AccordionSummary>Historique et restauration</AccordionSummary><AccordionDetails><Stack spacing={1}>
      {error && <Alert severity="error">{error}</Alert>}
      {history?.entries.length === 0 && <Typography>Aucune publication enregistrée pour cet objet.</Typography>}
      {history?.entries.map(entry => <Stack key={entry.history_id} direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems="center">
        <Typography variant="body2" sx={{ flex: 1 }}>Opération {entry.sequence} · {date(entry.committed_at_ms)} · auteur {entry.actor_id}</Typography>
        <Button size="small" disabled={entry.before.kind === 'absent'} onClick={() => {
          const target = catalogKey
          const request = ++sequence.current
          service.readHistory(target, entry.history_id).then(result => { if (request === sequence.current && result.catalog_key === target) setVersion({ key: target, stamp: refresh, raw: result.document_json }) }).catch(e => { if (request === sequence.current) setError({ key: target, stamp: refresh, message: e instanceof Error ? e.message : 'Version indisponible' }) })
        }}>Voir la version précédente</Button>
        <Button size="small" color="warning" disabled={!canRestore || entry.before.kind === 'absent'} onClick={() => onRestore(entry.history_id)}>Restaurer</Button>
      </Stack>)}
      {history?.next_cursor && <Button onClick={() => {
        const request = ++sequence.current
        service.history(catalogKey, history.next_cursor).then(result => { if (request === sequence.current) setHistory({ key: catalogKey, stamp: refresh, value: { entries: [...history.entries, ...result.entries], next_cursor: result.next_cursor } }) }).catch(e => { if (request === sequence.current) setError({ key: catalogKey, stamp: refresh, message: e instanceof Error ? e.message : 'Historique indisponible' }) })
      }}>Versions plus anciennes</Button>}
      {version !== null && <Typography component="pre" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontFamily: 'monospace' }}>{version}</Typography>}
    </Stack></AccordionDetails></Accordion>
  </Stack>
}
