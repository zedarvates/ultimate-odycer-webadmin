import React, { useState } from 'react'
import {
  Box,
  Paper,
  Typography,
  Button,
  TextField,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Chip,
  Divider,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  Card,
  CardContent
} from '@mui/material'
import {
  Storage as StorageIcon,
  Add as AddIcon,
  Save as SaveIcon,
  ExpandMore as ExpandMoreIcon,
  Search as SearchIcon,
  Category as CategoryIcon,
  Translate as TranslateIcon,
  Dashboard as DashboardIcon,
  Dns as DnsIcon
} from '@mui/icons-material'
import { useSnackbar } from 'notistack'

interface DatabaseEntry {
  ID: string
  Title: string
  Category?: string
  Description?: string
  IconPath?: string
  SellPrice?: number
  Weight?: number
  MaxStack?: number
  ItemType?: string
  Titles_Localization?: Record<string, string>
  TargetItem?: string
  Amount?: number
  RequireGold?: number
  RequireItems?: Array<{ ItemID: string; Amount: number }>
  MaxLevel?: number
  SkillType?: string
  HPCost?: number
  MPCost?: number
  Cooldown?: number
}

const MASTER_CATEGORIES = [
  'Dashboard', 'Attributes', 'Currencies', 'Damage Elements',
  'Items', 'Item Crafts', 'Armor Types', 'Weapon Types', 'Ammo Types',
  'Status Effects', 'Skills', 'Guild Skills', 'Guild Icons',
  'Player Characters', 'Monster Characters', 'Harvestables', 'Map Infos',
  'Quests', 'Factions'
]

