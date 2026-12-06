import React, { useState } from 'react'
import {
  Box,
  Card,
  CardContent,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Button,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Alert,
  CircularProgress,
  IconButton,
  Tooltip,
  InputAdornment,
  Grid,
  Tabs,
  Tab,
  useTheme,
  useMediaQuery,
} from '@mui/material'
import {
  Group as GuildIcon,
  Search as SearchIcon,
  Refresh as RefreshIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Add as AddIcon,
  People as MembersIcon,
  Assessment as StatsIcon,
  MilitaryTech as WarIcon
} from '@mui/icons-material'
import { useSnackbar } from 'notistack'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { apiService } from '../../services/api'
import type { Guild } from '../../types/api'
import { GUILD_RANKS, USER_ROLES } from '../../types/api'
import type { GuildRank } from '../../types/api'
import { useAuth } from '../../contexts/AuthContext'

interface TabPanelProps {
  children?: React.ReactNode
  index: number
  value: number
}

const TabPanel: React.FC<TabPanelProps> = ({ children, value, index }) => (
  <div role="tabpanel" hidden={value !== index}>
    {value === index && <Box sx={{ p: 3 }}>{children}</Box>}
  </div>
)

interface CreateGuildDialogProps {
  open: boolean
  onClose: () => void
  onConfirm: (name: string, description: string, leaderId: number) => void
  isMobile?: boolean
}

