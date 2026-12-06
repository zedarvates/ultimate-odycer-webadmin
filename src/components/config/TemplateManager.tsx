import { useTranslation } from 'react-i18next'
import React, { useState, useEffect, useCallback, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Alert,
  CircularProgress,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
  IconButton,
  Stack,
  Pagination,
  FormControlLabel,
  Switch,
  Grid,
  Tabs,
  Tab
} from '@mui/material'
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Code as CodeIcon,
  CheckCircle as CheckCircleIcon,
  Error as ErrorIcon,
  FormatAlignLeft as FormatIcon,
  Search as SearchIcon,
  History as HistoryIcon,
  RestoreOutlined as RestoreIcon
} from '@mui/icons-material'
import { useSnackbar } from 'notistack'
import QuestReferenceFields from './QuestReferenceFields'
import { apiService } from '../../services/api'
import { useAuth } from '../../contexts/AuthContext'
import { USER_ROLES } from '../../types/api'
import { registryFamilyForLocalType, templateTypeFromSearch } from '../../utils/templateQuery'
import { resolveTemplateList, type TemplateListResult } from '../../utils/templateList'
import {
  TemplateRegistryPanel,
  type RegistryHit,
  type RegistrySearchFilters,
} from './TemplateRegistryPanel'

// Repli si /templates/_types/list est indisponible (vieux serveur) :
// les 5 types historiques + les types de contenu des éditeurs.
const FALLBACK_TYPES = [
  'class', 'race', 'racial_traits', 'spells', 'god', 'energy', 'ability',
  'creatures', 'pnj', 'players', 'monsters', 'appearance', 'items', 'economy',
  'quests', 'biomes', 'worlds', 'planets', 'mega_planets', 'satellites', 'solar_systems',
  'houses', 'dungeons', 'styles', 'avatars', 'blueprints'
]

// Types supportés par POST /templates/:type/reload (webadmin/templates.zig).
// Portée différente par type (voir le message serveur affiché après clic) :
// creatures/houses = rechargement complet en place, dungeons = additif
// seulement (les donjons déjà instanciés avec des joueurs ne sont jamais
// démolis à chaud, cf. reload_requests.zig côté serveur).
const RELOADABLE_TYPES = ['creatures', 'houses', 'dungeons']

const CHARACTER_TYPES = ['class', 'race', 'racial_traits', 'spells', 'abilities', 'ability', 'skills', 'talent', 'professions', 'lineage']
const TYPE_LABELS: Record<string, string> = {
  class: 'Classes',
  race: 'Races',
  racial_traits: 'Traits raciaux',
  spells: 'Sorts',
  abilities: 'Capacités',
  ability: 'Capacités historiques',
  skills: 'Compétences',
  skillclass: 'Classes de compétences',
  talent: 'Talents',
  professions: 'Métiers',
  lineage: 'Lignées',
  god: 'Divinités',
  energy: 'Énergies',
  item: 'Objets',
  npcs: 'PNJ',
  recipe: 'Recettes',
  biomes: 'Biomes',
}
const TYPE_KEYS: Record<string, string> = { class: 'classes', race: 'races', racial_traits: 'traits', spells: 'spells', abilities: 'abilities', skills: 'skills', talent: 'talents', professions: 'professions', lineage: 'lineage' }
const PAGE_SIZE = 50

