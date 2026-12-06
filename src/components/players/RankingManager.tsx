import { useState } from 'react'
import {
  Alert, Avatar, Box, Button, Card, CardContent, Chip, Paper, Skeleton,
  Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  Tabs, Typography, useTheme,
} from '@mui/material'
import { EmojiEvents as TrophyIcon, MilitaryTech as MilitaryIcon } from '@mui/icons-material'
import { useQuery } from '@tanstack/react-query'
import apiService from '../../services/api'

const RankingManager = () => {
  const theme = useTheme()
  const [selectedCategory, setSelectedCategory] = useState('')
  const categoryQuery = useQuery({
    queryKey: ['rankingCategories'],
    queryFn: () => apiService.getRankingCategories(),
    retry: false,
  })
  const categories = categoryQuery.isError ? [] : (categoryQuery.data ?? [])
  const category = categories.some(item => item.id === selectedCategory)
    ? selectedCategory : (categories[0]?.id ?? '')
  const rankingQuery = useQuery({
    queryKey: ['rankingList', category],
    queryFn: () => apiService.getRankingList(category),
    enabled: !!category && categoryQuery.isSuccess && !categoryQuery.isFetching,
    retry: false,
  })

  const rankColor = (rank: number) => (
    ({ 1: '#FFD700', 2: '#C0C0C0', 3: '#CD7F32' } as Record<number, string>)[rank]
    ?? theme.palette.text.secondary
  )

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" gutterBottom sx={{ fontWeight: 700, mb: 4, display: 'flex', alignItems: 'center', gap: 2 }}>
        <TrophyIcon color="primary" fontSize="large" />
        Classements Mondiaux
      </Typography>

      {categoryQuery.isPending || categoryQuery.isFetching ? (
        <Typography role="status">Chargement des catégories…</Typography>
      ) : categoryQuery.isError ? (
        <Alert severity="error" action={<Button onClick={() => categoryQuery.refetch()}>Réessayer les catégories</Button>}>
          Catégories de classement indisponibles. Aucune catégorie de secours n’a été substituée.
        </Alert>
      ) : categories.length === 0 ? (
        <Typography>Aucune catégorie de classement disponible.</Typography>
      ) : (
        <Card sx={{
          background: `linear-gradient(135deg, ${theme.palette.background.paper} 0%, ${theme.palette.action.hover} 100%)`,
          borderRadius: 4, boxShadow: '0 8px 32px rgba(0,0,0,0.2)',
          overflow: 'hidden', border: `1px solid ${theme.palette.divider}`,
        }}>
          <Box sx={{ borderBottom: 1, borderColor: 'divider', px: 2, pt: 1 }}>
            <Tabs
              value={category}
              onChange={(_, value: string) => setSelectedCategory(value)}
              variant="scrollable"
              scrollButtons="auto"
              aria-label="Catégories de classement"
            >
              {categories.map(item => (
                <Tab key={item.id} label={item.name} value={item.id} sx={{ fontWeight: 600, py: 2 }} />
              ))}
            </Tabs>
          </Box>
          <CardContent sx={{ p: 0 }}>
            <Box sx={{ p: 2, display: 'flex', justifyContent: 'flex-end' }}>
              <Button onClick={() => rankingQuery.refetch()} disabled={rankingQuery.isFetching}>
                Actualiser le classement
              </Button>
            </Box>
            {rankingQuery.isPending || rankingQuery.isFetching ? (
              <Box role="status" sx={{ p: 3 }}>
                <Typography>Chargement du classement…</Typography>
                {Array.from({ length: 5 }, (_, index) => <Skeleton key={index} height={40} />)}
              </Box>
            ) : rankingQuery.isError ? (
              <Alert severity="error" action={<Button onClick={() => rankingQuery.refetch()}>Réessayer le classement</Button>}>
                Lecture du classement indisponible. Les résultats précédents sont masqués.
              </Alert>
            ) : (
              <TableContainer component={Paper} elevation={0} sx={{ background: 'transparent' }}>
                <Table aria-label="Classement sélectionné">
                  <TableHead>
                    <TableRow sx={{ backgroundColor: theme.palette.action.selected }}>
                      <TableCell width={80} sx={{ fontWeight: 700 }}>Rang</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Joueur</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Classe / Niveau</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700 }}>Valeur</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {rankingQuery.data.map(entry => (
                      <TableRow key={entry.id} hover>
                        <TableCell>
                          <Typography variant="h6" sx={{ color: rankColor(entry.rank), fontWeight: 800 }}>#{entry.rank}</Typography>
                        </TableCell>
                        <TableCell>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                            <Avatar sx={{ bgcolor: theme.palette.primary.dark }}>{entry.name.charAt(0)}</Avatar>
                            <Typography sx={{ fontWeight: 600 }}>{entry.name}</Typography>
                          </Box>
                        </TableCell>
                        <TableCell>
                          <Box sx={{ display: 'flex', gap: 1 }}>
                            <Chip label={entry.class ?? 'Classe indisponible'} size="small" variant="outlined" icon={<MilitaryIcon fontSize="small" />} />
                            <Chip label={entry.level === undefined ? 'Niveau indisponible' : `Niv. ${entry.level}`} size="small" color="primary" />
                          </Box>
                        </TableCell>
                        <TableCell align="right">
                          <Typography variant="h6" sx={{ fontWeight: 700, color: theme.palette.secondary.main }}>
                            {entry.value.toLocaleString()}
                          </Typography>
                        </TableCell>
                      </TableRow>
                    ))}
                    {rankingQuery.data.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={4} align="center" sx={{ py: 8 }}>
                          <Typography color="text.secondary">Aucun joueur dans ce classement.</Typography>
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </CardContent>
        </Card>
      )}
    </Box>
  )
}

export default RankingManager
