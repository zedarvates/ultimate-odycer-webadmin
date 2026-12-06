import { Suspense, lazy } from 'react'
import { useTranslation } from 'react-i18next'
import { Routes, Route, Navigate } from 'react-router-dom'
import { Alert, Box, CircularProgress } from '@mui/material'
import { PRIVATE_PILOT } from './config/runtime.config'
import { useAuth } from './contexts/AuthContext'
import ProtectedRoute from './components/auth/ProtectedRoute'
import Layout from './components/common/Layout'
import { USER_ROLES } from './types/api'


// Pages components
import LoginPage from './components/auth/LoginPage'

// Lazy loaded components for better performance
const Dashboard = lazy(() => import('./components/dashboard/Dashboard'))
const ServerManagement = lazy(() => import('./components/server/ServerManagement'))
const PlayerManagement = lazy(() => import('./components/players/PlayerManagement'))
const GuildManagement = lazy(() => import('./components/guilds/GuildManagement'))
const Monitoring = lazy(() => import('./components/monitoring/Monitoring'))
const ConfigEditor = lazy(() => import('./components/config/ConfigEditor'))
const TemplateManager = lazy(() => import('./components/config/TemplateManager'))
const BiomeManager = lazy(() => import('./components/biomes/BiomeManager'))
const PlayerBehaviorReports = lazy(() => import('./components/analytics/PlayerBehaviorReports'))
const RevenueAnalytics = lazy(() => import('./components/analytics/RevenueAnalytics'))
const CustomDashboards = lazy(() => import('./components/analytics/CustomDashboards'))
const EconomyManagement = lazy(() => import('./components/economy/EconomyManagement'))
const SupportTickets = lazy(() => import('./components/assistance/SupportTickets'))
const CommunityManager = lazy(() => import('./components/assistance/CommunityManager'))
const InstanceLicense = lazy(() => import('./components/system/InstanceLicense'))
const UpdateManager = lazy(() => import('./components/system/UpdateManager'))
const MultiStoreHub = lazy(() => import('./components/economy/MultiStoreHub'))
const DynamicWorlds = lazy(() => import('./components/dynamic-worlds/DynamicWorlds'))
const WorldRecipePublisher = lazy(() => import('./components/world/WorldRecipePublisher'))
const OdycerGuard = lazy(() => import('./components/security/OdycerGuard'))
const AethericTerminal = lazy(() => import('./components/terminal/AethericTerminal'))
const SessionManager = lazy(() => import('./components/security/SessionManager'))
const ProfileManager = lazy(() => import('./components/auth/ProfileManager'))
const ModulePlaceholder = lazy(() => import('./components/common/ModulePlaceholder'))
const PlayerInvestigation = lazy(() => import('./components/players/PlayerInvestigation'))
const ClusterManager = lazy(() => import('./components/server/ClusterManager'))
const LiveBalancer = lazy(() => import('./components/server/LiveBalancer'))
const ServerWizard = lazy(() => import('./components/config/ServerWizard'))
const RankingManager = lazy(() => import('./components/players/RankingManager'))
const WeatherControl = lazy(() => import('./components/world/WeatherControl'))
const EventManager = lazy(() => import('./components/world/EventManager'))
const AuditPanel = lazy(() => import('./components/security/AuditPanel'))
const CharacterManagement = lazy(() => import('./components/players/CharacterManagement'))
const FactoryPanel = lazy(() => import('./components/factory/FactoryPanel'))
const DatabaseBackupPanel = lazy(() => import('./components/system/DatabaseBackupPanel'))
const NpcAiStudio = lazy(() => import('./components/ai/NpcAiStudio'))
const ReplaySpectator = lazy(() => import('./components/security/ReplaySpectator'))
const ClusterTopologyMap = lazy(() => import('./components/server/ClusterTopologyMap'))
const WasmSandboxManager = lazy(() => import('./components/config/WasmSandboxManager'))
const HapticProfileEditor = lazy(() => import('./components/config/HapticProfileEditor'))
const ServerAddonsHub = lazy(() => import('./components/assistance/ServerAddonsHub'))
const RefundsPanel = lazy(() => import('./components/economy/RefundsPanel'))
const OperatingCosts = lazy(() => import('./components/analytics/OperatingCosts'))
const AccountKeysManager = lazy(() => import('./components/players/AccountKeysManager'))
const ResetPasswordPage = lazy(() => import('./components/auth/ResetPasswordPage'))

