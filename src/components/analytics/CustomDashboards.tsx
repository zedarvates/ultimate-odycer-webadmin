import { useRef, useState } from 'react'
import {
  Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Dialog,
  DialogActions, DialogContent, DialogTitle, Grid, IconButton, Stack, TextField, Typography,
} from '@mui/material'
import { Add as AddIcon, Delete as DeleteIcon } from '@mui/icons-material'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useQuery } from '@tanstack/react-query'
import { apiService } from '../../services/api'

interface LocalDashboard {
  id: string
  name: string
  description: string
  widgetIds: string[]
}

const CustomDashboards = () => {
  const [selectedId, setSelectedId] = useState('default')
  const [localDashboards, setLocalDashboards] = useState<LocalDashboard[]>([])
  const [principalIds, setPrincipalIds] = useState<string[] | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [editMode, setEditMode] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const sequence = useRef(0)
  const query = useQuery({
    queryKey: ['dashboard-widgets'],
    queryFn: () => apiService.getDashboardAnalytics(),
    refetchInterval: 30_000,
    retry: false,
  })
  const widgets = query.data ?? []
  const local = localDashboards.find(dashboard => dashboard.id === selectedId)
  const selectedIds = local?.widgetIds ?? principalIds ?? widgets.map(widget => widget.id)
  const visibleWidgets = selectedIds.flatMap(id => {
    const widget = widgets.find(candidate => candidate.id === id)
    return widget ? [widget] : []
  })
  const missing = selectedIds.some(id => !widgets.some(widget => widget.id === id))
  const busy = query.isPending || query.isFetching
  const select = (id: string) => { setSelectedId(id); setEditMode(false) }
  const changeSelection = (widgetIds: string[]) => {
    if (local) {
      setLocalDashboards(previous => previous.map(dashboard =>
        dashboard.id === local.id ? { ...dashboard, widgetIds } : dashboard))
    } else {
      setPrincipalIds(widgetIds)
    }
  }
  const create = () => {
    if (!name.trim()) return
    const id = 'local-' + ++sequence.current
    setLocalDashboards(previous => [...previous, { id, name: name.trim(), description: description.trim(), widgetIds: [] }])
    select(id)
    setCreateOpen(false)
    setName('')
    setDescription('')
  }

  return (
    <Box className="page-transition" sx={{ p: 3 }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" spacing={2} sx={{ mb: 3 }}>
        <Typography variant="h4" component="h1" className="gradient-text">Tableaux de bord personnalisés</Typography>
        <Stack direction="row" spacing={1}>
          <Button variant="outlined" onClick={() => query.refetch()} disabled={busy}>Actualiser les mesures</Button>
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => setCreateOpen(true)}>Nouveau tableau local</Button>
        </Stack>
      </Stack>
      <Alert severity="info" sx={{ mb: 3 }}>
        Compositions locales à cette vue : elles sont perdues à sa fermeture et ne sont pas enregistrées sur le serveur.
        Chaque graphique montre le dernier relevé reçu, avec sa date et sa fenêtre de collecte.
      </Alert>
      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 3 }}>
          <Card className="premium-card">
            <CardContent>
              <Typography variant="h6" gutterBottom>Mes compositions</Typography>
              <Stack spacing={1}>
                <Button variant={selectedId === 'default' ? 'contained' : 'outlined'} onClick={() => select('default')}>
                  Tableau principal
                </Button>
                {localDashboards.map(dashboard => (
                  <Button
                    key={dashboard.id}
                    variant={selectedId === dashboard.id ? 'contained' : 'outlined'}
                    onClick={() => select(dashboard.id)}
                  >{dashboard.name}</Button>
                ))}
              </Stack>
              <Chip label="Lecture toutes les 30 s" size="small" sx={{ mt: 2 }} />
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, md: 9 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" spacing={2} sx={{ mb: 2 }}>
            <Box>
              <Typography variant="h5">{local?.name ?? 'Tableau principal'}</Typography>
              {local?.description && <Typography color="text.secondary">{local.description}</Typography>}
            </Box>
            <Stack direction="row" spacing={1}>
              <Button variant="outlined" onClick={() => setEditMode(previous => !previous)}>
                {editMode ? 'Terminer' : 'Personnaliser'}
              </Button>
              <Button variant="outlined" disabled title="Export des mesures indisponible.">Exporter les données</Button>
            </Stack>
          </Stack>
          {busy ? (
            <Stack direction="row" spacing={2} alignItems="center" role="status" sx={{ py: 4 }}>
              <CircularProgress size={28} />
              <Typography>{query.isPending ? 'Chargement des mesures…' : 'Actualisation des mesures…'}</Typography>
            </Stack>
          ) : query.isError ? (
            <Alert severity="error" action={<Button onClick={() => query.refetch()}>Réessayer la lecture</Button>}>
              Lecture des mesures indisponible. Les graphiques précédents sont masqués.
            </Alert>
          ) : widgets.length === 0 ? (
            <Alert severity="info">Aucune mesure exploitable n’est fournie par le collecteur.</Alert>
          ) : (
            <>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Le CPU est rapporté à la capacité logique de la machine.
                Les débits concernent les octets applicatifs du jeu et du WebAdmin.
              </Typography>
              {editMode && (
                <Card sx={{ mb: 3 }}>
                  <CardContent>
                    <Typography variant="h6" gutterBottom>Ajouter des mesures</Typography>
                    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
                      {widgets.map(widget => (
                        <Button
                          key={widget.id}
                          variant="outlined"
                          disabled={selectedIds.includes(widget.id)}
                          onClick={() => changeSelection([...selectedIds, widget.id])}
                        >Ajouter {widget.title}</Button>
                      ))}
                    </Stack>
                  </CardContent>
                </Card>
              )}
              {missing && <Alert severity="warning" sx={{ mb: 2 }}>Certaines mesures choisies ne sont pas fournies pour ce relevé.</Alert>}
              <Grid container spacing={3}>
                {visibleWidgets.map(widget => {
                  const point = widget.data[0]
                  return (
                    <Grid size={{ xs: 12, md: 6 }} key={widget.id}>
                      <Card component="section" aria-label={widget.title} className="premium-card">
                        <CardContent>
                          <Stack direction="row" justifyContent="space-between" alignItems="center">
                            <Typography variant="h6">{widget.title}</Typography>
                            {editMode && (
                              <IconButton
                                aria-label={'Retirer ' + widget.title}
                                onClick={() => changeSelection(selectedIds.filter(id => id !== widget.id))}
                                color="error"
                              ><DeleteIcon /></IconButton>
                            )}
                          </Stack>
                          <Typography variant="h5" component="p" sx={{ my: 1 }}>{point.value.toLocaleString('fr-FR')}</Typography>
                          <Typography variant="body2" color="text.secondary">
                            Mesure du <time dateTime={widget.last_updated}>{new Date(widget.last_updated).toLocaleString('fr-FR')}</time>
                          </Typography>
                          <Typography variant="body2" color="text.secondary">
                            Fenêtre de collecte : {point.window_seconds.toLocaleString('fr-FR')} s
                          </Typography>
                          <Box sx={{ width: '100%', height: 220, mt: 2 }}>
                            <ResponsiveContainer>
                              <BarChart data={widget.data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" />
                                <XAxis dataKey="timestamp" tickFormatter={value => new Date(String(value)).toLocaleTimeString('fr-FR')} />
                                <YAxis />
                                <Tooltip />
                                <Bar dataKey="value" fill="#6a00ff" isAnimationActive={false} />
                              </BarChart>
                            </ResponsiveContainer>
                          </Box>
                        </CardContent>
                      </Card>
                    </Grid>
                  )
                })}
              </Grid>
              {visibleWidgets.length === 0 && (
                <Alert severity="info" sx={{ mt: 2 }}>Aucune mesure choisie dans cette composition. Utilisez « Personnaliser » pour en ajouter.</Alert>
              )}
            </>
          )}
        </Grid>
      </Grid>
      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Créer une composition locale</DialogTitle>
        <DialogContent>
          <TextField autoFocus margin="dense" label="Nom du tableau" fullWidth value={name} onChange={event => setName(event.target.value)} />
          <TextField margin="dense" label="Description" fullWidth multiline rows={3} value={description} onChange={event => setDescription(event.target.value)} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreateOpen(false)}>Annuler</Button>
          <Button onClick={create} variant="contained" disabled={!name.trim()}>Créer localement</Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}

export default CustomDashboards
