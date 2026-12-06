import { MenuItem, Stack, TextField, Typography } from '@mui/material'
import { parseContentJson, stringifyContentJson, type ContentJson } from '../../lib/contentJson'
import type { ItemField, ItemIssue } from '../../types/itemEditor'
import { contentField } from './itemEditorState'
export default function ItemFields({ raw, fields, errors, disabled, onChange }: {
  raw: string; fields: ItemField[]; errors: ItemIssue[]; disabled: boolean; onChange(path: string[], value: ContentJson): void
}) {
  let root: ContentJson
  try { root = parseContentJson(raw) } catch { return <Typography>Corrigez le JSON pour retrouver le formulaire.</Typography> }
  return <Stack spacing={2}>{fields.map(field => {
    const node = contentField(root, field.path)
    const value = node === undefined ? field.effective_value ?? '' : typeof node === 'string' ? node : node !== null && typeof node === 'object' && node.kind === 'number' ? node.raw : stringifyContentJson(node)
    const pointer = '/' + field.path.join('/')
    const issue = errors.find(e => e.path === pointer)
    const choices = field.choices.includes(value) ? field.choices : [...field.choices, value]
    const helper = [node === undefined ? 'Champ absent ; valeur par défaut affichée.' : null,
      field.min !== null ? `Limites : ${field.min} à ${field.max}.` : null,
      field.effective_value !== null && field.effective_value !== value ? `Valeur utilisée en jeu : ${field.effective_value}.` : null,
      issue?.code].filter(Boolean).join(' ')
    return <TextField key={JSON.stringify(field.path)} fullWidth size="small" label={field.unit ? `${field.label} (${field.unit})` : field.label}
      value={value} disabled={disabled} select={field.type === 'enum'} multiline={field.path[0] === 'description'}
      error={!!issue} helperText={helper || undefined} slotProps={{ htmlInput: { inputMode: field.type === 'unsigned' ? 'numeric' : field.type === 'decimal' ? 'decimal' : 'text' } }}
      onChange={event => {
        const next = event.target.value
        const numeric = field.type === 'unsigned' || field.type === 'decimal'
        onChange(field.path, numeric && /^-?(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?$/.test(next) ? { kind: 'number', raw: next } : next)
      }}>
      {field.type === 'enum' && choices.map(choice => <MenuItem key={choice} value={choice}>{choice || 'Aucun'}</MenuItem>)}
    </TextField>
  })}</Stack>
}