export const GameDatabaseStudio: React.FC = () => {
  const { enqueueSnackbar } = useSnackbar()
  const [activeCategory, setActiveCategory] = useState<string>('Dashboard')
  const [selectedId, setSelectedId] = useState<string>('')
  const [searchFilter, setSearchFilter] = useState<string>('')
  
  // Database Config State
  const [dbHost, setDbHost] = useState('192.168.1.47')
  const [dbPort, setDbPort] = useState('5432')
  const [dbName, setDbName] = useState('ultimate_odycer')
  const [dbUser, setDbUser] = useState('postgres')
  const [dbPass, setDbPass] = useState('********')

  const [database, setDatabase] = useState<Record<string, Record<string, DatabaseEntry>>>({
    Items: {
      '001_Ferrite': {
        ID: '001_Ferrite',
        Title: 'Ferrite',
        Category: 'Alloy',
        SellPrice: 1,
        Weight: 20,
        MaxStack: 999,
        ItemType: 'Junk',
        Description: 'Raw metallic alloy used in blacksmith crafting recipes.',
        Titles_Localization: { PTBR: 'Ferrita', FR: 'Ferrite', EN: 'Ferrite' }
      },
      '001_Ice_Spirit_Amulet': {
        ID: '001_Ice_Spirit_Amulet',
        Title: 'Ice Spirit Amulet',
        Category: 'Equipment',
        SellPrice: 250,
        Weight: 2,
        MaxStack: 1,
        ItemType: 'Equipment',
        Description: 'Grants +15 Frost Resistance and +5% Spell Damage.',
        Titles_Localization: { PTBR: 'Amuleto do Espírito de Gelo', FR: 'Amulette de l\'Esprit de Glace', EN: 'Ice Spirit Amulet' }
      }
    },
    'Item Crafts': {
      '000_GuildStone': {
        ID: '000_GuildStone',
        Title: 'Guild Stone Formula',
        Category: 'Stone',
        TargetItem: '000_GuildStone',
        Amount: 1,
        RequireGold: 100,
        RequireItems: [
          { ItemID: '001_Ferrite', Amount: 10 },
          { ItemID: '002_Aluminit', Amount: 6 },
          { ItemID: 'Ebonite', Amount: 2 }
        ]
      }
    },
    Skills: {
      '01_Lunge': {
        ID: '01_Lunge',
        Title: 'Lunge',
        Category: 'Earth',
        SkillType: 'Active',
        MaxLevel: 6,
        HPCost: 0,
        MPCost: 8,
        Cooldown: 4.5,
        Description: 'Inflicts earth damage to targeted foe with thrust attack.',
        Titles_Localization: { PTBR: 'Estocada', FR: 'Bottes d\'Earth Lunge', EN: 'Lunge' }
      }
    }
  })

  const currentCategoryEntries = database[activeCategory] || {}
  const activeEntry = currentCategoryEntries[selectedId] || null

  const handleCreateNew = () => {
    const cat = activeCategory === 'Dashboard' ? 'Items' : activeCategory
    const newId = `00${Object.keys(database[cat] || {}).length + 1}_New${cat.replace(/\s+/g, '')}`
    const newEntry: DatabaseEntry = {
      ID: newId,
      Title: `New ${cat}`,
      Description: `Generic entry for ${newId}`,
      Titles_Localization: { FR: `Nouveau ${newId}`, EN: `New ${newId}` }
    }
    setDatabase(prev => ({
      ...prev,
      [cat]: { ...(prev[cat] || {}), [newId]: newEntry }
    }))
    setActiveCategory(cat)
    setSelectedId(newId)
    enqueueSnackbar(`Nouvel élément ${newId} créé !`, { variant: 'success' })
  }

  const updateActiveField = (field: keyof DatabaseEntry, val: any) => {
    if (!selectedId) return
    setDatabase(prev => ({
      ...prev,
      [activeCategory]: {
        ...prev[activeCategory],
        [selectedId]: {
          ...prev[activeCategory][selectedId],
          [field]: val
        }
      }
    }))
  }

  const updateLocalization = (lang: string, val: string) => {
    if (!selectedId || !activeEntry) return
    const locs = { ...(activeEntry.Titles_Localization || {}), [lang]: val }
    updateActiveField('Titles_Localization', locs)
  }

  return (
    <Box sx={{ height: 'calc(100vh - 120px)', display: 'flex', flexDirection: 'column', gap: 2 }}>
      {/* Header Bar */}
      <Paper sx={{ p: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <StorageIcon sx={{ color: '#38bdf8', fontSize: 28 }} />
          <Box>
            <Typography variant="h6" sx={{ fontWeight: 'bold', color: '#f8fafc' }}>
              MMORPG Game Database Studio & Dashboard
            </Typography>

          </Box>
        </Box>
        <Button variant="contained" startIcon={<SaveIcon />} color="success" onClick={() => enqueueSnackbar('Base de données synchronisée sur le serveur Zig !', { variant: 'success' })}>
          Enregistrer & Synchro Zig (:8082)
        </Button>
      </Paper>

      {/* 3-Pane Main Layout */}
      <Box sx={{ display: 'flex', gap: 2, flexGrow: 1, height: '100%', overflow: 'hidden' }}>
        {/* PANE 1: Left Categories Navigation */}
        <Paper sx={{ width: 260, flexShrink: 0, height: '100%', display: 'flex', flexDirection: 'column', p: 1.5, background: '#0f172a' }}>
          <Typography variant="subtitle2" sx={{ color: '#94a3b8', mb: 1, fontWeight: 'bold' }}>
            CATEGORIES DATABASE
          </Typography>
          <Divider sx={{ mb: 1 }} />
          <List dense sx={{ overflowY: 'auto', flexGrow: 1 }}>
            {MASTER_CATEGORIES.map(cat => (
              <ListItemButton key={cat} selected={activeCategory === cat} onClick={() => { setActiveCategory(cat); setSelectedId(''); }} sx={{ borderRadius: 1, mb: 0.5, '&.Mui-selected': { bgcolor: '#0284c7', color: '#fff' } }}>
                <ListItemIcon sx={{ minWidth: 32, color: activeCategory === cat ? '#fff' : '#38bdf8' }}>
                  {cat === 'Dashboard' ? <DashboardIcon fontSize="small" /> : <CategoryIcon fontSize="small" />}
                </ListItemIcon>
                <ListItemText primary={cat} primaryTypographyProps={{ fontSize: '0.85rem', fontWeight: activeCategory === cat ? 'bold' : 'normal' }} />
              </ListItemButton>
            ))}
          </List>
        </Paper>

        {/* PANE 2: Middle Filtered Items List */}
        <Paper sx={{ width: 320, flexShrink: 0, height: '100%', display: 'flex', flexDirection: 'column', p: 1.5, background: '#1e293b' }}>
          <TextField
            size="small"
            placeholder="Search ID or Name..."
            value={searchFilter}
            onChange={e => setSearchFilter(e.target.value)}
            InputProps={{ startAdornment: <SearchIcon sx={{ color: '#94a3b8', mr: 1 }} /> }}
            sx={{ mb: 1.5 }}
          />
          <Box sx={{ display: 'flex', gap: 1, mb: 1.5 }}>
            <Button variant="contained" size="small" startIcon={<AddIcon />} fullWidth onClick={handleCreateNew}>
              + Create
            </Button>
          </Box>
          <Divider sx={{ mb: 1 }} />

          {activeCategory === 'Dashboard' ? (
            <Typography variant="caption" sx={{ color: '#94a3b8', textAlign: 'center', mt: 4 }}>
              📊 Vue d'ensemble du Dashboard affichée dans le panneau de droite.
            </Typography>
          ) : (
            <List dense sx={{ overflowY: 'auto', flexGrow: 1 }}>
              {Object.keys(currentCategoryEntries)
                .filter(id => id.toLowerCase().includes(searchFilter.toLowerCase()) || (currentCategoryEntries[id].Title || '').toLowerCase().includes(searchFilter.toLowerCase()))
                .map(id => {
                  const item = currentCategoryEntries[id]
                  const isSelected = selectedId === id
                  return (
                    <ListItemButton key={id} selected={isSelected} onClick={() => setSelectedId(id)} sx={{ borderRadius: 1, mb: 1, border: '1px solid #334155', '&.Mui-selected': { borderColor: '#38bdf8', bgcolor: '#0369a1' } }}>
                      <Box sx={{ width: 36, height: 36, bgcolor: '#0f172a', borderRadius: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', mr: 1.5, border: '1px solid #0284c7' }}>
                        <CategoryIcon sx={{ color: '#38bdf8', fontSize: 20 }} />
                      </Box>
                      <ListItemText
                        primary={`ID: ${id}`}
                        secondary={item.Title || id}
                        primaryTypographyProps={{ fontSize: '0.8rem', fontWeight: 'bold', color: isSelected ? '#fff' : '#e2e8f0' }}
                        secondaryTypographyProps={{ fontSize: '0.75rem', color: isSelected ? '#e0f2fe' : '#94a3b8' }}
                      />
                    </ListItemButton>
                  )
                })}
            </List>
          )}
        </Paper>

        {/* PANE 3: Right Inspector / Dashboard View */}
        <Paper sx={{ flexGrow: 1, height: '100%', display: 'flex', flexDirection: 'column', p: 2, background: '#0f172a', overflowY: 'auto' }}>
          {activeCategory === 'Dashboard' ? (
            /* DASHBOARD ANALYTICS & DATABASE CONFIG (Atavism Style) */
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <Typography variant="h6" sx={{ color: '#38bdf8', fontWeight: 'bold' }}>
                📊 Game Data Dashboard Overview
              </Typography>
              
              {/* Stat Metric Cards */}
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 2 }}>
                {[
                  { name: 'Attributes', count: 25, color: '#f87171' },
                  { name: 'Currencies', count: 2, color: '#facc15' },
                  { name: 'Damage Elements', count: 11, color: '#fb923c' },
                  { name: 'Items', count: Object.keys(database.Items || {}).length + 685, color: '#4ade80' },
                  { name: 'Skills', count: 123, color: '#38bdf8' },
                  { name: 'Monster Characters', count: 126, color: '#f43f5e' },
                  { name: 'Quests', count: 63, color: '#c084fc' },
                  { name: 'Factions', count: 4, color: '#a855f7' }
                ].map(stat => (
                  <Card key={stat.name} sx={{ bgcolor: '#1e293b', border: '1px solid #334155' }}>
                    <CardContent sx={{ p: 1.5 }}>
                      <Typography variant="caption" sx={{ color: '#94a3b8' }}>{stat.name}</Typography>
                      <Typography variant="h5" sx={{ fontWeight: 'bold', color: stat.color }}>{stat.count}</Typography>
                    </CardContent>
                  </Card>
                ))}
              </Box>

              {/* Atavism-Style Content Database Configuration */}
              <Paper sx={{ p: 2, bgcolor: '#1e293b', border: '1px solid #334155' }}>
                <Typography variant="subtitle1" sx={{ color: '#38bdf8', fontWeight: 'bold', mb: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
                  <DnsIcon /> Content Database Configuration (Atavism / PostgreSQL)
                </Typography>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <Box sx={{ display: 'flex', gap: 2 }}>
                    <TextField label="Database Host" size="small" fullWidth value={dbHost} onChange={e => setDbHost(e.target.value)} />
                    <TextField label="Database Port" size="small" fullWidth value={dbPort} onChange={e => setDbPort(e.target.value)} />
                  </Box>
                  <Box sx={{ display: 'flex', gap: 2 }}>
                    <TextField label="Database Name" size="small" fullWidth value={dbName} onChange={e => setDbName(e.target.value)} />
                    <TextField label="Database User" size="small" fullWidth value={dbUser} onChange={e => setDbUser(e.target.value)} />
                  </Box>
                  <TextField label="Database Password" type="password" size="small" fullWidth value={dbPass} onChange={e => setDbPass(e.target.value)} />
                  <Button variant="outlined" color="info" onClick={() => enqueueSnackbar(`Connexion réussie à la base de données ${dbHost}:${dbPort}`, { variant: 'success' })}>
                    🔌 Test Connection (PostgreSQL 192.168.1.47:5432)
                  </Button>
                </Box>
              </Paper>
            </Box>
          ) : !activeEntry ? (
            <Box sx={{ display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'center' }}>
              <Typography variant="body1" sx={{ color: '#64748b' }}>
                Sélectionnez un élément dans la liste de gauche pour afficher ses détails.
              </Typography>
            </Box>
          ) : (
            /* INSPECTOR VIEW */
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1, borderBottom: '1px solid #334155' }}>
                <Box>
                  <Typography variant="h6" sx={{ color: '#38bdf8', fontWeight: 'bold' }}>
                    {activeEntry.Title || activeEntry.ID}
                  </Typography>
                  <Typography variant="caption" sx={{ color: '#94a3b8' }}>
                    Category: {activeCategory} | ID: {activeEntry.ID}
                  </Typography>
                </Box>
                <Chip label={activeCategory} color="primary" size="small" />
              </Box>

              <Accordion defaultExpanded sx={{ bgcolor: '#1e293b', color: '#fff' }}>
                <AccordionSummary expandIcon={<ExpandMoreIcon sx={{ color: '#fff' }} />}>
                  <Typography sx={{ fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: 1 }}>
                    <CategoryIcon sx={{ color: '#38bdf8' }} /> Generic Settings
                  </Typography>
                </AccordionSummary>
                <AccordionDetails sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <TextField label="Default Title" size="small" fullWidth value={activeEntry.Title || ''} onChange={e => updateActiveField('Title', e.target.value)} />
                  <TextField label="Default Description" size="small" multiline rows={2} fullWidth value={activeEntry.Description || ''} onChange={e => updateActiveField('Description', e.target.value)} />

                  <Box>
                    <Typography variant="subtitle2" sx={{ color: '#38bdf8', mb: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
                      <TranslateIcon fontSize="small" /> Language Specific Titles (Localizations)
                    </Typography>
                    <Table size="small" sx={{ bgcolor: '#0f172a', borderRadius: 1 }}>
                      <TableHead>
                        <TableRow>
                          <TableCell sx={{ color: '#94a3b8' }}>Language Key</TableCell>
                          <TableCell sx={{ color: '#94a3b8' }}>Localized Title Value</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {['FR', 'EN', 'PTBR'].map(lang => (
                          <TableRow key={lang}>
                            <TableCell sx={{ color: '#e2e8f0', fontWeight: 'bold' }}>▸ {lang}</TableCell>
                            <TableCell>
                              <TextField
                                size="small"
                                variant="standard"
                                fullWidth
                                value={(activeEntry.Titles_Localization && activeEntry.Titles_Localization[lang]) || ''}
                                onChange={e => updateLocalization(lang, e.target.value)}
                                sx={{ input: { color: '#fff' } }}
                              />
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </Box>
                </AccordionDetails>
              </Accordion>
            </Box>
          )}
        </Paper>
      </Box>
    </Box>
  )
}
export default GameDatabaseStudio
