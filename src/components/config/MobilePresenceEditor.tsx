import { useEffect, useRef, useState } from 'react'
import { Alert, Button, Checkbox, FormControlLabel, MenuItem, Stack, TextField, Typography } from '@mui/material'
import api from '../../services/api'

type Policy = {
  mode: 'disabled' | 'fixed' | 'auto'
  near_m: number; far_m: number; limit_m: number
  mid_ms: number; far_ms: number; max_far_ms: number
  margin_m: number; auto_distance: boolean; min_far_m: number
}
type Snapshot = {
  revision: number; applied_revision: number
  options: { mobile_presence: Policy }
  previous_mobile_presence: Policy | null
}
type Position = { x: number; y: number; z: number }
type Counts = { near: number; middle: number; far: number; removed: number }
type Sample = {
  available: true; eligible: number; sampled: number; points: Position[]
  current: Counts; proposed: Counts; origin: Position
  diagnostic: { origin: Position; far_ms: number; far_m: number; bytes: number; at_ms: number
    pressure: { reason: 'nominal' | 'late_send' | 'recovered'; last_delay_ms: number; last_adjust_ms: number } }
}
const labels = {
  near_m: 'Fin du suivi proche (m)', far_m: 'Début de la silhouette (m)', limit_m: 'Fin de présence (m)',
  mid_ms: 'Intervalle intermédiaire (ms)', far_ms: 'Intervalle lointain (ms)',
  max_far_ms: 'Intervalle maximal sous charge (ms)', margin_m: 'Marge de transition (m)', min_far_m: 'Seuil minimal sous charge (m)',
}
const prefix = '/admin/gameplay'
const countText = (c: Counts) => [c.near, c.middle, c.far, c.removed].join(' / ')

