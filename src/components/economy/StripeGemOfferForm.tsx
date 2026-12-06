import { StripeManualSetup } from './StripeManualSetup'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Alert, Button, MenuItem, Stack, TextField, Typography } from '@mui/material'
import { apiService } from '../../services/api'

export function StripeGemOfferForm({ onSaved }: { onSaved: () => void }) {
  const [currency, setCurrency] = useState('eur')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const values = new FormData(form)
    setBusy(true)
    setNotice(null)
    try {
      await apiService.createGemPackage({
        id: String(values.get('id')).trim(), name: String(values.get('label')).trim(),
        gems: Number(values.get('gems')), price_usd: Number(values.get('price')),
        currency, bonus_gems: 0, first_purchase_bonus_pct: 0,
      })
      setNotice({ ok: true, text: 'Offre enregistrée dans le catalogue du serveur.' })
      form.reset()
      onSaved()
    } catch {
      setNotice({ ok: false, text: 'Enregistrement refusé. Vérifiez votre rôle administrateur et la disponibilité de cet identifiant.' })
    } finally {
      setBusy(false)
    }
  }

  return <Stack spacing={2} sx={{ my: 2 }}>
    <StripeManualSetup />
    <Typography variant="h6">Créer un pack de gemmes</Typography>
    <Stack component="form" spacing={1.5} onSubmit={submit}>
      <TextField name="id" label="Identifiant du pack" required helperText="Identifiant unique, par exemple pack_decouverte." inputProps={{ pattern: '[A-Za-z0-9_]+', maxLength: 64 }} />
      <TextField name="label" label="Nom affiché" required inputProps={{ maxLength: 96 }} />
      <TextField name="gems" label="Gemmes de base" type="number" required inputProps={{ min: 1, max: 1000000, step: 1 }} />
      <TextField name="price" label="Prix du pack" type="number" required inputProps={{ min: 0.01, max: 100000, step: 0.01 }} />
      <TextField select label="Devise" value={currency} onChange={event => setCurrency(event.target.value)}>
        {['eur','usd','gbp','cad','chf'].map(code => <MenuItem key={code} value={code}>{code.toUpperCase()}</MenuItem>)}
      </TextField>
      <Button disabled={busy} type="submit" variant="contained">Créer le pack</Button>
    </Stack>
    {notice && <Alert severity={notice.ok ? 'success' : 'error'}>{notice.text}</Alert>}
  </Stack>
}