// Descriptions connues — les types découverts sans description restent affichés bruts.
const TYPE_DESCRIPTIONS: Record<string, string> = {
  class: 'Classes de personnages (Guerrier, Mage, Voleur)',
  race: 'Races jouables & traits passifs',
  racial_traits: 'Traits et bonus raciaux',
  spells: 'Sorts classés par famille',
  god: 'Divinités & Panthéon',
  energy: "Types d'énergie (Stamina, Mana, Aether)",
  ability: 'Sorts, compétences & capacités',
  creatures: 'Genomes XenoCreature & Mobs',
  pnj: 'PNJ & Dialogues IA Neural (Vibethinker-3b)',
  players: 'Profils Joueurs & Raciaux',
  appearance: 'Presets Apparence & Morphing 3D',
  items: 'Catalogue Objets, Armes & Armures',
  economy: 'Tables de Prix & Coefficients Économiques',
  quests: 'Quêtes & Arbres d\'Objectifs',
  biomes: 'Biomes, Végétation & Voxel Heightmaps',
  worlds: 'Blueprints de Mondes & Shards',
  houses: 'Blueprints de maisons (architecture-editor)',
  dungeons: 'Blueprints de donjons (dungeon-editor)',
  monsters: 'Tables de loot des monstres',
  styles: 'Styles de bâtiments',
  avatars: 'Presets AvatarTemplate (avatar-editor)',
  planets: 'Bindings par planète (profil physique, biomes, villes)',
  mega_planets: 'Méga-planètes (continents, couches orbitales, shards)',
  satellites: 'Satellites (lunes, astéroïdes, micro-mondes)',
  solar_systems: 'Systèmes Solaires & Routes Spatiales',
  blueprints: 'Bâtiments générés par city_director (servis au client)',
}

interface ValidationState {
  valid: boolean
  errors: string[]
}

interface VersionEntry {
  timestamp_ms: number
  size: number
}

function serverError(error: unknown): string {
  const err = error as { response?: { data?: { error?: string } }, message?: string }
  return err.response?.data?.error || err.message || 'erreur inconnue'
}