export default function MobilePresenceEditor() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [draft, setDraft] = useState<Policy | null>(null)
  const [observer, setObserver] = useState('')
  const [sample, setSample] = useState<Sample | null>(null)
  const [origin, setOrigin] = useState<Position | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const generation = useRef(0)
  function invalidate() { generation.current++; setSample(null); setMessage(''); setError('') }
  function adopt(data: Snapshot) {
    if (!data.options?.mobile_presence) throw Error()
    invalidate(); setSnapshot(data); setDraft(data.options.mobile_presence)
  }
  async function load() {
    setBusy(true)
    try { adopt((await api.get<Snapshot>(prefix+'/config')).data) }
    catch { setError('Impossible de lire le profil des présences sur cette instance.') }
    finally { setBusy(false) }
  }
  useEffect(() => { void load() }, [])
  async function save(p: Policy) {
    if (!snapshot) return
    setBusy(true); setError('')
    try {
      const body = { expected_revision: snapshot.revision, patch: { mobile_presence: p } }
      const check = (await api.post<{revision_matches:boolean}>(prefix+'/validate',body)).data
      if (!check.revision_matches) throw Error()
      const next = (await api.post<Snapshot>(prefix+'/config',body)).data
      adopt(next); setMessage('Profil enregistré à la révision '+next.revision+'.')
    } catch { setError('Enregistrement refusé. Vérifiez les plages ou rechargez la révision de l’instance.') }
    finally { setBusy(false) }
  }
  async function preview(pos = origin) {
    if (!draft || !/^[1-9][0-9]*$/.test(observer)) return
    const seq = ++generation.current
    setError(''); setMessage('')
    const query = () => api.post<Sample | {available:false}>(prefix+'/mobile-preview',{ observer, profile:draft, origin:pos })
    try {
      let result = (await query()).data
      if (!result.available && seq === generation.current) {
        await new Promise(resolve => setTimeout(resolve,350))
        if (seq !== generation.current) return
        result = (await query()).data
      }
      if (seq !== generation.current) return
      setSample(result.available ? result : null)
      if (!result.available) setMessage('Aucun relevé récent pour cet observateur. Vérifiez sa connexion puis actualisez.')
    } catch { if (seq === generation.current) { setSample(null); setError('Aperçu indisponible pour ces paramètres.') } }
  }
  const span = draft ? Math.max(draft.limit_m, snapshot?.options.mobile_presence.limit_m ?? 0, 1)*1.25 : 1
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx || !sample || !draft) return
    const size = 320, center = sample.diagnostic.origin, scale = size/(2*span)
    ctx.clearRect(0,0,size,size)
    const px = (x:number) => size/2+(x-center.x)*scale
    const pz = (z:number) => size/2+(z-center.z)*scale
    ctx.fillStyle = '#57858c'
    for (const p of sample.points) ctx.fillRect(px(p.x)-2,pz(p.z)-2,4,4)
    for (const radius of [draft.near_m,draft.far_m,draft.limit_m]) {
      ctx.strokeStyle = '#a06b2e'; ctx.beginPath(); ctx.arc(px(sample.origin.x),pz(sample.origin.z),radius*scale,0,Math.PI*2); ctx.stroke()
    }
    ctx.fillStyle = '#ce4531'; ctx.fillRect(px(sample.origin.x)-3,pz(sample.origin.z)-3,6,6)
  }, [sample,draft,span])
  const p = draft
  return <Stack spacing={2} sx={{mt:3,maxWidth:780}}>
    <Typography variant="h4">Distances et mises à jour</Typography>
    {error && <Alert severity="error">{error}</Alert>}{message && <Alert severity="info">{message}</Alert>}
    <Button onClick={load} disabled={busy}>Recharger le profil de l’instance</Button>
    {p && snapshot && <>
      <Typography>Révision enregistrée {snapshot.revision} · appliquée {snapshot.applied_revision}</Typography>
      <TextField select label="Mode" value={p.mode} onChange={e=>{invalidate();setDraft({...p,mode:e.target.value as Policy['mode']})}}>
        <MenuItem value="disabled">Désactivé</MenuItem><MenuItem value="fixed">Plages fixes</MenuItem><MenuItem value="auto">Automatique</MenuItem>
      </TextField>
      {Object.entries(labels).map(([name,label]) => { const key=name as keyof typeof labels
        return <TextField key={key} type="number" label={label} value={Number.isFinite(p[key]) ? p[key] : ''} disabled={busy || (key==='min_far_m' && !p.auto_distance)}
          onChange={e=>{invalidate();setDraft({...p,[key]:e.target.value==='' ? NaN : Number(e.target.value)})}} />
      })}
      <FormControlLabel label="Autoriser l’ajustement automatique des distances" control={<Checkbox checked={p.auto_distance} disabled={busy || p.mode!=='auto'} onChange={e=>{invalidate();setDraft({...p,auto_distance:e.target.checked})}}/>}/>
      <Stack direction="row" spacing={2}><Button variant="contained" disabled={busy} onClick={()=>save(p)}>Appliquer</Button>
        <Button disabled={busy || !snapshot.previous_mobile_presence} onClick={()=>snapshot.previous_mobile_presence && save(snapshot.previous_mobile_presence)}>Rétablir le profil précédent</Button></Stack>
      <Typography variant="h6">Aperçu et diagnostic par connexion</Typography>
      <TextField label="Identifiant en jeu de l’observateur connecté" value={observer} onChange={e=>{invalidate();setOrigin(null);setObserver(e.target.value)}}/>
      <Button disabled={busy || !/^[1-9][0-9]*$/.test(observer)} onClick={()=>preview()}>Actualiser l’aperçu</Button>
      {sample && <>
        <canvas aria-label="Carte des positions observables. Cliquer pour déplacer le point de comparaison." width="320" height="320" ref={canvas}
          style={{width:320,maxWidth:'100%',border:'1px solid #728389',cursor:'crosshair'}}
          onClick={e=>{const box=e.currentTarget.getBoundingClientRect(), c=sample.diagnostic.origin
            const point={x:c.x+((e.clientX-box.left)/box.width-.5)*2*span,z:c.z+((e.clientY-box.top)/box.height-.5)*2*span,y:c.y}
            setOrigin(point);void preview(point)}}/>
        <Button onClick={()=>{setOrigin(null);void preview(null)}}>Recentrer sur le joueur</Button>
        <Typography>Proches / intermédiaires / lointains / hors portée · {sample.sampled} mobiles sur {sample.eligible}</Typography>
        <Typography>Profil actuel {countText(sample.current)} · proposition {countText(sample.proposed)}</Typography>
        <Typography>Intervalle lointain {sample.diagnostic.far_ms} ms · seuil {sample.diagnostic.far_m} m · retard observé {sample.diagnostic.pressure.last_delay_ms} ms · {sample.diagnostic.bytes} octets du pilote</Typography>
        <Typography>{({nominal:'Cadence nominale',late_send:'Envoi en retard',recovered:'Retour progressif à la cadence normale'})[sample.diagnostic.pressure.reason]}
          {sample.diagnostic.pressure.last_adjust_ms>0 && ' · '+new Date(sample.diagnostic.pressure.last_adjust_ms).toLocaleTimeString()}</Typography>
      </>}
    </>}
  </Stack>
}
