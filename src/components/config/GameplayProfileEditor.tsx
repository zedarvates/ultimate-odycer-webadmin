import { useCallback, useEffect, useState } from 'react'
import { Alert, Box, Button, Card, CardContent, FormControl, FormControlLabel, InputLabel,
  MenuItem, Select, Stack, Switch, TextField, Typography } from '@mui/material'
import { gameplayProfiles } from '../../services/gameplayProfiles'
import type { GameplayOptions, GameplaySchema, GameplaySnapshot } from '../../services/gameplayProfiles'

function modeLabel(vr: boolean) {
  return vr ? 'VR' : 'Classique 3D'
}

export default function GameplayProfileEditor() {
  const [schema, setSchema] = useState<GameplaySchema | null>(null)
  const [snapshot, setSnapshot] = useState<GameplaySnapshot | null>(null)
  const [draft, setDraft] = useState<GameplayOptions | null>(null)
  const [json, setJson] = useState('')
  const [validated, setValidated] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [advanced, setAdvanced] = useState(false)

  const adopt = useCallback((value: GameplayOptions) => {
    setDraft(value)
    setJson(JSON.stringify(value, null, 2))
    setValidated(null)
    setMessage('')
  }, [])
  const load = useCallback(async () => {
    setBusy(true)
    setError('')
    setValidated(null)
    try {
      const data = await gameplayProfiles.load()
      setSchema(data.schema)
      setSnapshot(data.snapshot)
      adopt(data.snapshot.options)
    } catch {
      setError('Impossible de charger la configuration du serveur. Vérifiez la connexion et vos droits administrateur.')
    } finally { setBusy(false) }
  }, [adopt])
  useEffect(() => { void load() }, [load])
  function update(key: keyof GameplayOptions, value: string | boolean | number) {
    if (draft) adopt({ ...draft, profile: 'custom', [key]: value })
  }
  async function validate() {
    if (!snapshot) return
    setBusy(true); setError(''); setValidated(null)
    try {
      const result = await gameplayProfiles.validate(snapshot.revision, JSON.parse(json))
      if (!result.valid || !result.revision_matches) throw new Error('Conflict')
      setValidated(json)
      setMessage(result.restart_required ? 'Configuration valide. Les options concernées seront appliquées au prochain redémarrage planifié.' : 'Configuration valide.')
    } catch {
      setError('Validation refusée. Vérifiez les champs ou rechargez la révision du serveur.')
    } finally { setBusy(false) }
  }
  async function save() {
    if (!snapshot || validated !== json) return
    setBusy(true); setError('')
    try {
      const result = await gameplayProfiles.save(snapshot.revision, JSON.parse(json))
      setSnapshot(result)
      adopt(result.options)
      setMessage(`Révision ${result.revision} enregistrée dans gameplay.json.`)
    } catch {
      setValidated(null)
      setError('Enregistrement refusé. Rechargez la configuration avant de réessayer ; vos modifications restent dans le formulaire.')
    } finally { setBusy(false) }
  }
  function exportJson() {
    if (!snapshot) return
    try {
      const data = { schema_version: 1, revision: snapshot.revision, options: JSON.parse(json) }
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
      const link = document.createElement('a'); link.href = url; link.download = 'gameplay.json'; link.click()
      URL.revokeObjectURL(url)
    } catch { setError('JSON invalide ; export impossible.') }
  }
  return <Stack spacing={2}>
    <Typography variant="h4" component="h1">Comportements du jeu</Typography>
    <Typography>Choisissez un preset puis ajustez les comportements. WebAdmin et les outils LLM utilisent la même validation serveur.</Typography>
    {error && <Alert severity="error">{error}</Alert>}
    {message && <Alert severity="success">{message}</Alert>}
    <Button onClick={() => void load()} disabled={busy}>Recharger depuis le serveur</Button>
    {schema && snapshot && draft && <>
      <Typography>Révision enregistrée : {snapshot.revision} · révision appliquée : {snapshot.applied_revision}</Typography>
      {snapshot.revision !== snapshot.applied_revision && <Alert severity="info">Les changements attendent leur application par la boucle de jeu. Rechargez pour consulter leur état.</Alert>}
      {snapshot.restart_required && <Alert severity="warning">Les options nécessitant un redémarrage conservent leurs valeurs actives jusqu’au prochain redémarrage planifié.</Alert>}
      <Card><CardContent><Stack spacing={3}>
        {schema.fields.some(field => field.key === 'vr_simulation') && <Stack spacing={1}>
          <FormControl fullWidth>
            <InputLabel id="gameplay-server-mode">Mode du serveur</InputLabel>
            <Select labelId="gameplay-server-mode" label="Mode du serveur"
              value={draft.vr_simulation ? 'vr' : 'classic3d'} disabled={busy}
              onChange={event => update('vr_simulation', event.target.value === 'vr')}>
              <MenuItem value="vr">VR</MenuItem>
              <MenuItem value="classic3d">Classique 3D</MenuItem>
            </Select>
          </FormControl>
          <Typography>Mode actif : {modeLabel(snapshot.active_options.vr_simulation)}</Typography>
          <Typography>Mode enregistré : {modeLabel(snapshot.options.vr_simulation)}</Typography>
          <Typography variant="caption">Un changement de mode prend effet au prochain redémarrage planifié.</Typography>
        </Stack>}
        <FormControl fullWidth><InputLabel id="gameplay-preset">Preset</InputLabel>
          <Select labelId="gameplay-preset" label="Preset" value={draft.profile} disabled={busy}
            onChange={event => { const recipe = schema.presets.find(p => p.id === event.target.value); adopt(recipe?.options ?? { ...draft, profile: 'custom' }) }}>
            <MenuItem value="custom">Personnalisé</MenuItem>
            {schema.presets.map(p => <MenuItem key={p.id} value={p.id}>{p.label}</MenuItem>)}
          </Select>
        </FormControl>
        {schema.fields.filter(field => field.key !== 'vr_simulation').map(field => <Box key={field.key}>
          {field.kind === 'boolean' ? <FormControlLabel label={field.label} control={<Switch
            checked={draft[field.key] === true} disabled={busy} onChange={(_, value) => update(field.key, value)} />} />
            : field.kind === 'number' ? <TextField fullWidth type="number" label={field.label} value={draft[field.key]}
              disabled={busy} slotProps={{ htmlInput: { min: field.min, max: field.max, step: 1 } }}
              onChange={event => update(field.key, Number(event.target.value))} />
              : <FormControl fullWidth><InputLabel id={`gameplay-${field.key}`}>{field.label}</InputLabel>
                <Select labelId={`gameplay-${field.key}`} label={field.label} value={draft[field.key]} disabled={busy}
                  onChange={event => update(field.key, String(event.target.value))}>
                  {field.choices.map(choice => <MenuItem key={choice.value} value={choice.value}>{choice.label}</MenuItem>)}
                </Select></FormControl>}
          {field.application === 'restart' && <Typography variant="caption">Pris en compte au prochain démarrage ; aucune relance automatique.</Typography>}
          {field.application === 'next_spawn' && <Typography variant="caption">S’applique aux prochaines apparitions des personnages.</Typography>}
        </Box>)}
      </Stack></CardContent></Card>
      <FormControlLabel label="Afficher le JSON pour les outils et modifications avancées" control={<Switch checked={advanced} onChange={(_, value) => setAdvanced(value)} />} />
      {advanced && <TextField label="Options JSON" multiline minRows={10} value={json} disabled={busy}
        onChange={event => { setJson(event.target.value); setValidated(null); setMessage('') }} />}
      <Stack direction="row" spacing={2}>
        <Button variant="outlined" disabled={busy} onClick={() => void validate()}>Valider</Button>
        <Button variant="contained" disabled={busy || validated !== json} onClick={() => void save()}>Enregistrer</Button>
        <Button disabled={busy} onClick={exportJson}>Exporter JSON</Button>
      </Stack>
      <Typography variant="h6">Comportements à raccorder</Typography>
      {schema.unavailable.map(feature => <Alert key={feature.id} severity="info">{feature.label} : {feature.reason}</Alert>)}
    </>}
  </Stack>
}
