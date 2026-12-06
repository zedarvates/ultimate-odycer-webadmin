import { Button, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow } from '@mui/material'
import type { Cell, Page, Resource, StudioRow } from '../../types/dataStudio'
function cellText(cell: Cell) {
  if (cell.type === 'null') return 'NULL'
  if (cell.type === 'unsupported') return cell.reason
  if (cell.type === 'bool') return cell.value ? 'true' : 'false'
  return cell.value === '' ? '« chaîne vide »' : cell.value
}
export default function ResourceGrid({ resource, page, onChoose }: { resource: Resource; page: Page; onChoose?: (row: StudioRow) => void }) {
  return <TableContainer component={Paper} sx={{ maxHeight: '65vh', overflow: 'auto' }}>
    <Table size="small" stickyHeader aria-label={`Données ${resource.label}`}>
      <TableHead><TableRow>{resource.fields.map(field => <TableCell key={field.id}>{field.label}<small style={{ display: 'block' }}>{field.type}{field.key_order !== null ? ' · clé' : ''}</small></TableCell>)}{onChoose && <TableCell>Ouvrir</TableCell>}</TableRow></TableHead>
      <TableBody>{page.rows.map((row, i) => <TableRow key={row.key ? JSON.stringify(row.key) : i} hover>
        {resource.fields.map(field => <TableCell key={field.id} sx={{ verticalAlign: 'top', maxWidth: 640, overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>{cellText(row.cells[field.id])}</TableCell>)}
        {onChoose && <TableCell><Button onClick={() => onChoose(row)} size="small">{resource.id === 'templates:item' ? 'Ouvrir l’objet' : resource.id === 'players:accounts' ? 'Choisir le compte' : 'Voir l’inventaire'}</Button></TableCell>}
      </TableRow>)}{page.rows.length === 0 && <TableRow><TableCell colSpan={resource.fields.length + 1}>Aucun résultat</TableCell></TableRow>}</TableBody>
    </Table>
  </TableContainer>
}