// ServUO Admin, Security, Hardware Telemetry & Self-Healing Tabs
const LiveEntityInspectorTab = lazy(() => import('./components/world/LiveEntityInspectorTab'))
const GmTicketQueueTab = lazy(() => import('./components/assistance/GmTicketQueueTab'))
const FirewallSecurityControlTab = lazy(() => import('./components/security/FirewallSecurityControlTab'))
const PacketDiagnosticsTab = lazy(() => import('./components/monitoring/PacketDiagnosticsTab'))
const HardwareClusterTopologyTab = lazy(() => import('./components/monitoring/HardwareClusterTopologyTab'))
const SelfHealingAndBackupsTab = lazy(() => import('./components/system/SelfHealingAndBackupsTab'))
const ChampionAndFactionWarTab = lazy(() => import('./components/world/ChampionAndFactionWarTab'))
const BodAndVirtuesTab = lazy(() => import('./components/world/BodAndVirtuesTab'))

// Loading component
const LoadingScreen = ({ message }: { message?: string } = {}) => (
  <Box
    display="flex"
    justifyContent="center"
    alignItems="center"
    flexDirection="column"
    gap={2}
    px={2}
    minHeight="100vh"
    sx={{ bgcolor: '#0a0a0c' }}
  >
    <CircularProgress />
    {message && <Alert severity="info" role="status">{message}</Alert>}
  </Box>
)