const CreateGuildDialog: React.FC<CreateGuildDialogProps> = ({
  open,
  onClose,
  onConfirm,
  isMobile = false
}) => {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [leaderId, setLeaderId] = useState<number>(0)

  const handleConfirm = () => {
    if (!name.trim() || !description.trim() || !leaderId) {
      return
    }
    onConfirm(name, description, leaderId)
    setName('')
    setDescription('')
    setLeaderId(0)
    onClose()
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth fullScreen={isMobile}>
      <DialogTitle>Créer une nouvelle guilde</DialogTitle>
      <DialogContent>
        <Box sx={{ pt: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <TextField
            fullWidth
            label="Nom de la guilde"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <TextField
            fullWidth
            label="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            multiline
            rows={3}
            required
          />
          <TextField
            fullWidth
            label="ID du leader"
            type="number"
            value={leaderId || ''}
            onChange={(e) => setLeaderId(Number(e.target.value))}
            required
          />
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Annuler</Button>
        <Button
          onClick={handleConfirm}
          variant="contained"
          disabled={!name.trim() || !description.trim() || !leaderId}
        >
          Créer
        </Button>
      </DialogActions>
    </Dialog>
  )
}

const GuildManagement: React.FC = () => {
  const theme = useTheme()
  const isMobile = useMediaQuery(theme.breakpoints.down('md'))
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedGuild, setSelectedGuild] = useState<Guild | null>(null)
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [membersGuildId, setMembersGuildId] = useState<number | null>(null)
  const [statsGuildId, setStatsGuildId] = useState<number | null>(null)
  const [warsGuildId, setWarsGuildId] = useState<number | null>(null)
  const [tabValue, setTabValue] = useState(0)

  const { enqueueSnackbar } = useSnackbar()
  const { hasPermission } = useAuth()
  const queryClient = useQueryClient()

  // Fetch guilds
  const { data: guilds = [], isLoading, error, refetch } = useQuery({
    queryKey: ['guilds'],
    queryFn: () => apiService.getGuilds(),
    refetchInterval: 30000, // Refresh every 30 seconds
  })

  // Fetch guild members
  const { data: guildMembers = [] } = useQuery({
    queryKey: ['guild-members', membersGuildId],
    queryFn: () => membersGuildId ? apiService.getGuildMembers(membersGuildId) : [],
    enabled: !!membersGuildId,
  })

  // Fetch guild stats
  const { data: guildStats } = useQuery({
    queryKey: ['guild-stats', statsGuildId],
    queryFn: () => statsGuildId ? apiService.getGuildStats(statsGuildId) : null,
    enabled: !!statsGuildId,
  })

  // Fetch guild wars
  const { data: guildWars = [] } = useQuery({
    queryKey: ['guild-wars', warsGuildId],
    queryFn: () => apiService.getGuildWars(warsGuildId || undefined),
    enabled: warsGuildId !== null,
  })

  // Mutations
  const createGuildMutation = useMutation({
    mutationFn: ({ name, description, leaderId }: { name: string; description: string; leaderId: number }) =>
      apiService.createGuild(name, description, leaderId),
    onSuccess: () => {
      enqueueSnackbar('Guilde créée avec succès', { variant: 'success' })
      queryClient.invalidateQueries({ queryKey: ['guilds'] })
    },
    onError: () => {
      enqueueSnackbar('Erreur lors de la création de la guilde', { variant: 'error' })
    }
  })

  const deleteGuildMutation = useMutation({
    mutationFn: (guildId: number) => apiService.deleteGuild(guildId),
    onSuccess: () => {
      enqueueSnackbar('Guilde supprimée avec succès', { variant: 'success' })
      queryClient.invalidateQueries({ queryKey: ['guilds'] })
    },
    onError: () => {
      enqueueSnackbar('Erreur lors de la suppression de la guilde', { variant: 'error' })
    }
  })

  // Filter guilds based on search
  const filteredGuilds = guilds.filter(guild =>
    guild.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    guild.description?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    guild.leader_username?.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const handleCreateGuild = (name: string, description: string, leaderId: number) => {
    createGuildMutation.mutate({ name, description, leaderId })
  }

  const handleDeleteGuild = (guild: Guild) => {
    if (window.confirm(`Êtes-vous sûr de vouloir supprimer la guilde "${guild.name}" ?`)) {
      deleteGuildMutation.mutate(guild.id)
    }
  }

  const handleViewMembers = (guild: Guild) => {
    setMembersGuildId(guild.id)
    setSelectedGuild(guild)
  }

  const handleViewStats = (guild: Guild) => {
    setStatsGuildId(guild.id)
    setSelectedGuild(guild)
  }

  const handleViewWars = (guild: Guild) => {
    setWarsGuildId(guild.id)
    setSelectedGuild(guild)
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleString('fr-FR')
  }

  const renderGuildCard = (guild: Guild) => (
    <Card key={guild.id} sx={{ mb: 2 }}>
      <CardContent>
        <Box display="flex" justifyContent="space-between" alignItems="flex-start" mb={2}>
          <Box display="flex" alignItems="center" gap={1}>
            <GuildIcon />
            <Box>
              <Typography fontWeight="bold">{guild.name}</Typography>
              <Typography variant="body2" color="text.secondary">
                {guild.description}
              </Typography>
            </Box>
          </Box>
          <Chip label={`Niveau ${guild.level}`} size="small" />
        </Box>

        <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
          <Typography variant="body2">
            Leader: {guild.leader_username}
          </Typography>
          <Typography variant="body2">
            Membres: {guild.member_count}/{guild.max_members ?? 'limite non fournie'}
          </Typography>
        </Box>

        {guild.alliance_name && (
          <Box mb={2}>
            <Chip label={guild.alliance_name} size="small" color="secondary" />
          </Box>
        )}

        <Box display="flex" gap={1} flexWrap="wrap">
          <Tooltip title="Voir les membres">
            <IconButton size="small" onClick={() => handleViewMembers(guild)}>
              <MembersIcon />
            </IconButton>
          </Tooltip>
          <Tooltip title="Voir les statistiques">
            <IconButton size="small" onClick={() => handleViewStats(guild)}>
              <StatsIcon />
            </IconButton>
          </Tooltip>
          <Tooltip title="Voir les guerres">
            <IconButton size="small" onClick={() => handleViewWars(guild)}>
              <WarIcon />
            </IconButton>
          </Tooltip>
          {hasPermission(USER_ROLES.MODERATOR) && (
            <>
              <Tooltip title="Modifier">
                <IconButton size="small" color="primary">
                  <EditIcon />
                </IconButton>
              </Tooltip>
              <Tooltip title="Supprimer">
                <IconButton
                  size="small"
                  color="error"
                  onClick={() => handleDeleteGuild(guild)}
                >
                  <DeleteIcon />
                </IconButton>
              </Tooltip>
            </>
          )}
        </Box>
      </CardContent>
    </Card>
  )

  const getRankColor = (rank: GuildRank) => {
    switch (rank) {
      case GUILD_RANKS.LEADER: return 'error'
      case GUILD_RANKS.CO_LEADER: return 'warning'
      case GUILD_RANKS.OFFICER: return 'info'
      case GUILD_RANKS.MEMBER: return 'success'
      case GUILD_RANKS.RECRUIT: return 'default'
      default: return 'default'
    }
  }

  const getRankLabel = (rank: GuildRank) => {
    switch (rank) {
      case GUILD_RANKS.LEADER: return 'Leader'
      case GUILD_RANKS.CO_LEADER: return 'Co-Leader'
      case GUILD_RANKS.OFFICER: return 'Officier'
      case GUILD_RANKS.MEMBER: return 'Membre'
      case GUILD_RANKS.RECRUIT: return 'Recrue'
      default: return rank
    }
  }

  if (error) {
    return (
      <Alert severity="error">
        Erreur lors du chargement des guildes: {error.message}
      </Alert>
    )
  }

  return (
    <Box>
      <Typography variant="h4" component="h1" gutterBottom>
        Gestion des Guildes
      </Typography>

      <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
        Gérez les guildes, leurs membres, guerres et alliances.
      </Typography>

      {/* Controls */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Grid container spacing={2} alignItems="center">
            <Grid size={{ xs: 12, md: 6 }}>
              <TextField
                fullWidth
                label="Rechercher une guilde"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon />
                    </InputAdornment>
                  ),
                }}
              />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <Box display="flex" gap={2} alignItems="center" flexWrap="wrap">
                <Button
                  variant="outlined"
                  startIcon={<RefreshIcon />}
                  onClick={() => refetch()}
                  disabled={isLoading}
                  fullWidth={isMobile}
                >
                  Actualiser
                </Button>
                {hasPermission(USER_ROLES.ADMIN) && (
                  <Button
                    variant="contained"
                    startIcon={<AddIcon />}
                    onClick={() => setCreateDialogOpen(true)}
                    fullWidth={isMobile}
                  >
                    Créer Guilde
                  </Button>
                )}
                <Chip
                  label={`${filteredGuilds.length} guilde${filteredGuilds.length > 1 ? 's' : ''}`}
                  color="primary"
                />
              </Box>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* Guilds List */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          {isLoading ? (
            <Box display="flex" justifyContent="center" p={3}>
              <CircularProgress />
            </Box>
          ) : filteredGuilds.length === 0 ? (
            <Alert severity="info">
              {searchTerm ? 'Aucune guilde trouvée pour cette recherche.' : 'Aucune guilde existante.'}
            </Alert>
          ) : isMobile ? (
            <Box>
              {filteredGuilds.map(renderGuildCard)}
            </Box>
          ) : (
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Guilde</TableCell>
                    <TableCell>Leader</TableCell>
                    <TableCell>Niveau</TableCell>
                    <TableCell>Membres</TableCell>
                    <TableCell>Alliance</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredGuilds.map((guild) => (
                    <TableRow key={guild.id} hover>
                      <TableCell>
                        <Box display="flex" alignItems="center" gap={1}>
                          <GuildIcon />
                          <Box>
                            <Typography fontWeight="bold">{guild.name}</Typography>
                            <Typography variant="body2" color="text.secondary">
                              {guild.description}
                            </Typography>
                          </Box>
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Typography>{guild.leader_username}</Typography>
                      </TableCell>
                      <TableCell>
                        <Chip label={`Niveau ${guild.level}`} size="small" />
                      </TableCell>
                      <TableCell>
                        <Typography>{guild.member_count}/{guild.max_members ?? 'limite non fournie'}</Typography>
                      </TableCell>
                      <TableCell>
                        {guild.alliance_name ? (
                          <Chip label={guild.alliance_name} size="small" color="secondary" />
                        ) : (
                          <Typography variant="body2" color="text.secondary">Aucune</Typography>
                        )}
                      </TableCell>
                      <TableCell align="right">
                        <Box display="flex" gap={1} justifyContent="flex-end">
                          <Tooltip title="Voir les membres">
                            <IconButton
                              size="small"
                              onClick={() => handleViewMembers(guild)}
                            >
                              <MembersIcon />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Voir les statistiques">
                            <IconButton
                              size="small"
                              onClick={() => handleViewStats(guild)}
                            >
                              <StatsIcon />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Voir les guerres">
                            <IconButton
                              size="small"
                              onClick={() => handleViewWars(guild)}
                            >
                              <WarIcon />
                            </IconButton>
                          </Tooltip>
                          {hasPermission(USER_ROLES.MODERATOR) && (
                            <>
                              <Tooltip title="Modifier">
                                <IconButton
                                  size="small"
                                  color="primary"
                                >
                                  <EditIcon />
                                </IconButton>
                              </Tooltip>
                              <Tooltip title="Supprimer">
                                <IconButton
                                  size="small"
                                  color="error"
                                  onClick={() => handleDeleteGuild(guild)}
                                >
                                  <DeleteIcon />
                                </IconButton>
                              </Tooltip>
                            </>
                          )}
                        </Box>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>

      {/* Detailed View */}
      {selectedGuild && (
        <Card>
          <CardContent>
            <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
              <Tabs value={tabValue} onChange={(_, newValue) => setTabValue(newValue)}>
                <Tab label="Membres" />
                <Tab label="Statistiques" />
                <Tab label="Guerres" />
              </Tabs>
            </Box>

            <TabPanel value={tabValue} index={0}>
              {guildMembers.length > 0 ? (
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Membre</TableCell>
                        <TableCell>Rang</TableCell>
                        <TableCell>Contribution</TableCell>
                        <TableCell>Dernière activité</TableCell>
                        <TableCell>Statut</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {guildMembers.map((member) => (
                        <TableRow key={member.id}>
                          <TableCell>{member.player_username}</TableCell>
                          <TableCell>
                            <Chip
                              label={getRankLabel(member.rank)}
                              size="small"
                              color={getRankColor(member.rank)}
                            />
                          </TableCell>
                          <TableCell>{member.contribution_points}</TableCell>
                          <TableCell>
                            {member.last_active ? formatDate(member.last_active) : 'Jamais'}
                          </TableCell>
                          <TableCell>
                            <Chip
                              label={member.is_online ? 'En ligne' : 'Hors ligne'}
                              size="small"
                              color={member.is_online ? 'success' : 'default'}
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              ) : (
                <Typography>Aucun membre trouvé.</Typography>
              )}
            </TabPanel>

            <TabPanel value={tabValue} index={1}>
              {guildStats ? (
                <Grid container spacing={3}>
                  <Grid size={{ xs: 12, md: 6 }}>
                    <Card>
                      <CardContent>
                        <Typography variant="h6" gutterBottom>Vue d'ensemble</Typography>
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                          <Box display="flex" justifyContent="space-between">
                            <Typography>Membres actifs (7j):</Typography>
                            <Typography fontWeight="bold">{guildStats.active_members_7d}</Typography>
                          </Box>
                          <Box display="flex" justifyContent="space-between">
                            <Typography>Niveau moyen:</Typography>
                            <Typography fontWeight="bold">{guildStats.average_member_level?.toFixed(1) ?? 'N/A'}</Typography>
                          </Box>
                          <Box display="flex" justifyContent="space-between">
                            <Typography>Points de contribution:</Typography>
                            <Typography fontWeight="bold">{guildStats.total_contribution_points}</Typography>
                          </Box>
                        </Box>
                      </CardContent>
                    </Card>
                  </Grid>
                  <Grid size={{ xs: 12, md: 6 }}>
                    <Card>
                      <CardContent>
                        <Typography variant="h6" gutterBottom>Guerres</Typography>
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                          <Box display="flex" justifyContent="space-between">
                            <Typography>Guerres totales:</Typography>
                            <Typography fontWeight="bold">{guildStats.total_wars}</Typography>
                          </Box>
                          <Box display="flex" justifyContent="space-between">
                            <Typography>Victoires:</Typography>
                            <Typography fontWeight="bold" color="success.main">{guildStats.wars_won}</Typography>
                          </Box>
                          <Box display="flex" justifyContent="space-between">
                            <Typography>Défaites:</Typography>
                            <Typography fontWeight="bold" color="error.main">{guildStats.wars_lost}</Typography>
                          </Box>
                        </Box>
                      </CardContent>
                    </Card>
                  </Grid>
                </Grid>
              ) : (
                <Typography>Statistiques non disponibles.</Typography>
              )}
            </TabPanel>

            <TabPanel value={tabValue} index={2}>
              {guildWars.length > 0 ? (
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Adversaire</TableCell>
                        <TableCell>Statut</TableCell>
                        <TableCell>Score</TableCell>
                        <TableCell>Durée</TableCell>
                        <TableCell>Résultat</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {guildWars.map((war) => (
                        <TableRow key={war.id}>
                          <TableCell>
                            {war.guild_a_name === selectedGuild.name ? war.guild_b_name : war.guild_a_name}
                          </TableCell>
                          <TableCell>
                            <Chip
                              label={war.status}
                              size="small"
                              color={war.status === 'completed' ? 'default' : 'warning'}
                            />
                          </TableCell>
                          <TableCell>
                            {war.score_a} - {war.score_b}
                          </TableCell>
                          <TableCell>{war.total_duration_hours}h</TableCell>
                          <TableCell>
                            {war.winner_guild_name ? (
                              <Typography
                                color={war.winner_guild_name === selectedGuild.name ? 'success.main' : 'error.main'}
                                fontWeight="bold"
                              >
                                {war.winner_guild_name === selectedGuild.name ? 'Victoire' : 'Défaite'}
                              </Typography>
                            ) : (
                              <Typography>En cours</Typography>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              ) : (
                <Typography>Aucune guerre trouvée.</Typography>
              )}
            </TabPanel>
          </CardContent>
        </Card>
      )}

      {/* Create Guild Dialog */}
      <CreateGuildDialog
        open={createDialogOpen}
        onClose={() => setCreateDialogOpen(false)}
        onConfirm={handleCreateGuild}
        isMobile={isMobile}
      />
    </Box>
  )
}

export default GuildManagement
