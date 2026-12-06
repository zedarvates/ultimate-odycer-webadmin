import { useMemo, useState } from 'react'
import {
  Alert,
  Box,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  FormControl,
  Grid,
  InputAdornment,
  MenuItem,
  Paper,
  Select,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material'
import {
  BugReport as BugIcon,
  OpenInNew as ExternalLinkIcon,
  Lightbulb as SuggestionIcon,
  Search as SearchIcon,
} from '@mui/icons-material'
import { useQuery } from '@tanstack/react-query'
import { apiService } from '../../services/api'
import type { FeedbackReport } from '../../types/api'

const priorityColor = (priority: FeedbackReport['priority']) => {
  if (priority === 'critical' || priority === 'high') return 'error'
  if (priority === 'medium') return 'warning'
  return 'info'
}

const formatDate = (value: string | null) => {
  if (!value) return 'Jamais synchronisé'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Date invalide' : date.toLocaleString('fr-FR')
}

const FeedbackInbox = () => {
  const [search, setSearch] = useState('')
  const [kind, setKind] = useState<'all' | FeedbackReport['kind']>('all')
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['feedback-intake'],
    queryFn: () => apiService.getFeedbackIntake(),
    refetchInterval: 60_000,
  })

  const filteredReports = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase('fr')
    return (data?.reports ?? []).filter((report) => {
      if (kind !== 'all' && report.kind !== kind) return false
      if (!needle) return true
      return [report.title, report.summary, report.repository ?? '', ...report.labels]
        .join(' ')
        .toLocaleLowerCase('fr')
        .includes(needle)
    })
  }, [data?.reports, kind, search])

  if (isLoading) {
    return (
      <Box display="flex" alignItems="center" justifyContent="center" minHeight={240}>
        <CircularProgress aria-label="Chargement des signalements" />
      </Box>
    )
  }

  if (isError || !data) {
    return (
      <Alert severity="error" action={<Chip label="Réessayer" clickable onClick={() => refetch()} />}>
        La boîte de signalements est indisponible. Le dernier snapshot valide n'a pas pu être lu.
      </Alert>
    )
  }

  const bugCount = data.reports.filter((report) => report.kind === 'bug').length
  const suggestionCount = data.reports.filter((report) => report.kind === 'suggestion').length
  const collectorWarnings = data.collector.warnings ?? []
  const privateQueue = data.collector.queues?.find((queue) => queue.source === 'godot_remote_intake')
  const collectorReady = data.collector.status === 'ok' || data.collector.status === 'warning'
  const collectorWarning = data.collector.status === 'warning'

  return (
    <Box>
      <Alert severity={collectorWarning ? 'warning' : (collectorReady ? 'success' : 'info')} sx={{ mb: 3 }}>
        <strong>{collectorWarning ? 'Collecte active avec avertissement.' : (collectorReady ? 'Collecte active en lecture seule.' : 'Collecte non configurée.')}</strong>{' '}
        GitHub ne peut être ni modifié ni commenté depuis cet écran. Dernière synchronisation :{' '}
        {formatDate(data.generated_at)}.
      </Alert>

      {collectorWarnings.map((warning) => (
        <Alert severity="warning" key={warning} sx={{ mb: 2 }}>{warning}</Alert>
      ))}

      <Grid container spacing={3} mb={3}>
        <Grid size={{ xs: 12, md: 3 }}>
          <Card className="premium-card">
            <CardContent>
              <Typography color="text.secondary" variant="subtitle2">Bugs collectés</Typography>
              <Typography variant="h3">{bugCount}</Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, md: 3 }}>
          <Card className="premium-card">
            <CardContent>
              <Typography color="text.secondary" variant="subtitle2">Suggestions collectées</Typography>
              <Typography variant="h3">{suggestionCount}</Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, md: 3 }}>
          <Card className="premium-card">
            <CardContent>
              <Typography color="text.secondary" variant="subtitle2">Modèles publics catalogués</Typography>
              <Typography variant="h3">{data.templates.length}</Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, md: 3 }}>
          <Card className="premium-card">
            <CardContent>
              <Typography color="text.secondary" variant="subtitle2">File privée serveur</Typography>
              <Typography variant="h3">
                {privateQueue ? `${privateQueue.pending} / ${privateQueue.capacity}` : '—'}
              </Typography>
              {privateQueue && (
                <Typography color="text.secondary" variant="caption">
                  Conservation automatique : {privateQueue.retention_days} jours
                </Typography>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Card className="premium-card" sx={{ mb: 3 }}>
        <CardContent>
          <Box display="flex" gap={2} flexWrap="wrap" mb={2}>
            <TextField
              label="Rechercher"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              size="small"
              sx={{ minWidth: 280, flex: 1 }}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start"><SearchIcon /></InputAdornment>
                  ),
                },
              }}
            />
            <FormControl size="small" sx={{ minWidth: 180 }}>
              <Select
                aria-label="Filtrer par type"
                value={kind}
                onChange={(event) => setKind(event.target.value as typeof kind)}
              >
                <MenuItem value="all">Tous les types</MenuItem>
                <MenuItem value="bug">Bugs</MenuItem>
                <MenuItem value="suggestion">Suggestions</MenuItem>
              </Select>
            </FormControl>
          </Box>

          <TableContainer component={Paper} elevation={0} sx={{ bgcolor: 'transparent' }}>
            <Table aria-label="Signalements collectés">
              <TableHead>
                <TableRow>
                  <TableCell>Signalement</TableCell>
                  <TableCell>Source</TableCell>
                  <TableCell>Priorité</TableCell>
                  <TableCell>Statut</TableCell>
                  <TableCell>Mise à jour</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredReports.map((report) => (
                  <TableRow key={report.id} hover>
                    <TableCell sx={{ maxWidth: 520 }}>
                      <Box display="flex" gap={1} alignItems="center">
                        {report.kind === 'bug' ? <BugIcon color="error" /> : <SuggestionIcon color="warning" />}
                        <Box minWidth={0}>
                          <Typography variant="subtitle2" fontWeight={700}>{report.title}</Typography>
                          <Typography variant="body2" color="text.secondary" noWrap>{report.summary || 'Sans description'}</Typography>
                        </Box>
                      </Box>
                    </TableCell>
                    <TableCell>
                      {report.source_url ? (
                        <Chip
                          component="a"
                          href={report.source_url}
                          target="_blank"
                          rel="noreferrer"
                          clickable
                          icon={<ExternalLinkIcon />}
                          label={report.repository ?? 'GitHub'}
                          variant="outlined"
                        />
                      ) : (
                        <Chip
                          label={report.privacy === 'server_private' ? 'Signalement Godot privé' : 'Brouillon Godot local'}
                          color={report.privacy === 'server_private' ? 'info' : 'default'}
                          variant="outlined"
                        />
                      )}
                    </TableCell>
                    <TableCell><Chip label={report.priority} color={priorityColor(report.priority)} size="small" /></TableCell>
                    <TableCell><Chip label={report.state} size="small" variant="outlined" /></TableCell>
                    <TableCell>{formatDate(report.updated_at)}</TableCell>
                  </TableRow>
                ))}
                {filteredReports.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} align="center">Aucun signalement ne correspond aux filtres.</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>

      <Card className="premium-card">
        <CardContent>
          <Typography variant="h6" mb={2}>Catalogue de modèles publics</Typography>
          <TableContainer component={Paper} elevation={0} sx={{ bgcolor: 'transparent' }}>
            <Table aria-label="Modèles GitHub publics catalogués">
              <TableHead>
                <TableRow>
                  <TableCell>Dépôt / chemin</TableCell>
                  <TableCell>Licence</TableCell>
                  <TableCell>Contenu</TableCell>
                  <TableCell>Revue</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {data.templates.map((template) => (
                  <TableRow key={template.id} hover>
                    <TableCell>
                      <Typography
                        component="a"
                        href={template.source_url}
                        target="_blank"
                        rel="noreferrer"
                        color="primary"
                      >
                        {template.repository}/{template.path}
                      </Typography>
                    </TableCell>
                    <TableCell>{template.license_spdx}</TableCell>
                    <TableCell>{template.content_captured ? 'Copié et haché' : 'Métadonnées seules'}</TableCell>
                    <TableCell>
                      <Chip
                        label={template.review_status === 'approved' ? 'Licence autorisée' : 'Revue requise'}
                        color={template.review_status === 'approved' ? 'success' : 'warning'}
                        size="small"
                      />
                    </TableCell>
                  </TableRow>
                ))}
                {data.templates.length === 0 && (
                  <TableRow><TableCell colSpan={4} align="center">Aucun modèle public catalogué.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>
    </Box>
  )
}

export default FeedbackInbox
