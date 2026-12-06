import React, { useState } from 'react'
import { Link, Outlet, useNavigate, useLocation } from 'react-router-dom'
import {
  Box,
  ButtonBase,
  Drawer,
  AppBar,
  Toolbar,
  List,
  Typography,
  Divider,
  IconButton,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  useTheme,
  useMediaQuery,
  Tooltip,
  Avatar
} from '@mui/material'
import {
  Menu as MenuIcon,
  Dashboard as DashboardIcon,
  Settings as SettingsIcon,
  People as PeopleIcon,
  Group as GuildIcon,
  Assessment as AssessmentIcon,
  Logout as LogoutIcon,
  Analytics as AnalyticsIcon,
  MonetizationOn as EconomyIcon,
  ExpandLess,
  ExpandMore,
  SettingsRemote as CommandIcon,
  History as LogsIcon,
  SupportAgent as SupportIcon,
  Map as MapIcon,
  Terrain as DungeonIcon,
  AccountBalance as TreasuryIcon,
  Security as SecurityIcon,
  Public as WorldIcon,
  Store as ShopIcon,
  Announcement as AnnouncementIcon,
  SystemUpdateAlt as UpdateIcon,
  VpnKey as LicenseIcon,
  Psychology as AIIcon,
  Cloud as CloudIcon,
  Layers as LayersIcon,
  AutoFixHigh as MagicIcon,
  Dashboard as AnalyticsDashIcon,
  Animation as AnimationIcon,
  AutoFixNormal as GlassIcon,
  Key as KeyIcon,
  Lock as LockIcon,
  Face as FaceIcon,
  Build as FactoryIcon,
  Storage as StorageIcon,
  CloudUpload as CloudUploadIcon,
  Extension as ExtensionIcon,
} from '@mui/icons-material'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../contexts/AuthContext'
import { useSnackbar } from 'notistack'
import ErrorBoundary from './ErrorBoundary'
import PremiumBackground from './PremiumBackground'
import { useUISettings } from '../../contexts/UISettingsContext'
import ServerSelector from './ServerSelector'
import SystAIFloatingWidget from './SystAIFloatingWidget'
import CodexRequest from './CodexRequest'
import LanguagePicker from './LanguagePicker'

const drawerWidth = 240
const toolbarHeight = 64

const menuItems = [
  { label: 'dashboard', icon: <DashboardIcon />, path: '/dashboard' },
  { label: 'command', icon: <CommandIcon />, path: '/server/terminal' },
  { label: 'eventsLog', icon: <LogsIcon />, path: '/monitoring' },
]