function App() {
  const { t } = useTranslation()
  const { isAuthenticated, isLoading, isRateLimited } = useAuth()

  if (isLoading) {
    return <LoadingScreen message={isRateLimited ? t('interface.authRateLimited') : undefined} />
  }

  return (
    <Suspense fallback={<LoadingScreen />}>
      <Routes>
        {/* Public routes */}
        <Route
          path="/reset-password"
          element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <ResetPasswordPage />}
        />
        <Route
          path="/login"
          element={
            isAuthenticated ? <Navigate to="/dashboard" replace /> : <LoginPage />
          }
        />

        {/* Protected routes */}
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="profile" element={<ProfileManager />} />
          <Route path="server" element={<ServerManagement />} />
          <Route path="players" element={<PlayerManagement />} />
          <Route path="guilds" element={<GuildManagement />} />
          <Route path="monitoring" element={<Monitoring />} />
          <Route path="biomes" element={<BiomeManager />} />
          <Route path="map-editor" element={<Alert severity="info">Cet éditeur est disponible dans l’édition privée.</Alert>} />
          <Route path="world/world-recipes" element={<ProtectedRoute requiredRole={USER_ROLES.ADMIN}><WorldRecipePublisher /></ProtectedRoute>} />
          <Route path="editors-hub" element={<Alert severity="info">Cet éditeur est disponible dans l’édition privée.</Alert>} />
          <Route path="dynamic-worlds" element={<DynamicWorlds />} />
          <Route path="config" element={<ProtectedRoute requiredRole={USER_ROLES.ADMIN}><ConfigEditor /></ProtectedRoute>} />
          <Route path="templates" element={<ProtectedRoute requiredRole={USER_ROLES.ADMIN}><TemplateManager /></ProtectedRoute>} />
          <Route path="analytics/player-behavior" element={<PlayerBehaviorReports />} />
          <Route path="analytics/revenue" element={<RevenueAnalytics />} />
          <Route path="analytics/custom" element={<CustomDashboards />} />
          <Route path="economy" element={<ProtectedRoute requiredRole={USER_ROLES.ADMIN}><EconomyManagement /></ProtectedRoute>} />
          <Route path="economy/stores" element={<ProtectedRoute requiredRole={USER_ROLES.ADMIN}><MultiStoreHub /></ProtectedRoute>} />
          <Route path="assistance/tickets" element={<ProtectedRoute requiredRole={USER_ROLES.MODERATOR}><SupportTickets /></ProtectedRoute>} />
          <Route path="assistance/community" element={<ProtectedRoute requiredRole={USER_ROLES.MODERATOR}><CommunityManager /></ProtectedRoute>} />
          <Route path="system/license" element={<ProtectedRoute requiredRole={USER_ROLES.ADMIN}><InstanceLicense /></ProtectedRoute>} />
          <Route path="system/updates" element={<ProtectedRoute requiredRole={USER_ROLES.ADMIN}><UpdateManager /></ProtectedRoute>} />
          <Route path="assistance/legal" element={<Navigate to="/system/license" replace />} />
          <Route path="world/weather" element={<WeatherControl />} />
          <Route path="world/events" element={<EventManager />} />
          <Route path="players/rankings" element={<RankingManager />} />
          <Route path="security/guard" element={<ProtectedRoute requiredRole={USER_ROLES.ADMIN}><OdycerGuard /></ProtectedRoute>} />
          <Route path="security/sessions" element={<ProtectedRoute requiredRole={USER_ROLES.ADMIN}><SessionManager /></ProtectedRoute>} />
          <Route path="security/audit" element={<ProtectedRoute requiredRole={USER_ROLES.ADMIN}><AuditPanel /></ProtectedRoute>} />
          <Route path="server/terminal" element={<ProtectedRoute requiredRole={USER_ROLES.ADMIN}><AethericTerminal /></ProtectedRoute>} />
          <Route path="server/cluster" element={<ProtectedRoute requiredRole={USER_ROLES.ADMIN}><ClusterManager /></ProtectedRoute>} />
          <Route path="server/balancer" element={<ProtectedRoute requiredRole={USER_ROLES.ADMIN}><LiveBalancer /></ProtectedRoute>} />
          <Route path="server/setup" element={<ProtectedRoute requiredRole={USER_ROLES.ADMIN}><ServerWizard /></ProtectedRoute>} />
          <Route path="server/factory" element={<ProtectedRoute requiredRole={USER_ROLES.ADMIN}><FactoryPanel /></ProtectedRoute>} />
          <Route path="system/backups" element={<ProtectedRoute requiredRole={USER_ROLES.ADMIN}><DatabaseBackupPanel /></ProtectedRoute>} />
          <Route path="players/investigation" element={<ProtectedRoute requiredRole={USER_ROLES.MODERATOR}><PlayerInvestigation /></ProtectedRoute>} />
          <Route path="players/characters" element={<CharacterManagement />} />
          <Route path="ai/npc-studio" element={<ProtectedRoute requiredRole={USER_ROLES.ADMIN}><NpcAiStudio /></ProtectedRoute>} />
          <Route path="security/replay-spectator" element={<ProtectedRoute requiredRole={USER_ROLES.ADMIN}><ReplaySpectator /></ProtectedRoute>} />
          <Route path="server/topology" element={<ProtectedRoute requiredRole={USER_ROLES.ADMIN}><ClusterTopologyMap /></ProtectedRoute>} />
          <Route path="config/wasm-sandbox" element={<ProtectedRoute requiredRole={USER_ROLES.ADMIN}><WasmSandboxManager /></ProtectedRoute>} />
          <Route path="config/haptic-profile" element={<ProtectedRoute requiredRole={USER_ROLES.ADMIN}><HapticProfileEditor /></ProtectedRoute>} />
          <Route path="config/addons" element={<ProtectedRoute requiredRole={USER_ROLES.ADMIN}><ServerAddonsHub /></ProtectedRoute>} />
          <Route path="assistance/addons" element={<Navigate to="/config/addons" replace />} />
          <Route path="economy/refunds" element={<ProtectedRoute requiredRole={USER_ROLES.ADMIN}><RefundsPanel /></ProtectedRoute>} />
          <Route path="analytics/operating-costs" element={<OperatingCosts />} />
          <Route path="players/account-keys" element={<ProtectedRoute requiredRole={USER_ROLES.ADMIN}><AccountKeysManager /></ProtectedRoute>} />
          <Route path="world/live-inspector" element={<ProtectedRoute requiredRole={USER_ROLES.MODERATOR}>{PRIVATE_PILOT ? <Alert severity="info">Inspecteur d’entités indisponible. Il nécessite un raccordement à l’état du jeu.</Alert> : <LiveEntityInspectorTab />}</ProtectedRoute>} />
          <Route path="assistance/gm-tickets" element={<ProtectedRoute requiredRole={USER_ROLES.MODERATOR}><GmTicketQueueTab /></ProtectedRoute>} />
          <Route path="security/firewall" element={<ProtectedRoute requiredRole={USER_ROLES.ADMIN}><FirewallSecurityControlTab /></ProtectedRoute>} />
          <Route path="monitoring/packets" element={<ProtectedRoute requiredRole={USER_ROLES.ADMIN}><PacketDiagnosticsTab /></ProtectedRoute>} />
          <Route path="monitoring/hardware-cluster" element={<ProtectedRoute requiredRole={USER_ROLES.ADMIN}>{PRIVATE_PILOT ? <Alert severity="info">Télémétrie matérielle indisponible. Aucune sonde d’hôte ou de cluster n’est configurée sur le pilote.</Alert> : <HardwareClusterTopologyTab />}</ProtectedRoute>} />
          <Route path="system/self-healing" element={<ProtectedRoute requiredRole={USER_ROLES.ADMIN}><SelfHealingAndBackupsTab /></ProtectedRoute>} />
          <Route path="world/champion-war" element={<ProtectedRoute requiredRole={USER_ROLES.ADMIN}>{PRIVATE_PILOT ? <Alert severity="info">Champions, parangons et factions indisponibles sur le pilote. Les collecteurs du jeu ne sont pas raccordés.</Alert> : <ChampionAndFactionWarTab />}</ProtectedRoute>} />
          <Route path="world/bod-virtues" element={<ProtectedRoute requiredRole={USER_ROLES.ADMIN}>{PRIVATE_PILOT ? <Alert severity="info">Contrats, Peerless et vertus indisponibles sur le pilote. Les collecteurs du jeu ne sont pas raccordés.</Alert> : <BodAndVirtuesTab />}</ProtectedRoute>} />
          <Route path="module/:moduleName" element={<ModulePlaceholder />} />


        </Route>

        {/* Catch all */}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Suspense>
  )
}

export default App