const TemplateManager: React.FC = () => {
  const { t } = useTranslation()
  const typeLabel = (type: string) => TYPE_KEYS[type] ? t('interface.' + TYPE_KEYS[type]) : (TYPE_LABELS[type] ?? type)
  const [types, setTypes] = useState<string[]>(FALLBACK_TYPES)
  const [params, setParams] = useSearchParams()
  const selectedType = templateTypeFromSearch(params.toString(), types, types.includes('creatures') ? 'creatures' : types[0])
  const setSelectedType = (type: string) => {
    setPage(1)
    setParams(previous => {
      const next = new URLSearchParams(previous)
      next.set('type', type)
      return next
    }, { replace: true })
  }
  const [templateIds, setTemplateIds] = useState<string[]>([])
  const [listedType, setListedType] = useState<string | null>(null)
  const [listLoadError, setListLoadError] = useState<string | null>(null)
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(1)
  const requestSequence = useRef(0)
  const [mainTab, setMainTab] = useState(0)

  const [loading, setLoading] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [dialogMode, setDialogMode] = useState<'create' | 'edit'>('create')
  const [templateData, setTemplateData] = useState('')
  const [templateId, setTemplateId] = useState('')
  // Vignette WebAdmin : présente uniquement sur les templates avatars/creatures
  // publiés depuis les éditeurs (champ `preview_image`, data URL PNG 256x256).
  // Informatif seulement — non éditable, pas un champ de formulaire.
  const [templatePreviewImage, setTemplatePreviewImage] = useState<string | null>(null)
  // Flag "beauty album" : présent uniquement sur les templates avatars
  // curatés studio. Bascule via curateTemplate (API dédiée), pas en éditant
  // le JSON à la main — persiste immédiatement, indépendant de "Sauvegarder".
  const [templateCurated, setTemplateCurated] = useState(false)
  const [galleryOpen, setGalleryOpen] = useState(false)
  const [validation, setValidation] = useState<ValidationState | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [historyId, setHistoryId] = useState('')
  const [historyVersions, setHistoryVersions] = useState<VersionEntry[]>([])

  const { enqueueSnackbar } = useSnackbar()
  const { hasPermission } = useAuth()

  useEffect(() => {
    apiService.getTemplateTypes()
      .then((res) => {
        if (res.types.length > 0) setTypes([...res.types].sort())
      })
      .catch(() => { /* vieux serveur sans _types : on garde le repli */ })
  }, [])

  const loadTemplates = useCallback(async () => {
    const request = ++requestSequence.current
    setLoading(true)
    try {
      const response = await apiService.getTemplates(selectedType)
      if (request !== requestSequence.current) return
      const resolved: TemplateListResult = resolveTemplateList(response)
      setTemplateIds([...resolved.ids].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })))
      setListLoadError(null)
    } catch (error) {
      if (request !== requestSequence.current) return
      setTemplateIds([])
      setListLoadError(serverError(error))
    } finally {
      if (request === requestSequence.current) {
        setListedType(selectedType)
        setLoading(false)
      }
    }
  }, [selectedType])

  useEffect(() => {
    loadTemplates()
    return () => { requestSequence.current++ }
  }, [loadTemplates])

  const searchRegistry = async (filters: RegistrySearchFilters): Promise<RegistryHit[]> => {
    const response = await apiService.searchRegistryTemplates(filters)
    return response.results ?? []
  }

  const importRegistryDraft = async (hit: RegistryHit): Promise<void> => {
    const response = await apiService.importRegistryTemplateDraft(hit)
    const draft = await apiService.getDraft(response.template_type, response.id)
    setTypes(previous => previous.includes(response.template_type)
      ? previous : [...previous, response.template_type].sort())
    setSelectedType(response.template_type)
    setTemplateId(response.id)
    setTemplateData(JSON.stringify(draft, null, 2))
    setDialogMode('edit')
    setValidation(null)
    setDialogOpen(true)
    enqueueSnackbar(`Brouillon importé : ${response.template_type}/${response.id}`, { variant: 'success' })
  }

  const loadTemplate = async (id: string) => {
    try {
      const response = await apiService.getTemplate(selectedType, id)
      let pretty: string
      if (typeof response.template === 'string') {
        try {
          pretty = JSON.stringify(JSON.parse(response.template), null, 2)
        } catch {
          pretty = response.template
        }
      } else {
        pretty = JSON.stringify(response.template, null, 2) ?? ''
      }
      setTemplateData(pretty)
      setTemplateId(response.id)
      try {
        const parsed = JSON.parse(pretty)
        setTemplatePreviewImage(typeof parsed.preview_image === 'string' ? parsed.preview_image : null)
        setTemplateCurated(parsed.curated === true)
      } catch {
        setTemplatePreviewImage(null)
        setTemplateCurated(false)
      }
    } catch (error) {
      setTemplateData('')
      setTemplatePreviewImage(null)
      setTemplateCurated(false)
      enqueueSnackbar(`Template indisponible : ${serverError(error)}`, { variant: 'error' })
    }
  }

  const formatJson = () => {
    try {
      setTemplateData(JSON.stringify(JSON.parse(templateData), null, 2))
    } catch {
      enqueueSnackbar('JSON invalide : impossible de formater', { variant: 'error' })
    }
  }

  const validateTemplate = async () => {
    try {
      JSON.parse(templateData)
    } catch (e) {
      setValidation({ valid: false, errors: [`JSON malformé : ${(e as Error).message}`] })
      return
    }
    try {
      const response = await apiService.validateTemplate(selectedType, templateData)
      setValidation({ valid: response.valid, errors: response.errors ?? [] })
      enqueueSnackbar(response.valid ? 'Template valide' : 'Template invalide', {
        variant: response.valid ? 'success' : 'error'
      })
    } catch (error) {
      enqueueSnackbar(`Erreur de validation : ${serverError(error)}`, { variant: 'error' })
    }
  }

  const saveTemplate = async () => {
    const id = templateId.trim()
    if (!id) {
      enqueueSnackbar('ID requis', { variant: 'error' })
      return
    }
    const qualified = dialogMode === 'edit' || selectedType === 'spells'
    const validId = qualified ? /^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/ : /^[A-Za-z0-9_-]+$/
    if (!validId.test(id)) {
      enqueueSnackbar('Identifiant de template invalide', { variant: 'error' })
      return
    }
    try {
      JSON.parse(templateData)
    } catch (e) {
      enqueueSnackbar(`JSON malformé : ${(e as Error).message}`, { variant: 'error' })
      return
    }

    try {
      if (dialogMode === 'create') {
        await apiService.createTemplate(selectedType, id, templateData)
        enqueueSnackbar(`Template créé : templates/${selectedType}/${id}.json`, { variant: 'success' })
      } else {
        await apiService.updateTemplate(selectedType, id, templateData)
        enqueueSnackbar('Template mis à jour', { variant: 'success' })
      }
      setDialogOpen(false)
      loadTemplates()
    } catch (error) {
      enqueueSnackbar(`Sauvegarde refusée : ${serverError(error)}`, { variant: 'error' })
    }
  }

  // Staging : un brouillon ne touche jamais templates/<type>/<id>.json (le
  // fichier lu par les loaders de jeu) tant qu'il n'est pas publié.
  const saveAsDraft = async () => {
    const id = templateId.trim()
    if (!id) { enqueueSnackbar('ID requis', { variant: 'error' }); return }
    try {
      JSON.parse(templateData)
    } catch (e) {
      enqueueSnackbar(`JSON malformé : ${(e as Error).message}`, { variant: 'error' })
      return
    }
    try {
      await apiService.saveDraft(selectedType, id, templateData)
      enqueueSnackbar('Brouillon enregistré (pas encore visible du jeu)', { variant: 'success' })
    } catch (error) {
      enqueueSnackbar(`Brouillon refusé : ${serverError(error)}`, { variant: 'error' })
    }
  }

  const loadDraft = async () => {
    const id = templateId.trim()
    if (!id) return
    try {
      const data = await apiService.getDraft(selectedType, id)
      setTemplateData(JSON.stringify(data, null, 2))
      setValidation(null)
      enqueueSnackbar('Brouillon chargé dans l\'éditeur', { variant: 'info' })
    } catch (error) {
      enqueueSnackbar(`Aucun brouillon : ${serverError(error)}`, { variant: 'warning' })
    }
  }

  // Enregistre d'abord l'état actuel de l'éditeur en brouillon (pour publier
  // exactement ce qui est affiché), puis promeut ce brouillon en version live.
  const publishDraft = async () => {
    const id = templateId.trim()
    if (!id) return
    try {
      JSON.parse(templateData)
    } catch (e) {
      enqueueSnackbar(`JSON malformé : ${(e as Error).message}`, { variant: 'error' })
      return
    }
    try {
      await apiService.saveDraft(selectedType, id, templateData)
      const response = await apiService.publishDraft(selectedType, id)
      enqueueSnackbar(`Publié : ${response.path}`, { variant: 'success' })
      setDialogOpen(false)
      loadTemplates()
    } catch (error) {
      enqueueSnackbar(`Publication refusée (brouillon conservé) : ${serverError(error)}`, { variant: 'error' })
    }
  }

  const deleteTemplate = async (id: string) => {
    if (!window.confirm(`Supprimer templates/${selectedType}/${id}.json sur le serveur ?`)) return
    try {
      await apiService.deleteTemplate(selectedType, id)
      enqueueSnackbar('Template supprimé', { variant: 'success' })
      loadTemplates()
    } catch (error) {
      enqueueSnackbar(`Suppression refusée : ${serverError(error)}`, { variant: 'error' })
    }
  }

  // Éditeurs embarqués (servis par le backend Zig, synchro via
  // Development/Tools/sync-editors-webadmin.py). Le JWT de session passe en
  // fragment #srv_token — consommé puis retiré de l'URL par l'éditeur.

  const reloadOnServer = async () => {
    try {
      const response = await apiService.reloadTemplates(selectedType)
      enqueueSnackbar(response.detail || 'Rechargement planifié au prochain tick serveur', { variant: 'success' })
    } catch (error) {
      enqueueSnackbar(`Rechargement refusé : ${serverError(error)}`, { variant: 'error' })
    }
  }

  const openHistory = async (id: string) => {
    try {
      const response = await apiService.getTemplateVersions(selectedType, id)
      setHistoryId(id)
      setHistoryVersions(response.versions)
      setHistoryOpen(true)
    } catch (error) {
      enqueueSnackbar(`Historique indisponible : ${serverError(error)}`, { variant: 'error' })
    }
  }

  const restoreVersion = async (timestampMs: number) => {
    if (!window.confirm(`Restaurer la version du ${new Date(timestampMs).toLocaleString()} ? (la version actuelle sera archivée)`)) return
    try {
      await apiService.restoreTemplateVersion(selectedType, historyId, timestampMs)
      enqueueSnackbar('Version restaurée (l\'actuelle a été archivée)', { variant: 'success' })
      setHistoryOpen(false)
      loadTemplates()
    } catch (error) {
      enqueueSnackbar(`Restauration refusée : ${serverError(error)}`, { variant: 'error' })
    }
  }

  const viewVersion = async (timestampMs: number) => {
    try {
      const data = await apiService.getTemplateVersion(selectedType, historyId, timestampMs)
      setDialogMode('edit')
      setTemplateId(historyId)
      setTemplateData(typeof data === 'string' ? data : JSON.stringify(data, null, 2))
      setValidation(null)
      setHistoryOpen(false)
      setDialogOpen(true)
      enqueueSnackbar('Version chargée dans l\'éditeur — Sauvegarder pour la remettre en service', { variant: 'info' })
    } catch (error) {
      enqueueSnackbar(`Lecture impossible : ${serverError(error)}`, { variant: 'error' })
    }
  }

  const openCreateDialog = () => {
    setDialogMode('create')
    setTemplateId('')
    setTemplateData('')
    setTemplatePreviewImage(null)
    setTemplateCurated(false)
    setValidation(null)
    setDialogOpen(true)
  }

  const openEditDialog = (id: string) => {
    setTemplateId(id)
    setTemplateData('')
    setValidation(null)
    setTemplatePreviewImage(null)
    setTemplateCurated(false)
    setDialogMode('edit')
    setDialogOpen(true)
    loadTemplate(id)
  }

  const curateMutation = useMutation({
    mutationFn: ({ id, curated }: { id: string; curated: boolean }) => apiService.curateTemplate(selectedType, id, curated),
    onSuccess: (_, vars) => {
      setTemplateCurated(vars.curated)
      enqueueSnackbar(vars.curated ? 'Ajouté à la galerie « beauty album »' : 'Retiré de la galerie', { variant: 'success' })
    },
    onError: (error) => enqueueSnackbar(`Échec de la curation : ${serverError(error)}`, { variant: 'error' }),
  })

  const currentIds = listedType === selectedType ? templateIds : []
  const search = filter.trim().toLowerCase()
  const visibleIds = search ? currentIds.filter(id => id.toLowerCase().includes(search)) : currentIds
  const pageCount = Math.ceil(visibleIds.length / PAGE_SIZE)
  const currentPage = Math.min(page, Math.max(1, pageCount))
  const pageIds = visibleIds.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  return (
    <Box>
      <Typography variant="h4" component="h1" gutterBottom>
        {t('interface.templateTitle')}
      </Typography>

      <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
        Contenu du jeu servi depuis <code>templates/&lt;type&gt;/&lt;id&gt;.json</code> -
        un echec serveur n'est jamais remplace par un catalogue fictif. Les brouillons
        exigent un role moderateur ; publication, suppression et rechargement exigent un admin.
      </Typography>

      <Tabs value={mainTab} onChange={(_, value) => setMainTab(value)} sx={{ mb: 2 }}>
        <Tab label={t('interface.myTemplates')} />
        <Tab label="Registre UltOd" />
      </Tabs>

      {mainTab === 1 && (
        <TemplateRegistryPanel
          key={selectedType}
          defaultFamily={registryFamilyForLocalType(selectedType)}
          canImportDraft={hasPermission(USER_ROLES.MODERATOR)}
          onSearch={searchRegistry}
          onImportDraft={importRegistryDraft}
        />
      )}

      {mainTab === 0 && <>
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mb: 2 }}>
            {CHARACTER_TYPES.filter(type => types.includes(type)).map(type => (
              <Button key={type} size="small" variant={type === selectedType ? 'contained' : 'outlined'}
                aria-pressed={type === selectedType} onClick={() => setSelectedType(type)}>
                {typeLabel(type)}
              </Button>
            ))}
          </Stack>
          <FormControl fullWidth sx={{ mb: 2 }}>
            <InputLabel id="template-type-label">{t('interface.templateType')}</InputLabel>
            <Select
              value={types.includes(selectedType) ? selectedType : ''}
              labelId="template-type-label"
              label={t('interface.templateType')}
              onChange={(e) => setSelectedType(e.target.value)}
            >
              {types.map((type) => (
                <MenuItem key={type} value={type}>
                  <Box>
                    <Typography variant="subtitle2">{typeLabel(type)}</Typography>
                    {TYPE_DESCRIPTIONS[type] && (
                      <Typography variant="caption" color="text.secondary">
                        {TYPE_DESCRIPTIONS[type]}
                      </Typography>
                    )}
                  </Box>
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <Stack direction="row" spacing={2} alignItems="center">
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={openCreateDialog}
              disabled={!hasPermission(USER_ROLES.ADMIN)}
            >
              {t('interface.newTemplate')}
            </Button>
            <Button variant="outlined" onClick={loadTemplates} disabled={loading}>
              {loading ? <CircularProgress size={20} /> : t('interface.refresh')}
            </Button>
            <Button variant="outlined" onClick={() => setGalleryOpen(true)}>
              🖼️ Galerie « beauty album »
            </Button>
            {RELOADABLE_TYPES.includes(selectedType) && (
              <Button
                variant="outlined"
                color="warning"
                onClick={reloadOnServer}
                disabled={!hasPermission(USER_ROLES.ADMIN)}
                title={
                  selectedType === 'dungeons'
                    ? "Relance le registre au prochain tick — SEULS les nouveaux donjons sont instanciés, ceux déjà vivants (joueurs potentiels) ne sont pas touchés"
                    : "Relance le loader côté serveur sans redémarrage (boucle de jeu, prochain tick)"
                }
              >
                Recharger en jeu
              </Button>
            )}
            <TextField
              size="small"
              placeholder={t('interface.filterId')}
              value={filter}
              onChange={(e) => { setFilter(e.target.value); setPage(1) }}
              InputProps={{ startAdornment: <SearchIcon fontSize="small" sx={{ mr: 1, color: 'text.secondary' }} /> }}
              sx={{ flexGrow: 1 }}
            />
          </Stack>


        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
            <Typography variant="h6">
              {typeLabel(selectedType)}
            </Typography>
            <Chip
              label={search
                ? `${visibleIds.length} / ${currentIds.length} templates`
                : `${currentIds.length} templates`}
              color="primary"
            />
          </Box>

          {loading || listedType !== selectedType ? (
            <Box display="flex" justifyContent="center" p={3}>
              <CircularProgress />
            </Box>
          ) : visibleIds.length === 0 ? (
            <Alert severity={listLoadError ? 'error' : 'info'}>
              {listLoadError
                ? `Catalogue indisponible : ${listLoadError}`
                : templateIds.length === 0
                  ? 'Aucun template de ce type sur le serveur.'
                  : 'Aucun template ne correspond au filtre.'}
            </Alert>
          ) : (
            <>
            <List>
              {pageIds.map((id) => (
                <ListItem key={id} divider>
                  <ListItemText primary={id} secondary={`templates/${selectedType}/${id}.json`} />
                  <ListItemSecondaryAction>
                    <IconButton onClick={() => openEditDialog(id)} title="Éditer">
                      <EditIcon />
                    </IconButton>
                    <IconButton onClick={() => openHistory(id)} title="Historique des versions">
                      <HistoryIcon />
                    </IconButton>
                    <IconButton
                      onClick={() => deleteTemplate(id)}
                      disabled={!hasPermission(USER_ROLES.ADMIN)}
                      title="Supprimer (admin)"
                    >
                      <DeleteIcon />
                    </IconButton>
                  </ListItemSecondaryAction>
                </ListItem>
              ))}
            </List>
            {pageCount > 1 && (
              <Pagination count={pageCount} page={currentPage} onChange={(_, next) => setPage(next)}
                aria-label={t('interface.pages')} />
            )}
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={historyOpen} onClose={() => setHistoryOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>
          Historique de <code>{historyId}</code>
        </DialogTitle>
        <DialogContent>
          {historyVersions.length === 0 ? (
            <Alert severity="info">
              Aucune version archivée — l'historique se remplit à chaque modification (20 versions conservées).
            </Alert>
          ) : (
            <List dense>
              {historyVersions.map((v) => (
                <ListItem key={v.timestamp_ms} divider>
                  <ListItemText
                    primary={new Date(v.timestamp_ms).toLocaleString()}
                    secondary={`${v.size} octets`}
                  />
                  <ListItemSecondaryAction>
                    <Button size="small" onClick={() => viewVersion(v.timestamp_ms)}>
                      Voir
                    </Button>
                    <Button
                      size="small"
                      color="warning"
                      startIcon={<RestoreIcon />}
                      onClick={() => restoreVersion(v.timestamp_ms)}
                    >
                      Restaurer
                    </Button>
                  </ListItemSecondaryAction>
                </ListItem>
              ))}
            </List>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setHistoryOpen(false)}>Fermer</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="lg" fullWidth>
        <DialogTitle>
          {dialogMode === 'create' ? 'Créer' : 'Éditer'} un template <code>{selectedType}</code>
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {templatePreviewImage && (
              <Stack direction="row" spacing={2} alignItems="center">
                <Box
                  component="img"
                  src={templatePreviewImage}
                  alt={`Vignette ${templateId}`}
                  sx={{ width: 128, height: 128, borderRadius: 1, border: '1px solid rgba(255,255,255,0.15)', objectFit: 'cover' }}
                />
                {dialogMode === 'edit' && (
                  <FormControlLabel
                    control={
                      <Switch
                        checked={templateCurated}
                        disabled={curateMutation.isPending}
                        onChange={(e) => curateMutation.mutate({ id: templateId, curated: e.target.checked })}
                      />
                    }
                    label="Vedette (beauty album)"
                  />
                )}
              </Stack>
            )}
            <Stack direction="row" spacing={2} alignItems="center">
              <TextField
                label="ID du Template"
                value={templateId}
                onChange={(e) => setTemplateId(e.target.value)}
                disabled={dialogMode === 'edit'}
                helperText={selectedType === 'spells' ? 'Chemin du sort, par exemple mage/fireball.' : 'Lettres, chiffres, _ et - par segment.'}
                sx={{ width: 320 }}
              />
              <Button variant="outlined" startIcon={<FormatIcon />} onClick={formatJson}>
                Formater
              </Button>
              <Button variant="outlined" startIcon={<CodeIcon />} onClick={validateTemplate}>
                Valider
              </Button>
              {validation && (
                <Chip
                  icon={validation.valid ? <CheckCircleIcon /> : <ErrorIcon />}
                  label={validation.valid ? 'Valide' : 'Invalide'}
                  color={validation.valid ? 'success' : 'error'}
                  size="small"
                />
              )}
            </Stack>

            {validation && !validation.valid && validation.errors.length > 0 && (
              <Alert severity="error">
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  {validation.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </Alert>
            )}

            {selectedType === 'quests' && <QuestReferenceFields key={templateId} raw={templateData}
              onChange={raw => { setTemplateData(raw); setValidation(null) }} />}
            <TextField
              fullWidth
              multiline
              rows={20}
              label="Données JSON"
              value={templateData}
              onChange={(e) => { setTemplateData(e.target.value); setValidation(null) }}
              placeholder={`JSON du template ${selectedType}…`}
              sx={{ '& .MuiInputBase-input': { fontFamily: 'monospace' } }}
            />

            <Stack direction="row" spacing={1} alignItems="center">
              <Typography variant="caption" color="text.secondary" sx={{ mr: 1 }}>
                Brouillon (non validé, invisible du jeu tant qu'il n'est pas publié) :
              </Typography>
              <Button size="small" onClick={saveAsDraft} disabled={!templateId.trim() || !templateData.trim()}>
                Enregistrer
              </Button>
              <Button size="small" onClick={loadDraft} disabled={!templateId.trim()}>
                Charger
              </Button>
              <Button size="small" color="warning" onClick={publishDraft} disabled={!templateId.trim()}>
                Publier
              </Button>
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialogOpen(false)}>Annuler</Button>
          <Button
            onClick={saveTemplate}
            variant="contained"
            disabled={!templateId.trim() || !templateData.trim()}
          >
            Sauvegarder
          </Button>
        </DialogActions>
      </Dialog>
      </>}

      <GalleryDialog open={galleryOpen} onClose={() => setGalleryOpen(false)} templateType={selectedType} />
    </Box>
  )
}

// ── Galerie « beauty album » : presets curatés studio, en lecture seule ────
// Grille de vignettes — pas d'édition ici, juste la vue "vitrine" qui
// correspond à ce qu'un futur écran client de sélection de preset afficherait
// (le client a déjà accès aux mêmes JSON via /api/content/<type>/<id>, cf.
// commentaire côté serveur dans webadmin/templates.zig).
interface GalleryDialogProps {
  open: boolean
  onClose: () => void
  templateType: string
}

const GalleryDialog: React.FC<GalleryDialogProps> = ({ open, onClose, templateType }) => {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['templateGallery', templateType],
    queryFn: () => apiService.getTemplateGallery(templateType),
    enabled: open,
  })

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Galerie « beauty album » — <code>{templateType}</code></DialogTitle>
      <DialogContent>
        {isLoading && <Box display="flex" justifyContent="center" py={4}><CircularProgress /></Box>}
        {isError && <Alert severity="error">Chargement de la galerie impossible.</Alert>}
        {data && data.entries.length === 0 && (
          <Alert severity="info">
            Aucun preset en vedette pour ce type. Ouvrez un template et activez
            "Vedette (beauty album)" pour l'ajouter ici.
          </Alert>
        )}
        {data && data.entries.length > 0 && (
          <Grid container spacing={2} sx={{ mt: 0.5 }}>
            {data.entries.map((entry) => (
              <Grid key={entry.id} size={{ xs: 6, sm: 4, md: 3 }}>
                <Card variant="outlined">
                  {entry.preview_image ? (
                    <Box component="img" src={entry.preview_image} alt={entry.name}
                      sx={{ width: '100%', aspectRatio: '1 / 1', objectFit: 'cover' }} />
                  ) : (
                    <Box sx={{ width: '100%', aspectRatio: '1 / 1', display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: 'action.hover' }}>
                      <Typography variant="caption" color="text.secondary">Pas de vignette</Typography>
                    </Box>
                  )}
                  <CardContent sx={{ py: 1, '&:last-child': { pb: 1 } }}>
                    <Typography variant="body2" noWrap title={entry.name}>{entry.name}</Typography>
                    <Typography variant="caption" color="text.secondary" noWrap>{entry.id}</Typography>
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Fermer</Button>
      </DialogActions>
    </Dialog>
  )
}

export default TemplateManager