const Layout: React.FC = () => {
  const { pathname } = useLocation()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [playersOpen, setPlayersOpen] = useState(false)
  const [worldOpen, setWorldOpen] = useState(false)
  const [economyOpen, setEconomyOpen] = useState(false)
  const [analyticsOpen, setAnalyticsOpen] = useState(false)
  const [systemOpen, setSystemOpen] = useState(false)
  const [configOpen, setConfigOpen] = useState(false)
  const [assistanceOpen, setAssistanceOpen] = useState(false)

  const theme = useTheme()
  const isMobile = useMediaQuery(theme.breakpoints.down('md'))
  const navigate = useNavigate()
  const { user, logout } = useAuth()
  const { enqueueSnackbar } = useSnackbar()
  const { t, i18n } = useTranslation()
  const label = (key: string) => key === 'command' ? t('terminal.title') : t('interface.' + key)
  const rtl = i18n.dir() === 'rtl'
  const { motionReduced, setMotionReduced, glassmorphismEnabled, setGlassmorphismEnabled } = useUISettings()

  const toggleMotion = () => {
    setMotionReduced(!motionReduced)
    enqueueSnackbar(motionReduced ? 'Animations réactivées' : 'Mode performance activé', { variant: 'info' })
  }

  const toggleGlass = () => {
    setGlassmorphismEnabled(!glassmorphismEnabled)
    enqueueSnackbar(glassmorphismEnabled ? 'Effets visuels réduits' : 'Mode Premium (Glassmorphism) activé', { variant: 'info' })
  }

  const closeMobileDrawer = () => setMobileOpen(false)

  const handleMenuClick = (path: string) => {
    navigate(path)
    if (isMobile) {
      setMobileOpen(false)
    }
  }

  const handleLogout = async () => {
    try {
      await logout()
      enqueueSnackbar('Déconnexion réussie', { variant: 'success' })
      navigate('/login')
    } catch {
      enqueueSnackbar('Erreur lors de la déconnexion', { variant: 'error' })
    }
  }

  const drawer = (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <Toolbar sx={{
        bgcolor: 'rgba(25, 25, 30, 0.6)',
        backdropFilter: 'blur(10px)',
        borderBottom: '1px solid rgba(255,255,255,0.05)'
      }}>
        <Typography variant="h6" noWrap component="div" className="gradient-text" fontWeight="bold">
          Ultimate Odycer Admin
        </Typography>
      </Toolbar>
      <List sx={{ flexGrow: 1, overflowY: 'auto', py: 1 }}>
        {menuItems.map((item) => (
          <ListItem key={item.label} disablePadding>
            <ListItemButton
              onClick={() => handleMenuClick(item.path)}
              sx={{
                mx: 1,
                borderRadius: 2,
                mb: 0.5,
                '&:hover': { bgcolor: 'rgba(255,255,255,0.05)' }
              }}
            >
              <ListItemIcon sx={{ minWidth: 40, color: 'primary.main' }}>
                {item.icon}
              </ListItemIcon>
              <ListItemText
                primary={label(item.label)}
                primaryTypographyProps={{ variant: 'body2', fontWeight: 500 }}
              />
            </ListItemButton>
          </ListItem>
        ))}

        <Divider sx={{ my: 1, opacity: 0.1 }} />

        {/* Sections grouped with titles */}
        {[
          {
            label: 'players',
            open: playersOpen,
            setOpen: setPlayersOpen,
            icon: <PeopleIcon />,
            items: [
              { label: 'playerList', path: "/players", icon: <PeopleIcon /> },
              { label: 'rankings', path: "/players/rankings", icon: <AssessmentIcon /> },
              { label: 'investigation', path: "/players/investigation", icon: <LogsIcon /> },
              { label: 'guilds', path: "/guilds", icon: <GuildIcon /> },
              { label: 'characters', path: "/players/characters", icon: <FaceIcon /> },
              { label: 'accountKeys', path: "/players/account-keys", icon: <KeyIcon /> }
            ]
          },
          {
            label: 'worlds',
            open: worldOpen,
            setOpen: setWorldOpen,
            icon: <WorldIcon />,
            items: [
              { label: 'editors', path: "/editors-hub", icon: <MagicIcon /> },
              { label: 'inspector', path: "/world/live-inspector", icon: <MagicIcon /> },
              { label: 'biomes', path: "/biomes", icon: <LayersIcon /> },
              { label: 'planetPublish', path: "/world/world-recipes", icon: <CloudUploadIcon /> },
              { label: 'dynamicWorlds', path: "/dynamic-worlds", icon: <CloudIcon /> },
              { label: 'weather', path: "/world/weather", icon: <CloudIcon /> },
              { label: 'liveEvents', path: "/world/events", icon: <AnnouncementIcon /> },
              { label: 'map', path: "/map-editor", icon: <MapIcon /> },
              { label: 'champions', path: "/world/champion-war", icon: <DungeonIcon /> },
              { label: 'contracts', path: "/world/bod-virtues", icon: <DungeonIcon /> }
            ]
          },
          {
            label: 'economy',
            open: economyOpen,
            setOpen: setEconomyOpen,
            icon: <EconomyIcon />,
            items: [
              { label: 'economyDashboard', path: "/economy", icon: <EconomyIcon /> },
              { label: 'stores', path: "/economy/stores", icon: <ShopIcon /> },
              { label: 'refunds', path: "/economy/refunds", icon: <TreasuryIcon /> },
              { label: 'operatingCosts', path: "/analytics/operating-costs", icon: <AssessmentIcon /> }
            ]
          },
          {
            label: 'analytics',
            open: analyticsOpen,
            setOpen: setAnalyticsOpen,
            icon: <AnalyticsIcon />,
            items: [
              { label: 'behavior', path: "/analytics/player-behavior", icon: <AIIcon /> },
              { label: 'revenue', path: "/analytics/revenue", icon: <TreasuryIcon /> },
              { label: 'custom', path: "/analytics/custom", icon: <AnalyticsDashIcon /> }
            ]
          },
          {
            label: 'config',
            open: configOpen,
            setOpen: setConfigOpen,
            icon: <SettingsIcon />,
            items: [
              { label: 'globalEditor', path: "/config", icon: <MagicIcon /> },
              { label: 'setup', path: "/server/setup", icon: <MagicIcon /> },
              { label: 'templates', path: "/templates", icon: <LogsIcon /> },
              { label: 'addons', path: "/config/addons", icon: <ExtensionIcon /> },
              { label: 'wasm', path: "/config/wasm-sandbox", icon: <SettingsIcon /> },
              { label: 'haptics', path: "/config/haptic-profile", icon: <MagicIcon /> }
            ]
          },
          {
            label: 'system',
            open: systemOpen,
            setOpen: setSystemOpen,
            icon: <SettingsIcon />,
            items: [
              { label: 'serverStatus', path: "/server", icon: <SettingsIcon /> },
              { label: 'license', path: "/system/license", icon: <LicenseIcon /> },
              { label: 'updates', path: "/system/updates", icon: <UpdateIcon /> },
              { label: 'hardware', path: "/monitoring/hardware-cluster", icon: <StorageIcon /> },
              { label: 'firewall', path: "/security/firewall", icon: <LockIcon /> },
              { label: 'healing', path: "/system/self-healing", icon: <StorageIcon /> },
              { label: 'packets', path: "/monitoring/packets", icon: <AssessmentIcon /> },
              { label: 'cluster', path: "/server/cluster", icon: <CloudIcon /> },
              { label: 'topology', path: "/server/topology", icon: <CloudIcon /> },
              { label: 'balancer', path: "/server/balancer", icon: <CommandIcon /> },
              { label: 'factory', path: "/server/factory", icon: <FactoryIcon /> },
              { label: 'backups', path: "/system/backups", icon: <StorageIcon /> },
              { label: 'monitor', path: "/monitoring", icon: <AssessmentIcon /> },
              { label: 'guard', path: "/security/guard", icon: <SecurityIcon /> },
              { label: 'replay', path: "/security/replay-spectator", icon: <SecurityIcon /> },
              { label: 'npc', path: "/ai/npc-studio", icon: <AIIcon /> },
              { label: 'sessions', path: "/security/sessions", icon: <KeyIcon /> },
              { label: 'audit', path: "/security/audit", icon: <LogsIcon /> }
            ]
          },
          {
            label: 'support',
            open: assistanceOpen,
            setOpen: setAssistanceOpen,
            icon: <SupportIcon />,
            items: [
              { label: 'gmTickets', path: "/assistance/gm-tickets", icon: <SupportIcon /> },
              { label: 'tickets', path: "/assistance/tickets", icon: <SupportIcon /> },
              { label: 'community', path: "/assistance/community", icon: <AnnouncementIcon /> }
            ]
          }
        ].map((section) => (
          <React.Fragment key={section.label}>
            <ListItem disablePadding>
              <ListItemButton
                onClick={() => section.setOpen(!section.open)}
                aria-expanded={section.open}
                sx={{
                  mx: 1,
                  borderRadius: 2,
                  mb: 0.5,
                  '&:hover': { bgcolor: 'rgba(255,255,255,0.05)' }
                }}
              >
                <ListItemIcon sx={{ minWidth: 40 }}>{section.icon}</ListItemIcon>
                <ListItemText
                  primary={label(section.label)}
                  primaryTypographyProps={{ variant: 'body2', fontWeight: 600 }}
                />
                {section.open ? <ExpandLess /> : <ExpandMore />}
              </ListItemButton>
            </ListItem>
            {section.open && section.items.map((subItem) => (
                <ListItem key={subItem.label} disablePadding>
                  <ListItemButton
                    onClick={() => handleMenuClick(subItem.path)}
                    sx={{
                      paddingInlineStart: '44px',
                      mx: 1,
                      borderRadius: 2,
                      mb: 0.5,
                      color: 'text.primary',
                      '&:hover, &.Mui-focusVisible': { bgcolor: 'rgba(255,255,255,0.08)' },
                      '&.Mui-focusVisible': { outline: '2px solid currentColor', outlineOffset: -2 },
                    }}
                  >
                    <ListItemIcon sx={{ minWidth: 32, color: 'text.secondary' }}>{subItem.icon}</ListItemIcon>
                    <ListItemText
                      primary={label(subItem.label)}
                      primaryTypographyProps={{
                        variant: 'body2',
                        fontWeight: 500,
                        sx: { color: 'inherit' }
                      }}
                    />
                  </ListItemButton>
                </ListItem>
              ))}
          </React.Fragment>
        ))}
      </List>
      <Divider sx={{ opacity: 0.1 }} />
      <List sx={{ py: 1, display: { xs: 'block', md: 'none' } }}>
        {user && (
          <>
            <ListItem disablePadding>
              <ListItemButton onClick={toggleMotion} aria-pressed={motionReduced}>
                <ListItemIcon><AnimationIcon /></ListItemIcon>
                <ListItemText primary={label('reduceMotion')} />
              </ListItemButton>
            </ListItem>
            <ListItem disablePadding>
              <ListItemButton onClick={toggleGlass} aria-pressed={glassmorphismEnabled}>
                <ListItemIcon><GlassIcon /></ListItemIcon>
                <ListItemText primary={label('glassEffects')} />
              </ListItemButton>
            </ListItem>
          </>
        )}
      </List>
      <List sx={{ py: 1 }}>
        <ListItem disablePadding>
          <ListItemButton
            onClick={handleLogout}
            sx={{
              mx: 1,
              borderRadius: 2,
              color: 'error.main',
              '&:hover': { bgcolor: 'rgba(244,67,54,0.05)' }
            }}
          >
            <ListItemIcon sx={{ minWidth: 40, color: 'inherit' }}>
              <LogoutIcon />
            </ListItemIcon>
            <ListItemText
              primary={label('logout')}
              primaryTypographyProps={{ variant: 'body2', fontWeight: 600 }}
            />
          </ListItemButton>
        </ListItem>
      </List>
    </Box>
  );

  return (
    <Box sx={{ display: 'flex' }}>
      <PremiumBackground />
      <AppBar
        position="fixed"
        elevation={0}
        sx={{
          width: { md: `calc(100% - ${drawerWidth}px)` },
          left: rtl ? 0 : 'auto',
          right: rtl ? 'auto' : 0,
          bgcolor: 'rgba(18, 18, 22, 0.8)',
          backdropFilter: 'blur(12px)',
          borderBottom: '1px solid rgba(255,255,255,0.05)',
          zIndex: { xs: theme.zIndex.appBar, md: theme.zIndex.drawer + 1 },
        }}
      >
        <Toolbar sx={{
          minHeight: toolbarHeight,
          gap: { xs: 0.5, sm: 1, md: 2 },
          px: { xs: 1, md: 3 },
        }}>
          <IconButton
            color="inherit"
            aria-label={label('menu')}
            aria-expanded={mobileOpen}
            aria-controls={mobileOpen ? 'mobile-navigation' : undefined}
            onClick={() => setMobileOpen(true)}
            sx={{ width: 44, height: 44, flexShrink: 0, display: { md: 'none' } }}
          >
            <MenuIcon />
          </IconButton>
          <Box sx={{ flex: '1 1 0', minWidth: 0, display: { xs: 'none', md: 'flex' }, alignItems: 'center', gap: 1.5 }}>
            <Typography variant="h6" noWrap component="div" fontWeight="bold">
              {label('adminDashboard')}
            </Typography>
            <Typography variant="caption" sx={{
              flexShrink: 0, fontWeight: 700, whiteSpace: 'nowrap', color: 'text.secondary',
              bgcolor: 'action.hover', px: 1, py: 0.5, borderRadius: 1,
            }}>
              Zig v2
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', flex: { xs: '1 1 0', md: '0 1 300px' }, minWidth: 0 }}>
            <ServerSelector />
          </Box>
          {user && (
            <Box display="flex" alignItems="center" sx={{ gap: { xs: 0.5, md: 1 }, flexShrink: 0 }}>
              <Box sx={{ display: { xs: 'none', md: 'flex' }, gap: 1 }}>
                <Tooltip title={label('reduceMotion')}>
                  <IconButton onClick={toggleMotion} aria-label={label('reduceMotion')} aria-pressed={motionReduced}
                    color={motionReduced ? 'secondary' : 'inherit'} size="small">
                    <AnimationIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
                <Tooltip title={label('glassEffects')}>
                  <IconButton onClick={toggleGlass} aria-label={label('glassEffects')} aria-pressed={glassmorphismEnabled}
                    color={glassmorphismEnabled ? 'secondary' : 'inherit'} size="small">
                    <GlassIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Box>
              <LanguagePicker compact={isMobile} />
              <ButtonBase
                component={Link}
                to="/profile"
                aria-label={label('profile')}
                sx={{
                  minWidth: 44, minHeight: 44, gap: 1, borderRadius: 2,
                  '&:hover': { bgcolor: 'action.hover' },
                  '&.Mui-focusVisible': { outline: '2px solid currentColor', outlineOffset: 2 },
                }}
              >
                <Box sx={{ minWidth: 0, maxWidth: 104, textAlign: 'end', display: { xs: 'none', lg: 'block' } }}>
                  <Typography variant="body2" fontWeight="bold" noWrap>
                    {user.username}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'uppercase', letterSpacing: 1 }}>
                    {user.role}
                  </Typography>
                </Box>
                <Avatar sx={{ width: 32, height: 32, bgcolor: 'primary.main', fontSize: '0.8rem' }}>
                  {user.username.charAt(0).toUpperCase()}
                </Avatar>
              </ButtonBase>
              <Box className="status-pulse" sx={{ display: { xs: 'none', lg: 'block' } }} />
            </Box>
          )}
        </Toolbar>
      </AppBar>

      <Box
        component="nav"
        sx={{ width: { md: drawerWidth }, flexShrink: { md: 0 } }}
      >
        <Drawer
          anchor={rtl ? 'right' : 'left'}
          variant="temporary"
          open={mobileOpen}
          onClose={closeMobileDrawer}
          slotProps={{ paper: { id: 'mobile-navigation', 'aria-label': label('menu') } }}
          ModalProps={{
            keepMounted: true,
          }}
          sx={{
            display: { xs: 'block', md: 'none' },
            '& .MuiDrawer-paper': {
              boxSizing: 'border-box',
              width: drawerWidth,
              bgcolor: 'rgb(18, 18, 22)',
              borderInlineEnd: '1px solid rgba(255,255,255,0.05)'
            },
          }}
        >
          {drawer}
        </Drawer>
        <Drawer
          anchor={rtl ? 'right' : 'left'}
          variant="permanent"
          sx={{
            display: { xs: 'none', md: 'block' },
            '& .MuiDrawer-paper': {
              boxSizing: 'border-box',
              width: drawerWidth,
              bgcolor: 'rgb(18, 18, 22)',
              borderInlineEnd: '1px solid rgba(255,255,255,0.05)'
            },
          }}
          open
        >
          {drawer}
        </Drawer>
      </Box>

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          minWidth: 0,
          p: 0, // Padding handled by components
          width: { xs: '100%', md: `calc(100% - ${drawerWidth}px)` },
          overflowX: 'hidden',
          mt: toolbarHeight + 'px',
          minHeight: '100vh',
          bgcolor: 'rgb(10, 10, 12)',
        }}
      >
        <Box sx={{ p: 3 }}>
          <CodexRequest />
          <ErrorBoundary key={pathname}>
            <Outlet />
          </ErrorBoundary>
        </Box>
      </Box>

      {/* Floating SystAI LLM Assistant Switch & Window */}
      <SystAIFloatingWidget />
    </Box>
  )
}

export default Layout
