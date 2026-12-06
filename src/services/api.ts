import { readSystemSnapshot } from './systemContracts';
import type { SystemData, SystemResource, SystemSnapshot } from './systemContracts';
import axios from 'axios';
import { readPlayers, readGuilds, readCollection, readMarketplaceTransactions, readAuctions, readWorldStatus, readWorldMetrics } from './adminContracts';
import type { AxiosInstance, AxiosError, AxiosProgressEvent } from 'axios';
import type {
  User,
  LoginRequest,
  GemRefund,
  PasswordResetResponse,
  LoginResponse,
  Player,
  PlayerStats,
  PlayerAppearance,
  GalleryEntry,
  ServerStatus,
  HealthCheck,
  DatabaseMonitoring,
  ActionResponse,
  Guild,
  GuildMember,
  GuildStats,
  GuildWar,
  GuildAlliance,
  GuildRank,
  GuildBank,
  GuildTaxConfig,
  GuildBankAuditLog,
  Currency,
  CurrencyBalance,
  MarketplaceTransaction,
  AuctionItem,
  EconomicReport,
  EconomicConfig,
  LogEntry,
  AuditLogEntry,
  RevenueAnalytics,
  SystemConfig,
  PlayerBehaviorAnalytics,
  RealTimeMetric,
  Ticket,
  FeedbackIntakeSnapshot,
  LicenseStatus,
  LicenseValidationResponse,
  ShopItem,
  ShopQueueResponse,
  AdminAuctionListResponse,
  Poll,
  Announcement,
  ClusterInfo,
  GameRules,
  AdminStats,
  Shard,
  WeatherInfo,
  WeatherForecast,
  WorldEvent,
  EventTemplate,
  RankingCategory,
  RankingEntry,
  AuthSession,
  ClientPerformanceEvent,
  AntiCheatViolationsResponse,
  AntiCheatConfig,
  AntiCheatAction,
} from '../types/api';
import type {
  WorldRecipeBeginResponse,
  WorldRecipeCancelReceipt,
  WorldRecipeChunkReceipt,
  WorldRecipePublicationReceipt,
  WorldRecipeUploadSession,
} from '../types/worldRecipe';
import type { OrbitMembershipResponse, OrbitReassignReceipt, OrbitReassignRequest } from '../types/cosmicOrbits';
import { API_CONFIG, API_ENDPOINTS } from '../config/api.config';
import { readLogPage } from './logProtocol';
import { dashboardWidgetSelection, readDashboardWidgets } from './dashboardContracts';
import type { RuntimeDashboardWidget } from './dashboardContracts';
import { readRankingCategories, readRankings, requireRankingCategory, requireRankingLimit } from './rankingContracts';
import { readAccount, readSanctionHistory, readDeletionState, readAuditPage, requireAccountId } from './investigationContracts';
import { isTrustedApiRequest } from '../utils/trustedApiOrigin';
import { serverHeaders } from '../config/serverConnection';
import { ORBIT_REASSIGN_CONFLICT_MESSAGE } from '../utils/cosmicOrbitMembership';
import { readWebAdminRateLimit, saveWebAdminRateLimit, webAdminRetryDeadline } from '../utils/webAdminRateLimit';
import { webAdminSessionScope } from '../utils/webAdminSessionScope';
import type { SupportCrmSnapshot, SupportCrmAction, SupportAiDraft } from '../types/supportCrm';

function requireConditionalItemEditor(templateType: string): void {
  if (templateType === 'item') throw new Error('Les objets item utilisent l’Atelier de données et ses préconditions de révision.');
}
const pendingItemRegistryImports = new Map<string, { operation_id: string; draft_id: string; expected_live: { kind: 'absent' } }>();

class ApiService {
  private api: AxiosInstance;
  private sessionRenewal: { token: string | null; scope: string | null; response: Promise<LoginResponse> } | null = null;
  private refreshRateLimitListeners = new Set<(until: number) => void>();

  private async readSystemResource<K extends SystemResource>(resource: K): Promise<SystemSnapshot<SystemData[K]>> {
    const response = await this.api.get<unknown>(`/system/${resource}`);
    return readSystemSnapshot(resource, response.data);
  }

  getSystemChampions() { return this.readSystemResource('champions'); }
  getSystemParagons() { return this.readSystemResource('paragons'); }
  getSystemFactions() { return this.readSystemResource('factions'); }
  getSystemBods() { return this.readSystemResource('bods'); }
  getSystemPeerless() { return this.readSystemResource('peerless'); }
  getSystemVirtues() { return this.readSystemResource('virtues'); }
  getSystemHardware() { return this.readSystemResource('hardware'); }
  getSystemClusterHardware() { return this.readSystemResource('cluster-hardware'); }

  public async get<T = any>(url: string, config?: any): Promise<{ data: T }> {
    return this.api.get<T>(url, config);
  }

  public async post<T = any>(url: string, data?: any, config?: any): Promise<{ data: T }> {
    return this.api.post<T>(url, data, config);
  }

  public async removeAddonManifest(id: string) {
    const response = await this.api.delete<{ success: boolean; id: string; status: string }>(
      `/admin/addons/uninstall/${encodeURIComponent(id)}`,
    );
    return response.data;
  }

  constructor() {
    this.api = axios.create({
      baseURL: API_CONFIG.BASE_URL,
      timeout: API_CONFIG.TIMEOUT,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this.api.interceptors.request.use((config) => {
      for (const [name, value] of Object.entries(serverHeaders())) config.headers.set(name, value);
      const pageOrigin = typeof window === 'undefined' ? 'http://localhost' : window.location.origin;
      if (!isTrustedApiRequest(config.url, config.baseURL, API_CONFIG.BASE_URL, pageOrigin)) {
        return Promise.reject(new Error('Blocked request to an untrusted API origin'));
      }

      const token = sessionStorage.getItem('auth_token');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      return config;
    });

    this.api.interceptors.response.use(
      (response) => response,
      async (error: AxiosError) => {
        const originalRequest = error.config as (typeof error.config & { _retry?: boolean });
        const requestUrl = originalRequest?.url || '';
        const isAuthRequest = requestUrl.includes(API_ENDPOINTS.AUTH.REFRESH) || requestUrl.includes(API_ENDPOINTS.AUTH.LOGIN);

        if ((error.response?.status === 401 || error.response?.status === 403) && originalRequest && !originalRequest._retry && !isAuthRequest) {
          const token = this.getAuthToken();
          const scope = webAdminSessionScope();
          const sentAuthorization = originalRequest.headers?.get('Authorization');
          if (sentAuthorization && sentAuthorization !== `Bearer ${token}`) return Promise.reject(error);

          if (error.response?.status === 403) {
            this.clearAuthToken();
            window.location.href = '/login';
            return Promise.reject(error);
          }

          const retryDeadline = readWebAdminRateLimit(scope);
          if (token && retryDeadline !== null && retryDeadline > Date.now()) {
            this.notifyRefreshRateLimit(retryDeadline);
            return Promise.reject(error);
          }

          originalRequest._retry = true;

          try {
            const response = await this.refreshToken();
            const currentToken = this.getAuthToken();
            if (webAdminSessionScope() !== scope || (currentToken !== token && currentToken !== response.token)) {
              return Promise.reject(error);
            }
            this.setAuthToken(response.token, response.refresh_token);

            if (originalRequest.headers) {
              originalRequest.headers.Authorization = `Bearer ${response.token}`;
            }

            return this.api(originalRequest);
          } catch (refreshError) {
            if (this.getAuthToken() === token && webAdminSessionScope() === scope &&
              (!token || webAdminRetryDeadline(refreshError) === undefined)) {
              this.clearAuthToken();
              window.location.href = '/login';
            }
            return Promise.reject(refreshError);
          }
        }

        return Promise.reject(error);
      }
    );
  }

  async login(credentials: LoginRequest): Promise<LoginResponse> {
    const response = await this.api.post<LoginResponse>(API_ENDPOINTS.AUTH.LOGIN, credentials);
    return response.data;
  }

  async requestPasswordReset(email: string): Promise<PasswordResetResponse> {
    const response = await this.api.post<PasswordResetResponse>(API_ENDPOINTS.AUTH.REQUEST_PASSWORD_RESET, { email });
    return response.data;
  }

  async resetPassword(token: string, newPassword: string): Promise<PasswordResetResponse> {
    const response = await this.api.post<PasswordResetResponse>(API_ENDPOINTS.AUTH.RESET_PASSWORD, {
      token,
      new_password: newPassword,
    });
    return response.data;
  }

  async getGemRefunds(): Promise<GemRefund[]> {
    const response = await this.api.get<GemRefund[] | { refunds: GemRefund[] }>(API_ENDPOINTS.GEMS.REFUNDS);
    const data = response.data;
    return Array.isArray(data) ? data : (data.refunds ?? []);
  }

  async processGemRefund(transactionId: string): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(
      `${API_ENDPOINTS.GEMS.PROCESS_REFUND}/${encodeURIComponent(transactionId)}`
    );
    return response.data;
  }

  async getAdvancedTelemetrySection(section: 'performance' | 'resources' | 'database' | 'realtime'): Promise<unknown> {
    const response = await this.api.get<unknown>(`/monitoring/${section}`);
    return response.data;
  }

  async logout(): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(API_ENDPOINTS.AUTH.LOGOUT);
    return response.data;
  }

  async getAuditLogs(params: { userId?: string; event_type?: string; limit?: number; offset?: number; startDate?: string; endDate?: string }): Promise<{ logs: AuditLogEntry[]; total: number }> {
    const { userId, startDate, endDate, ...rest } = params;
    const response = await this.api.post<unknown>(API_ENDPOINTS.AUDIT.SEARCH, {
      ...rest,
      ...(userId ? { user_id: userId } : {}),
      ...(startDate ? { start_date: startDate } : {}),
      ...(endDate ? { end_date: endDate } : {}),
    });
    return readAuditPage(response.data, userId, startDate, endDate);
  }

  async getClusterStatus(): Promise<ClusterInfo | null> {
    const response = await this.api.get<ServerStatus>(API_ENDPOINTS.SERVER.STATUS);
    return response.data.cluster_info ?? null;
  }

  async getGameRules(): Promise<GameRules> {
    const response = await this.api.get<unknown>('/economy/config');
    const data = response.data;
    const object = (value: unknown): value is Record<string, unknown> =>
      typeof value === 'object' && value !== null && !Array.isArray(value);
    const numericFields = (value: unknown, fields: string[]): boolean =>
      object(value) && fields.every((field) => typeof value[field] === 'number' && Number.isFinite(value[field]));

    if (!object(data) ||
      !numericFields(data.combat, ['base_damage_multiplier', 'critical_hit_chance', 'dodge_chance']) ||
      !numericFields(data.economy, ['starting_gold', 'tax_rate', 'shop_markup']) ||
      !numericFields(data.progression, ['xp_multiplier', 'level_cap', 'skill_points_per_level'])) {
      throw new Error('Le contrat des règles du jeu ne correspond pas à la réponse du serveur');
    }

    return data as unknown as GameRules;
  }

  async updateGameRules(rules: GameRules): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>('/economy/config/update', rules);
    return response.data;
  }

  onRefreshRateLimit(listener: (until: number) => void): () => void {
    this.refreshRateLimitListeners.add(listener);
    return () => { this.refreshRateLimitListeners.delete(listener); };
  }

  private notifyRefreshRateLimit(until: number): void {
    for (const listener of this.refreshRateLimitListeners) listener(until);
  }

  async refreshToken(): Promise<LoginResponse> {
    const token = this.getAuthToken();
    const scope = webAdminSessionScope();
    const pending = this.sessionRenewal;
    if (pending && pending.token === token && pending.scope === scope) return pending.response;

    // The Zig endpoint verifies the current bearer token.
    const response = this.api.post<LoginResponse>(API_ENDPOINTS.AUTH.REFRESH)
      .then(({ data }) => data)
      .catch((error: unknown) => {
        if (token && this.getAuthToken() === token && webAdminSessionScope() === scope) {
          const until = webAdminRetryDeadline(error);
          if (until !== undefined) {
            saveWebAdminRateLimit(scope, until);
            this.notifyRefreshRateLimit(until);
          }
        }
        throw error;
      });
    this.sessionRenewal = { token, scope, response };
    try {
      return await response;
    } finally {
      if (this.sessionRenewal?.response === response) this.sessionRenewal = null;
    }
  }

  async getSessions(): Promise<{ sessions: AuthSession[] }> {
    const response = await this.api.get<{ sessions: AuthSession[] }>('/auth/sessions');
    return response.data;
  }

  async revokeSession(sessionId: string): Promise<void> {
    await this.api.post('/auth/revoke_session', { session_id: sessionId });
  }

  async changePassword(current: string, newPass: string): Promise<void> {
    await this.api.post('/auth/change_password', { current_password: current, new_password: newPass });
  }

  async syncSettings(data: { username: string; email: string }): Promise<unknown> {
    const response = await this.api.post<unknown>('/api/settings/sync', data);
    return response.data;
  }

  async getAdminUsers(): Promise<User[]> {
    const response = await this.api.get<User[]>('/auth/list_users');
    return response.data;
  }

  async createAdminUser(payload: { username: string; password?: string; email?: string; role: string }): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>('/auth/create_user', payload);
    return response.data;
  }

  async deleteAdminUser(id: number): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>('/auth/delete_user', { id });
    return response.data;
  }

  async getServerStatus(): Promise<ServerStatus> {
    const response = await this.api.get<ServerStatus>(API_ENDPOINTS.SERVER.STATUS);
    return response.data;
  }

  async getCosmicOrbitMemberships(): Promise<OrbitMembershipResponse> {
    const response = await this.api.get<OrbitMembershipResponse>(API_ENDPOINTS.COSMIC.ORBIT_MEMBERSHIPS);
    return response.data;
  }

  async reassignCosmicOrbit(request: OrbitReassignRequest): Promise<OrbitReassignReceipt> {
    try {
      const response = await this.api.post<OrbitReassignReceipt>(API_ENDPOINTS.COSMIC.ORBIT_MEMBERSHIPS_REASSIGN, request);
      return response.data;
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 409) {
        throw new Error(ORBIT_REASSIGN_CONFLICT_MESSAGE, { cause: error });
      }
      throw error;
    }
  }

  async restartServer(): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(API_ENDPOINTS.SERVER.RESTART);
    return response.data;
  }

  async reloadConfig(): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(API_ENDPOINTS.SERVER.RELOAD_CONFIG);
    return response.data;
  }

  async shutdownServer(): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(API_ENDPOINTS.SERVER.SHUTDOWN);
    return response.data;
  }

  async setServerMaintenanceMode(enabled: boolean): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(API_ENDPOINTS.SERVER.MAINTENANCE, { enabled });
    return response.data;
  }

  async gracefulRestart(delay: number, message: string, drain: boolean): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>('/server/graceful-restart', { delay, message, drain });
    return response.data;
  }

  async triggerManualSave(): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>('/server/save-state');
    return response.data;
  }

  async getPlayers(params?: { 
    limit?: number; 
    offset?: number; 
    page?: number;
    status?: string; 
    search?: string;
    minLevel?: number;
    maxLevel?: number;
  }): Promise<{ players: Player[]; total: number }> {
    const queryParams = new URLSearchParams();
    if (params?.search) queryParams.append('search', params.search);
    if (params?.status) queryParams.append('status', params.status);
    if (params?.minLevel) queryParams.append('minLevel', params.minLevel.toString());
    if (params?.maxLevel) queryParams.append('maxLevel', params.maxLevel.toString());
    if (params?.page) queryParams.append('page', params.page.toString());
    if (params?.limit) queryParams.append('limit', params.limit.toString());
    if (params?.offset) queryParams.append('offset', params.offset.toString());

    const response = await this.api.get<{ players: Player[]; total: number }>(
      `${API_ENDPOINTS.PLAYERS.LIST}?${queryParams}`
    );
    return readPlayers(response.data);
  }

  async getAdminStats(): Promise<AdminStats> {
    const response = await this.api.get<AdminStats>(API_ENDPOINTS.ADMIN.INSTANCE_STATS);
    return response.data;
  }

  async getPlayer(id: number): Promise<Player> {
    requireAccountId(id);
    const response = await this.api.get<Player>(`${API_ENDPOINTS.PLAYERS.GET}?id=${id}`);
    return readAccount(response.data, id);
  }

  async banPlayer(playerId: number, reason: string, duration?: number, isGlobal?: boolean): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(API_ENDPOINTS.PLAYERS.BAN, {
      player_id: playerId,
      reason,
      duration_minutes: duration,
      is_global: isGlobal
    });
    return response.data;
  }

  async unbanPlayer(playerId: number): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(API_ENDPOINTS.PLAYERS.UNBAN, {
      player_id: playerId
    });
    return response.data;
  }

  async mutePlayer(playerId: number, reason: string, duration?: number): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(API_ENDPOINTS.PLAYERS.MUTE, {
      player_id: playerId,
      reason,
      duration_minutes: duration
    });
    return response.data;
  }

  async unmutePlayer(playerId: number): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(API_ENDPOINTS.PLAYERS.UNMUTE, {
      player_id: playerId
    });
    return response.data;
  }

  async kickPlayer(playerId: number, reason: string): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(API_ENDPOINTS.PLAYERS.KICK, {
      player_id: playerId,
      reason
    });
    return response.data;
  }

  async getPlayerAppearance(playerId: number): Promise<PlayerAppearance> {
    const response = await this.api.get<PlayerAppearance>(`${API_ENDPOINTS.PLAYERS.APPEARANCE}?id=${playerId}`);
    return response.data;
  }

  async resetPlayerAppearance(playerId: number): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(`${API_ENDPOINTS.PLAYERS.APPEARANCE_RESET}/${playerId}`, {});
    return response.data;
  }

  async getPlayerStats(playerId: number): Promise<PlayerStats> {
    const response = await this.api.get<PlayerStats>(`${API_ENDPOINTS.PLAYERS.STATS}?player_id=${playerId}`);
    return response.data;
  }

  async getPlayerSanctions(playerId: number): Promise<{ sanctions: Array<{ id: number; timestamp: string; action: string; details: string }> }> {
    requireAccountId(playerId);
    const response = await this.api.get<{ sanctions: Array<{ id: number; timestamp: string; action: string; details: string }> }>(
      `/players/sanctions/${playerId}`
    );
    return readSanctionHistory(response.data);
  }

  async teleportPlayer(playerId: number, x: number, y: number, z: number): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(
      `/players/teleport/${playerId}`,
      { x, y, z }
    );
    return response.data;
  }

  async freezePlayerInventory(playerId: number): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(
      `/players/freeze/${playerId}`
    );
    return response.data;
  }

  async getGdprStatus(playerId: number): Promise<{ deletion_status: string; request_id?: string; grace_period_ends?: number; user_id: number }> {
    requireAccountId(playerId);
    const response = await this.api.get<{ deletion_status: string; request_id?: string; grace_period_ends?: number; user_id: number }>(
      `/gdpr/status?user_id=${playerId}`
    );
    return readDeletionState(response.data, playerId);
  }

  async getMetrics(): Promise<string> {
    const response = await this.api.get<string>(API_ENDPOINTS.MONITORING.METRICS);
    return response.data;
  }

  async reportClientPerformance(event: ClientPerformanceEvent): Promise<void> {
    await this.api.post(API_ENDPOINTS.MONITORING.CLIENT_PERFORMANCE, event);
  }

  async getHealth(): Promise<HealthCheck> {
    const response = await this.api.get<HealthCheck>(API_ENDPOINTS.MONITORING.HEALTH);
    return response.data;
  }

  async getDatabaseMonitoring(): Promise<DatabaseMonitoring> {
    const response = await this.api.get<DatabaseMonitoring>(API_ENDPOINTS.MONITORING.DATABASE);
    return response.data;
  }

  async getLogs(params?: {
    limit?: number;
    offset?: number;
    level?: string;
    source?: string;
    startDate?: string;
    endDate?: string;
    search?: string;
  }): Promise<{ logs: LogEntry[], total: number }> {
    const response = await this.api.get<unknown>('/server/logs');
    return readLogPage(response.data, params);
  }




  async exportLogs(params?: {
    format?: 'csv' | 'json';
    level?: string;
    source?: string;
    startDate?: string;
    endDate?: string;
    search?: string;
  }): Promise<Blob> {
    const queryParams = new URLSearchParams();
    if (params?.format) queryParams.append('format', params.format);
    if (params?.level) queryParams.append('level', params.level);
    if (params?.source) queryParams.append('source', params.source);
    if (params?.startDate) queryParams.append('start_date', params.startDate);
    if (params?.endDate) queryParams.append('end_date', params.endDate);
    if (params?.search) queryParams.append('search', params.search);

    const response = await this.api.get(`${API_ENDPOINTS.MONITORING.LOGS}/export?${queryParams}`, {
      responseType: 'blob',
    });
    return response.data;
  }

  async getSystemConfig(): Promise<SystemConfig> {
    const response = await this.api.get<SystemConfig>(API_ENDPOINTS.SYSTEM.CONFIG);
    return response.data;
  }

  // Le backend (webadmin/templates.zig) stocke le corps de la requÃªte TEL QUEL
  // dans templates/<type>/<id>.json : il faut donc envoyer le JSON du template
  // lui-mÃªme (avec un champ racine `id` pour create), jamais un emballage {id, data}.
  async getTemplates(templateType: string): Promise<{ templates: string[], total: number }> {
    const response = await this.api.get<{ templates: string[], total: number }>(
      API_ENDPOINTS.TEMPLATES.LIST.replace(':type', templateType)
    );
    return response.data;
  }

  async getTemplateTypes(): Promise<{ types: string[], total: number }> {
    const response = await this.api.get<{ types: string[], total: number }>(
      API_ENDPOINTS.TEMPLATES.TYPES
    );
    return response.data;
  }

  async getTemplate(templateType: string, id: string): Promise<{ template: unknown, id: string, version: number, last_modified: number }> {
    const response = await this.api.get<{ template: unknown, id: string, version: number, last_modified: number }>(
      API_ENDPOINTS.TEMPLATES.GET.replace(':type', templateType).replace(':id', id)
    );
    return response.data;
  }

  async createTemplate(templateType: string, id: string, data: string): Promise<unknown> {
    requireConditionalItemEditor(templateType);
    const template = JSON.parse(data) as Record<string, unknown>;
    const qualified = templateType === 'spells' && id.includes('/');
    const route = API_ENDPOINTS.TEMPLATES.CREATE.replace(':type', templateType);
    const response = await this.api.post<unknown>(
      qualified ? route + '/' + id : route,
      qualified ? { ...template, id: template.id ?? id.split('/').pop() } : { ...template, id }
    );
    return response.data;
  }

  async updateTemplate(templateType: string, id: string, data: string): Promise<unknown> {
    requireConditionalItemEditor(templateType);
    const template = JSON.parse(data) as Record<string, unknown>;
    const response = await this.api.put<unknown>(
      API_ENDPOINTS.TEMPLATES.UPDATE.replace(':type', templateType).replace(':id', id),
      id.includes('/') ? template : { ...template, id }
    );
    return response.data;
  }

  async deleteTemplate(templateType: string, id: string): Promise<unknown> {
    requireConditionalItemEditor(templateType);
    const response = await this.api.delete<unknown>(
      API_ENDPOINTS.TEMPLATES.DELETE.replace(':type', templateType).replace(':id', id)
    );
    return response.data;
  }

  async validateTemplate(templateType: string, data: string): Promise<{ valid: boolean, errors?: string[] }> {
    if (templateType === 'item') {
      return (await this.api.post<{ valid: boolean, errors?: string[] }>(API_ENDPOINTS.TEMPLATES.VALIDATE.replace(':type', templateType), data,
        { transformRequest: [(raw: unknown) => raw] })).data;
    }
    const response = await this.api.post<{ valid: boolean, errors?: string[] }>(
      API_ENDPOINTS.TEMPLATES.VALIDATE.replace(':type', templateType),
      JSON.parse(data)
    );
    return response.data;
  }

  // Galerie Â« beauty album Â» : flag curated (stockÃ© dans le JSON du template
  // lui-mÃªme, cf. webadmin/templates.zig) + listing des presets curatÃ©s.
  async curateTemplate(templateType: string, id: string, curated: boolean): Promise<{ status: string, id: string, curated: boolean }> {
    requireConditionalItemEditor(templateType);
    const response = await this.api.post<{ status: string, id: string, curated: boolean }>(
      API_ENDPOINTS.TEMPLATES.CURATE.replace(':type', templateType).replace(':id', id),
      { curated }
    );
    return response.data;
  }

  async getTemplateGallery(templateType: string): Promise<{ entries: GalleryEntry[], total: number }> {
    const response = await this.api.get<{ entries: GalleryEntry[], total: number }>(
      API_ENDPOINTS.TEMPLATES.GALLERY.replace(':type', templateType)
    );
    return response.data;
  }

  async searchTemplates(templateType: string, query: string): Promise<{ results: string[], total: number, query: string }> {
    const response = await this.api.post<{ results: string[], total: number, query: string }>(
      API_ENDPOINTS.TEMPLATES.SEARCH.replace(':type', templateType),
      { query }
    );
    return response.data;
  }

  // Historique : chaque create/update/delete archive la version prÃ©cÃ©dente
  // (templates/_versions/, 20 max). restore rÃ©-archive la courante d'abord.
  async getTemplateVersions(templateType: string, id: string): Promise<{ versions: { timestamp_ms: number, size: number }[], total: number }> {
    const response = await this.api.get<{ versions: { timestamp_ms: number, size: number }[], total: number }>(
      API_ENDPOINTS.TEMPLATES.VERSIONS.replace(':type', templateType).replace(':id', id)
    );
    return response.data;
  }

  async getTemplateVersion(templateType: string, id: string, timestampMs: number): Promise<unknown> {
    const response = await this.api.get<unknown>(
      API_ENDPOINTS.TEMPLATES.VERSIONS.replace(':type', templateType).replace(':id', id) + `?at=${timestampMs}`
    );
    return response.data;
  }

  async restoreTemplateVersion(templateType: string, id: string, timestampMs: number): Promise<{ status: string }> {
    requireConditionalItemEditor(templateType);
    const response = await this.api.post<{ status: string }>(
      API_ENDPOINTS.TEMPLATES.VERSIONS.replace(':type', templateType).replace(':id', id),
      { restore: timestampMs }
    );
    return response.data;
  }

  // Staging : un brouillon (templates/_drafts/) n'est PAS validÃ© par le
  // validateur mÃ©tier du type ni lu par les loaders de jeu â€” seul `publish`
  // applique le validateur et Ã©crit la version live (avec archivage auto de
  // l'ancienne, cf. getTemplateVersions).
  async getDraft(templateType: string, id: string): Promise<unknown> {
    const response = await this.api.get<unknown>(
      API_ENDPOINTS.TEMPLATES.DRAFT.replace(':type', templateType).replace(':id', id)
    );
    return response.data;
  }

  async saveDraft(templateType: string, id: string, data: string): Promise<{ status: string }> {
    requireConditionalItemEditor(templateType);
    const response = await this.api.post<{ status: string }>(
      API_ENDPOINTS.TEMPLATES.DRAFT.replace(':type', templateType).replace(':id', id),
      JSON.parse(data)
    );
    return response.data;
  }

  async discardDraft(templateType: string, id: string): Promise<{ status: string }> {
    const response = await this.api.delete<{ status: string }>(
      API_ENDPOINTS.TEMPLATES.DRAFT.replace(':type', templateType).replace(':id', id)
    );
    return response.data;
  }

  // 400 si le validateur mÃ©tier refuse le brouillon (brouillon conservÃ©).
  async publishDraft(templateType: string, id: string): Promise<{ status: string, id: string, path: string }> {
    requireConditionalItemEditor(templateType);
    const response = await this.api.post<{ status: string, id: string, path: string }>(
      API_ENDPOINTS.TEMPLATES.PUBLISH.replace(':type', templateType).replace(':id', id),
      {}
    );
    return response.data;
  }

  // 202 = reload planifié (drainé par la boucle de jeu au prochain tick).
  // 503 = webadmin standalone sans boucle de jeu ; 501 = type non supporté.
  async searchRegistryTemplates(params: { q?: string; family?: string; style?: string; theme?: string }): Promise<{ results: Array<{ name: string; kind: string; version: string; status: string; file: string; sha256: string; family: string; style: string; theme: string; ref: string; tags: string[]; experimental: boolean }>; total: number; compatibility_claimed: boolean; source: string; ref: string }> {
    const query = new URLSearchParams()
    if (params.q) query.set('q', params.q)
    if (params.family) query.set('family', params.family)
    if (params.style) query.set('style', params.style)
    if (params.theme) query.set('theme', params.theme)
    const suffix = query.toString() ? '?' + query.toString() : ''
    const response = await this.api.get(API_ENDPOINTS.TEMPLATES.REGISTRY_SEARCH + suffix)
    return response.data
  }

  async previewRegistryTemplate(file: string, sha256: string, ref: string): Promise<{ file: string; sha256: string; json: string; compatibility_claimed: boolean }> {
    const response = await this.api.post(API_ENDPOINTS.TEMPLATES.REGISTRY_PREVIEW, { file, sha256, ref })
    return response.data
  }

  async importRegistryTemplateDraft(entry: { file: string; sha256: string; name: string; version: string; family?: string; status?: string; kind?: string; ref: string }): Promise<{ status: string; template_type: string; id: string; published: boolean; compatibility_claimed: boolean; draft_id?: string; draft_revision?: string }> {
    const item = entry.family === 'item' || entry.kind === 'item';
    const key = JSON.stringify([entry.ref, entry.file, entry.sha256]);
    let conditional = item ? pendingItemRegistryImports.get(key) : undefined;
    if (item && !conditional) {
      if (pendingItemRegistryImports.size >= 32) throw new Error('Résolvez les importations en attente avant d’en créer une autre.');
      conditional = { operation_id: crypto.randomUUID().replaceAll('-', ''), draft_id: crypto.randomUUID().replaceAll('-', ''), expected_live: { kind: 'absent' } };
      pendingItemRegistryImports.set(key, conditional);
    }
    try {
      const response = await this.api.post(API_ENDPOINTS.TEMPLATES.REGISTRY_IMPORT_DRAFT, {
      file: entry.file,
      sha256: entry.sha256,
      ref: entry.ref,
      ...conditional,
      });
      if (item) pendingItemRegistryImports.delete(key);
      return response.data;
    } catch (error) {
      if (item && axios.isAxiosError(error) && error.response && error.response.status < 500 && error.response.status !== 408) pendingItemRegistryImports.delete(key);
      throw error;
    }
  }

  async reloadTemplates(templateType: string): Promise<{ status: string, type: string, detail?: string }> {
    const response = await this.api.post<{ status: string, type: string, detail?: string }>(
      API_ENDPOINTS.TEMPLATES.RELOAD.replace(':type', templateType),
      {}
    );
    return response.data;
  }

  // Guild Management
  async getGuilds(): Promise<Guild[]> {
    type ListedGuild = Omit<Guild, 'description'> & { description?: string };
    const { data } = await this.api.get<ListedGuild[] | { guilds: ListedGuild[] }>(
      API_ENDPOINTS.GUILDS.LIST
    );
    const guilds = Array.isArray(data) ? data : data.guilds;
    return guilds.map(guild => ({ ...guild, description: guild.description ?? '' }));
  }

  async getGuild(id: number): Promise<Guild> {
    const response = await this.api.get<Guild>(`${API_ENDPOINTS.GUILDS.GET}?id=${id}`);
    return response.data;
  }

  async createGuild(name: string, description: string, leaderId: number): Promise<Guild> {
    const response = await this.api.post<Guild>(API_ENDPOINTS.GUILDS.CREATE, {
      name,
      description,
      leader_id: leaderId
    });
    return response.data;
  }

  async updateGuild(id: number, data: Partial<Guild>): Promise<Guild> {
    const response = await this.api.put<Guild>(API_ENDPOINTS.GUILDS.UPDATE, {
      id,
      ...data
    });
    return response.data;
  }

  async deleteGuild(id: number): Promise<ActionResponse> {
    const response = await this.api.delete<ActionResponse>(`${API_ENDPOINTS.GUILDS.DELETE}?id=${id}`);
    return response.data;
  }

  async getGuildMembers(guildId: number): Promise<GuildMember[]> {
    const response = await this.api.get<GuildMember[]>(`${API_ENDPOINTS.GUILDS.MEMBERS}?guild_id=${guildId}`);
    return response.data;
  }

  async addGuildMember(guildId: number, playerId: number, rank?: GuildRank): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(API_ENDPOINTS.GUILDS.ADD_MEMBER, {
      guild_id: guildId,
      player_id: playerId,
      rank: rank || 'recruit'
    });
    return response.data;
  }

  async removeGuildMember(guildId: number, playerId: number): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(API_ENDPOINTS.GUILDS.REMOVE_MEMBER, {
      guild_id: guildId,
      player_id: playerId
    });
    return response.data;
  }

  async getGuildBank(guildId: number): Promise<GuildBank> {
    const response = await this.api.get<GuildBank>(`/guilds/bank?guild_id=${guildId}`);
    return response.data;
  }

  async updateGuildTaxConfig(guildId: number, config: Partial<GuildTaxConfig>): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>('/guilds/bank/tax-config', { guild_id: guildId, ...config });
    return response.data;
  }

  async toggleFreezeGuildVault(guildId: number, freeze: boolean): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>('/guilds/bank/freeze', { guild_id: guildId, freeze });
    return response.data;
  }

  async getGuildBankAuditLogs(guildId: number): Promise<GuildBankAuditLog[]> {
    const response = await this.api.get<GuildBankAuditLog[]>(`/guilds/bank/audit-logs?guild_id=${guildId}`);
    return response.data;
  }

  async updateGuildMemberRank(guildId: number, playerId: number, rank: GuildRank): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(API_ENDPOINTS.GUILDS.UPDATE_MEMBER_RANK, {
      guild_id: guildId,
      player_id: playerId,
      rank
    });
    return response.data;
  }

  async getGuildStats(guildId: number): Promise<GuildStats> {
    const response = await this.api.get<GuildStats>(`${API_ENDPOINTS.GUILDS.STATS}?guild_id=${guildId}`);
    return response.data;
  }

  async getGuildWars(guildId?: number): Promise<GuildWar[]> {
    const params = guildId ? `?guild_id=${guildId}` : '';
    const response = await this.api.get<GuildWar[]>(`${API_ENDPOINTS.GUILDS.WARS}${params}`);
    return response.data;
  }

  async getGuildAlliances(): Promise<GuildAlliance[]> {
    const response = await this.api.get<GuildAlliance[]>(API_ENDPOINTS.GUILDS.ALLIANCES);
    return response.data;
  }

  async createGuildAlliance(name: string, description: string, leaderGuildId: number): Promise<GuildAlliance> {
    const response = await this.api.post<GuildAlliance>(API_ENDPOINTS.GUILDS.CREATE_ALLIANCE, {
      name,
      description,
      leader_guild_id: leaderGuildId
    });
    return response.data;
  }

  async joinGuildAlliance(allianceId: number, guildId: number): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(API_ENDPOINTS.GUILDS.JOIN_ALLIANCE, {
      alliance_id: allianceId,
      guild_id: guildId
    });
    return response.data;
  }

  async leaveGuildAlliance(allianceId: number, guildId: number): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(API_ENDPOINTS.GUILDS.LEAVE_ALLIANCE, {
      alliance_id: allianceId,
      guild_id: guildId
    });
    return response.data;
  }

  // Economy Management
  async getCurrencies(): Promise<Currency[]> {
    const response = await this.api.get<Currency[]>(API_ENDPOINTS.ECONOMY.CURRENCIES.LIST);
    return readCollection<Currency>(response.data);
  }

  async getCurrency(id: string): Promise<Currency> {
    const response = await this.api.get<Currency>(`${API_ENDPOINTS.ECONOMY.CURRENCIES.GET}?id=${id}`);
    return response.data;
  }

  async createCurrency(data: Omit<Currency, 'id' | 'created_at' | 'updated_at'>): Promise<Currency> {
    const response = await this.api.post<Currency>(API_ENDPOINTS.ECONOMY.CURRENCIES.CREATE, data);
    return response.data;
  }

  async updateCurrency(id: string, data: Partial<Currency>): Promise<Currency> {
    const response = await this.api.put<Currency>(API_ENDPOINTS.ECONOMY.CURRENCIES.UPDATE, { id, ...data });
    return response.data;
  }

  async deleteCurrency(id: string): Promise<ActionResponse> {
    const response = await this.api.delete<ActionResponse>(`${API_ENDPOINTS.ECONOMY.CURRENCIES.DELETE}?id=${id}`);
    return response.data;
  }

  async mintCurrency(currencyId: string, amount: number, playerId?: number): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(API_ENDPOINTS.ECONOMY.CURRENCIES.MINT, {
      currency_id: currencyId,
      amount,
      player_id: playerId
    });
    return response.data;
  }

  async burnCurrency(currencyId: string, amount: number, playerId: number): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(API_ENDPOINTS.ECONOMY.CURRENCIES.BURN, {
      currency_id: currencyId,
      amount,
      player_id: playerId
    });
    return response.data;
  }

  async getCurrencyBalances(currencyId?: string, playerId?: number): Promise<CurrencyBalance[]> {
    const params = new URLSearchParams();
    if (currencyId) params.append('currency_id', currencyId);
    if (playerId) params.append('player_id', playerId.toString());
    const response = await this.api.get<CurrencyBalance[]>(`${API_ENDPOINTS.ECONOMY.BALANCES.LIST}?${params}`);
    return readCollection<CurrencyBalance>(response.data);
  }

  async getPlayerBalance(playerId: number, currencyId: string): Promise<CurrencyBalance> {
    const response = await this.api.get<CurrencyBalance>(
      `${API_ENDPOINTS.ECONOMY.BALANCES.GET}?player_id=${playerId}&currency_id=${currencyId}`
    );
    return response.data;
  }

  async transferCurrency(fromPlayerId: number, toPlayerId: number, currencyId: string, amount: number): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(API_ENDPOINTS.ECONOMY.BALANCES.TRANSFER, {
      from_player_id: fromPlayerId,
      to_player_id: toPlayerId,
      currency_id: currencyId,
      amount
    });
    return response.data;
  }

  async getMarketplaceTransactions(limit?: number, offset?: number): Promise<MarketplaceTransaction[]> {
    const params = new URLSearchParams();
    if (limit) params.append('limit', limit.toString());
    if (offset) params.append('offset', offset.toString());
    const response = await this.api.get<MarketplaceTransaction[]>(`${API_ENDPOINTS.ECONOMY.MARKETPLACE.TRANSACTIONS}?${params}`);
    return readMarketplaceTransactions(response.data);
  }

  // Weather Administration
  async getCurrentWeather(): Promise<WeatherInfo> {
    const response = await this.api.get<WeatherInfo>(API_ENDPOINTS.WEATHER.CURRENT);
    return response.data;
  }

  async getWeatherForecast(): Promise<WeatherForecast[]> {
    const response = await this.api.get<WeatherForecast[]>(API_ENDPOINTS.WEATHER.FORECAST);
    return response.data;
  }

  async setWeather(type: string, intensity: number): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(API_ENDPOINTS.WEATHER.SET, { type, intensity });
    return response.data;
  }

  // Event Management
  async getActiveEvents(): Promise<WorldEvent[]> {
    const response = await this.api.get<WorldEvent[]>(API_ENDPOINTS.EVENTS.ACTIVE);
    return response.data;
  }

  async getEventTemplates(): Promise<EventTemplate[]> {
    const response = await this.api.get<EventTemplate[]>(API_ENDPOINTS.EVENTS.TEMPLATES);
    return response.data;
  }

  async triggerEvent(templateId: string): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(API_ENDPOINTS.EVENTS.TRIGGER, { template_id: templateId });
    return response.data;
  }

  async cancelEvent(eventId: string): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(API_ENDPOINTS.EVENTS.CANCEL, { event_id: eventId });
    return response.data;
  }

  // Rankings
  async getRankingCategories(): Promise<RankingCategory[]> {
    const response = await this.api.get<unknown>(API_ENDPOINTS.RANKINGS.CATEGORIES);
    return readRankingCategories(response.data);
  }

  async getRankingList(categoryId: string, limit: number = 50): Promise<RankingEntry[]> {
    const category = requireRankingCategory(categoryId);
    const pageSize = requireRankingLimit(limit);
    const queryParams = new URLSearchParams({ limit: pageSize.toString() });
    const response = await this.api.get<unknown>(
      `${API_ENDPOINTS.RANKINGS.LIST.replace(':category', encodeURIComponent(category))}?${queryParams}`
    );
    return readRankings(response.data, pageSize);
  }

  async getCharacterRanking(category: string, characterId: number): Promise<unknown> {
    const response = await this.api.get<unknown>(
      API_ENDPOINTS.RANKINGS.CHARACTER.replace(':category', category).replace(':id', characterId.toString())
    );
    return response.data;
  }

  async cancelMarketplaceListing(listingId: string): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(API_ENDPOINTS.ECONOMY.MARKETPLACE.CANCEL_LISTING, {
      listing_id: listingId
    });
    return response.data;
  }

  async getAuctions(status?: 'active' | 'ended' | 'cancelled'): Promise<AuctionItem[]> {
    const params = status ? `?status=${status}` : '';
    const response = await this.api.get<AuctionItem[]>(`${API_ENDPOINTS.ECONOMY.AUCTIONS.LIST}${params}`);
    return readAuctions(response.data);
  }

  async getAuction(id: string): Promise<AuctionItem> {
    const response = await this.api.get<AuctionItem>(`${API_ENDPOINTS.ECONOMY.AUCTIONS.GET}?id=${id}`);
    return response.data;
  }

  async cancelAuction(auctionId: string): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(API_ENDPOINTS.ECONOMY.AUCTIONS.CANCEL, {
      auction_id: auctionId
    });
    return response.data;
  }

  async placeAuctionBid(auctionId: string, bidderId: number, amount: number): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(API_ENDPOINTS.ECONOMY.AUCTIONS.BID, {
      auction_id: auctionId,
      bidder_id: bidderId,
      amount
    });
    return response.data;
  }

  async getEconomicReport(): Promise<EconomicReport> {
    const response = await this.api.get<EconomicReport>(API_ENDPOINTS.ECONOMY.REPORTS);
    return response.data;
  }

  async getEconomicConfig(): Promise<EconomicConfig> {
    const response = await this.api.get<EconomicConfig>(API_ENDPOINTS.ECONOMY.CONFIG.GET);
    return response.data;
  }

  async updateEconomicConfig(config: Partial<EconomicConfig>): Promise<EconomicConfig> {
    // Backend route is POST /economy/config/update (not PUT).
    const {
      tax_rate,
      inflation_rate,
      welcome_gems,
      starter_pack_enabled,
      first_purchase_bonus_pct,
      stripe_paid_gem_invoices,
      stripe_gem_tax_inclusive,
    } = config;
    const response = await this.api.post<EconomicConfig>(API_ENDPOINTS.ECONOMY.CONFIG.UPDATE, {
      tax_rate,
      inflation_rate,
      welcome_gems,
      starter_pack_enabled,
      first_purchase_bonus_pct,
      stripe_paid_gem_invoices,
      stripe_gem_tax_inclusive,
    });
    return response.data;
  }

  async getSubscriptionBilling(): Promise<import('../components/economy/SubscriptionBillingPanel').BillingData> {
    const response = await this.api.get<import('../components/economy/SubscriptionBillingPanel').BillingData>('/payments/subscriptions/admin');
    return response.data;
  }

  async saveSubscriptionOffer(offer: import('../components/economy/SubscriptionBillingPanel').Offer): Promise<void> {
    await this.api.post('/payments/subscriptions/admin', offer);
  }

  async createGemPackage(offer: { id: string; name: string; gems: number; price_usd: number; currency: string; bonus_gems: number; first_purchase_bonus_pct: number }): Promise<void> {
    await this.api.post('/gems/create_package', offer);
  }

  async getGemPackages(): Promise<Array<{ id: string; name: string; gems: number; price_usd: number; currency?: string; bonus_gems: number; first_purchase_bonus_pct?: number }>> {
    const response = await this.api.get<{ packages: Array<{ id: string; name: string; gems: number; price_usd: number; currency?: string; bonus_gems: number; first_purchase_bonus_pct?: number }> }>('/gems/packages');
    return response.data.packages ?? [];
  }

  async getGemConversionDashboard(): Promise<{
    success: boolean;
    welcome_gems: number;
    first_purchase_bonus_pct: number;
    accounts_tracked: number;
    first_buyers: number;
    starter_claims: number;
    total_gems_bought: number;
    total_bonus_gems: number;
    conversion_rate_pct: number;
  }> {
    const response = await this.api.get('/gems/conversion');
    return response.data;
  }

  // Analytics Methods
  async getRevenueAnalytics(params: {
    startTimestamp: number;
    endTimestamp: number;
  }): Promise<RevenueAnalytics> {
    const queryParams = new URLSearchParams();
    queryParams.set('start_date', params.startTimestamp.toString());
    queryParams.set('end_date', params.endTimestamp.toString());

    const response = await this.api.get<RevenueAnalytics>(
      `${API_ENDPOINTS.ANALYTICS.REVENUE}?${queryParams}`
    );
    return response.data;
  }

  async getPlayerBehaviorAnalytics(params: {
    startTimestamp: number;
    endTimestamp: number;
  }): Promise<PlayerBehaviorAnalytics> {
    const queryParams = new URLSearchParams();
    queryParams.set('start_date', params.startTimestamp.toString());
    queryParams.set('end_date', params.endTimestamp.toString());

    const response = await this.api.get<PlayerBehaviorAnalytics>(
      `${API_ENDPOINTS.ANALYTICS.PLAYER_BEHAVIOR}?${queryParams}`
    );
    return response.data;
  }

  async getDashboardAnalytics(widgetIds?: string[]): Promise<RuntimeDashboardWidget[]> {
    const selected = dashboardWidgetSelection(widgetIds);
    const response = await this.api.get<unknown>(API_ENDPOINTS.ANALYTICS.DASHBOARD);
    const widgets = readDashboardWidgets(response.data);
    return selected ? widgets.filter(widget => selected.has(widget.id)) : widgets;
  }

  async getRealTimeMetrics(): Promise<RealTimeMetric[]> {
    const response = await this.api.get<RealTimeMetric[]>(API_ENDPOINTS.ANALYTICS.REAL_TIME);
    return response.data;
  }

  // Dynamic Worlds Management
  async getDynamicWorldStatus(): Promise<unknown> {
    const response = await this.api.get<unknown>(API_ENDPOINTS.DYNAMIC_WORLDS.STATUS);
    return readWorldStatus(response.data);
  }

  async getDynamicWorldConfig(): Promise<unknown> {
    const response = await this.api.get<unknown>(API_ENDPOINTS.DYNAMIC_WORLDS.CONFIG);
    return response.data;
  }

  async getGdprCompliance(): Promise<unknown> {
    const response = await this.api.get<unknown>(API_ENDPOINTS.SYSTEM.GDPR_STATUS);
    return response.data;
  }

  async updateDynamicWorldConfig(config: unknown): Promise<unknown> {
    const response = await this.api.post<unknown>(API_ENDPOINTS.DYNAMIC_WORLDS.CONFIG, config);
    return response.data;
  }

  async getDynamicWorldMetrics(): Promise<unknown> {
    const response = await this.api.get<unknown>(API_ENDPOINTS.DYNAMIC_WORLDS.METRICS);
    return readWorldMetrics(response.data);
  }

  async applyDynamicWorldOverride(override: unknown): Promise<unknown> {
    const response = await this.api.post<unknown>(API_ENDPOINTS.DYNAMIC_WORLDS.OVERRIDE, override);
    return response.data;
  }

  async resetDynamicWorlds(): Promise<unknown> {
    const response = await this.api.post<unknown>(API_ENDPOINTS.DYNAMIC_WORLDS.RESET);
    return response.data;
  }

  // Phasing Management
  async getPhases(): Promise<unknown> {
    const response = await this.api.get<unknown>(API_ENDPOINTS.PHASING.PHASES);
    return response.data;
  }

  async getPhase(id: string): Promise<unknown> {
    const response = await this.api.get<unknown>(API_ENDPOINTS.PHASING.GET_PHASE.replace(':id', id));
    return response.data;
  }

  async createPhase(phase: unknown): Promise<unknown> {
    const response = await this.api.post<unknown>(API_ENDPOINTS.PHASING.CREATE_PHASE, phase);
    return response.data;
  }

  async updatePhase(id: string, phase: unknown): Promise<unknown> {
    const response = await this.api.put<unknown>(API_ENDPOINTS.PHASING.UPDATE_PHASE.replace(':id', id), phase);
    return response.data;
  }

  async deletePhase(id: string): Promise<unknown> {
    const response = await this.api.delete<unknown>(API_ENDPOINTS.PHASING.DELETE_PHASE.replace(':id', id));
    return response.data;
  }

  async getPhasedPlayers(): Promise<unknown> {
    const response = await this.api.get<unknown>(API_ENDPOINTS.PHASING.PLAYERS);
    return response.data;
  }

  async getPlayerPhase(id: string): Promise<unknown> {
    const response = await this.api.get<unknown>(API_ENDPOINTS.PHASING.GET_PLAYER_PHASE.replace(':id', id));
    return response.data;
  }

  async forcePlayerPhase(playerId: number, phaseId: string): Promise<unknown> {
    const response = await this.api.post<unknown>(API_ENDPOINTS.PHASING.FORCE_PHASE, {
      player_id: playerId,
      phase_id: phaseId
    });
    return response.data;
  }

  async getPhasingStats(): Promise<unknown> {
    const response = await this.api.get<unknown>(API_ENDPOINTS.PHASING.STATS);
    return response.data;
  }



  async getCharacterAllRankings(characterId: number): Promise<unknown> {
    const response = await this.api.get<unknown>(
      API_ENDPOINTS.RANKINGS.ALL.replace(':id', characterId.toString())
    );
    return response.data;
  }

  // Support & Tickets
  async getSupportCrm(): Promise<SupportCrmSnapshot> {
    return (await this.api.get<SupportCrmSnapshot>('/admin/support/crm')).data;
  }

  async supportCrmAction(action: SupportCrmAction): Promise<ActionResponse> {
    return (await this.api.post<ActionResponse>('/admin/support/crm/action', action)).data;
  }

  async getSupportAiDraft(id: number): Promise<SupportAiDraft> {
    return (await this.api.get<SupportAiDraft>(`/admin/support/tickets/${id}/ai-draft`, { timeout: 90_000 })).data;
  }
  async getTickets(): Promise<Ticket[]> {
    const response = await this.api.get<Ticket[]>(API_ENDPOINTS.SUPPORT.TICKETS);
    return readCollection<Ticket>(response.data);
  }

  async getTicket(id: number): Promise<Ticket> {
    const response = await this.api.get<Ticket>(
      API_ENDPOINTS.SUPPORT.GET_TICKET.replace(':id', id.toString()),
    );
    return response.data;
  }

  async getFeedbackIntake(): Promise<FeedbackIntakeSnapshot> {
    const response = await this.api.get<FeedbackIntakeSnapshot>(API_ENDPOINTS.SUPPORT.FEEDBACK_INTAKE);
    return response.data;
  }

  async commentOnTicket(id: number, content: string): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(
      API_ENDPOINTS.SUPPORT.COMMENT.replace(':id', id.toString()),
      { content },
    );
    return response.data;
  }

  async resolveTicket(id: number, reason: string): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(
      API_ENDPOINTS.SUPPORT.RESOLVE.replace(':id', id.toString()),
      { content: reason },
    );
    return response.data;
  }

  // Community & Polls
  async getPolls(): Promise<Poll[]> {
    const response = await this.api.get<Poll[]>(API_ENDPOINTS.COMMUNITY.POLLS);
    return readCollection<Poll>(response.data);
  }

  async createPoll(payload: { title: string; description: string; category: string; target_audience: string; options: string[]; duration_days: number }): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(API_ENDPOINTS.COMMUNITY.POLLS, payload);
    return response.data;
  }

  async votePoll(pollId: number, optionId: number): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(
      `${API_ENDPOINTS.COMMUNITY.POLLS}/${pollId}/vote`,
      { option_id: optionId },
    );
    return response.data;
  }

  async closePoll(pollId: number): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(
      `${API_ENDPOINTS.COMMUNITY.POLLS}/${pollId}/close`,
    );
    return response.data;
  }

  async getAnnouncements(): Promise<Announcement[]> {
    const response = await this.api.get<Announcement[]>(API_ENDPOINTS.COMMUNITY.ANNOUNCEMENTS);
    return readCollection<Announcement>(response.data);
  }

  async createAnnouncement(payload: { title: string; content: string; channels: string[] }): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(API_ENDPOINTS.COMMUNITY.ANNOUNCEMENTS, payload);
    return response.data;
  }

  // Legal
  async getTOS(): Promise<unknown> {
    const response = await this.api.get<unknown>(API_ENDPOINTS.LEGAL.TOS);
    return response.data;
  }

  async updateTOS(content: string): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(API_ENDPOINTS.LEGAL.UPDATE_TOS, { content });
    return response.data;
  }

  // Licenses
  /// Installe une clÃ© comme licence active de cette instance (signature vÃ©rifiÃ©e cÃ´tÃ© serveur).
  async changeLicense(key: string): Promise<LicenseValidationResponse> {
    const response = await this.api.post<LicenseValidationResponse>(API_ENDPOINTS.LICENSES.VALIDATE, { key });
    return response.data;
  }

  /// Palier et CCU couverts par l'instance courante.
  async getLicenseStatus(): Promise<LicenseStatus> {
    const response = await this.api.get<LicenseStatus>(API_ENDPOINTS.LICENSES.STATUS);
    return response.data;
  }

  /// Retire la licence active : retour en Free Alpha, aucune fonctionnalitÃ© perdue.
  async deactivateLicense(): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(API_ENDPOINTS.LICENSES.DEACTIVATE, {});
    return response.data;
  }

  // Shop Methods
  async getShopItems(category?: string): Promise<ShopItem[]> {
    const url = category ? `${API_ENDPOINTS.SHOP.ITEMS}?category=${category}` : API_ENDPOINTS.SHOP.ITEMS;
    const response = await this.api.get<{ items: ShopItem[] }>(url);
    const items = response.data.items ?? [];
    return items.map((item) => ({
      ...item,
      name: item.name || `Item #${item.id}`,
      category: item.category || 'general',
      currency: item.currency || 'gold',
      stock: item.stock ?? 0,
      sales: item.sales ?? 0,
      is_active: item.is_active ?? true,
    }));
  }

  async createShopItem(data: Partial<ShopItem>): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(API_ENDPOINTS.SHOP.CREATE, data);
    return response.data;
  }

  async updateShopItem(id: number, data: Partial<ShopItem>): Promise<ActionResponse> {
    const response = await this.api.put<ActionResponse>(`${API_ENDPOINTS.SHOP.UPDATE}/${id}`, data);
    return response.data;
  }

  async deleteShopItem(id: number): Promise<ActionResponse> {
    const response = await this.api.delete<ActionResponse>(`${API_ENDPOINTS.SHOP.DELETE}/${id}`);
    return response.data;
  }

  async executeServerCommand(command: string): Promise<{ message: string; success: boolean }> {
    const response = await this.api.post(API_ENDPOINTS.SERVER.EXECUTE, { command });
    return response.data;
  }

  setAuthToken(token: string, refreshToken?: string): void {
    sessionStorage.setItem('auth_token', token);
    if (refreshToken) {
      sessionStorage.setItem('refresh_token', refreshToken);
    }
  }

  clearAuthToken(): void {
    sessionStorage.removeItem('auth_token');
    sessionStorage.removeItem('refresh_token');
  }

  getAuthToken(): string | null {
    return sessionStorage.getItem('auth_token');
  }

  isAuthenticated(): boolean {
    return !!this.getAuthToken();
  }

  async beginWorldRecipeUpload(
    contentId: string,
    planetId: string | null,
    recipeFile: Blob,
  ): Promise<WorldRecipeBeginResponse> {
    const query = planetId ? `?${new URLSearchParams({ planet_id: planetId })}` : '';
    const response = await this.api.post<WorldRecipeBeginResponse>(
      `/admin/world-recipes/uploads/${encodeURIComponent(contentId)}${query}`,
      recipeFile,
      {
        headers: { 'Content-Type': 'application/octet-stream' },
        timeout: 30_000,
      },
    );
    return response.data;
  }

  async getWorldRecipeUploadStatus(uploadId: string): Promise<WorldRecipeUploadSession> {
    const response = await this.api.get<WorldRecipeUploadSession>(
      `/admin/world-recipes/uploads/${encodeURIComponent(uploadId)}`,
    );
    return response.data;
  }

  async uploadWorldRecipeChunk(
    uploadId: string,
    fileName: string,
    offset: number,
    chunk: Blob,
    signal: AbortSignal,
    onUploadProgress?: (event: AxiosProgressEvent) => void,
  ): Promise<WorldRecipeChunkReceipt> {
    const response = await this.api.put<WorldRecipeChunkReceipt>(
      `/admin/world-recipes/uploads/${encodeURIComponent(uploadId)}/${encodeURIComponent(fileName)}`,
      chunk,
      {
        params: { offset },
        headers: { 'Content-Type': 'application/octet-stream' },
        timeout: 60_000,
        signal,
        onUploadProgress,
      },
    );
    return response.data;
  }

  async finalizeWorldRecipeUpload(uploadId: string): Promise<WorldRecipePublicationReceipt> {
    const response = await this.api.post<WorldRecipePublicationReceipt>(
      `/admin/world-recipes/uploads/${encodeURIComponent(uploadId)}/finalize`,
      undefined,
      { timeout: 120_000 },
    );
    return response.data;
  }

  async cancelWorldRecipeUpload(uploadId: string): Promise<WorldRecipeCancelReceipt> {
    const response = await this.api.delete<WorldRecipeCancelReceipt>(
      `/admin/world-recipes/uploads/${encodeURIComponent(uploadId)}`,
    );
    return response.data;
  }

  async getShards(): Promise<Shard[]> {
    const response = await this.api.get<{ shards: Shard[] }>(API_ENDPOINTS.SERVER.SHARDS);
    return response.data.shards;
  }

  async uploadBinary(file: File, type: string, version: string): Promise<ActionResponse> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('type', type);
    formData.append('version', version);

    const response = await this.api.post<ActionResponse>(API_ENDPOINTS.ADMIN.UPLOAD, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  }

  async getAntiCheatViolations(params?: { before?: number; limit?: number; playerId?: number; cheatType?: string }): Promise<AntiCheatViolationsResponse> {
    const queryParams = new URLSearchParams();
    if (params?.before) queryParams.append('before', params.before.toString());
    if (params?.limit) queryParams.append('limit', params.limit.toString());
    if (params?.playerId) queryParams.append('playerId', params.playerId.toString());
    if (params?.cheatType) queryParams.append('cheatType', params.cheatType);
    const response = await this.api.get<AntiCheatViolationsResponse>(`${API_ENDPOINTS.ANTICHEAT.VIOLATIONS}?${queryParams}`);
    return response.data;
  }

  async getAntiCheatConfig(): Promise<{ success: boolean; config: AntiCheatConfig }> {
    const response = await this.api.get<{ success: boolean; config: AntiCheatConfig }>(API_ENDPOINTS.ANTICHEAT.CONFIG);
    return response.data;
  }

  async updateAntiCheatConfig(config: { entropyThreshold?: number; maxSpeedMps?: number; vrRotationLimitDeg?: number; autoSanctionMode?: string }): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(API_ENDPOINTS.ANTICHEAT.CONFIG, config);
    return response.data;
  }

  async executeAntiCheatSanction(playerId: string, action: AntiCheatAction, reason?: string, twoFactorCode?: string): Promise<ActionResponse> {
    const response = await this.api.post<ActionResponse>(API_ENDPOINTS.ANTICHEAT.SANCTION, { playerId, action, reason, twoFactorCode });
    return response.data;
  }

  async getGdprRetentionPolicies(): Promise<{
    data_retention_policies: Array<{
      data_type: string;
      retention_days: number;
      legal_basis: string | null;
      description: string | null;
    }>;
  }> {
    const response = await this.api.get('/gdpr/retention_policies');
    return response.data;
  }

  async getLootTables(): Promise<{ success: boolean; tables: Array<{ id: string; name: string; minGold: number; maxGold: number; commonChance: number; rareChance: number; epicChance: number; legendaryChance: number }> }> {
    const response = await this.api.get('/api/admin/loot/tables');
    return response.data;
  }

  async updateLootTable(table: any): Promise<ActionResponse> {
    const response = await this.api.post('/api/admin/loot/tables', table);
    return response.data;
  }

  async runLootSimulation(tableId: string, iterations: number): Promise<{ success: boolean; iterations: number; totalGoldMinted: number; commonCount: number; rareCount: number; epicCount: number; legendaryCount: number; executionTimeMs: number; opsPerSecond: number }> {
    const response = await this.api.post('/api/admin/loot/simulate', { tableId, iterations });
    return response.data;
  }

  async getXpCurves(): Promise<{ success: boolean; config: { baseXp: number; exponent: number; maxLevel: number } }> {
    const response = await this.api.get('/api/admin/loot/curves');
    return response.data;
  }

  async updateXpCurves(config: { baseXp?: number; exponent?: number; maxLevel?: number }): Promise<ActionResponse> {
    const response = await this.api.post('/api/admin/loot/curves', config);
    return response.data;
  }

  async getNotificationChannels(): Promise<{ success: boolean; channels: Array<{ id: string; name: string; type: string; webhookUrl: string; enabled: boolean; subscribedEvents: string[] }> }> {
    const response = await this.api.get('/admin/notifications/channels');
    return response.data;
  }

  async updateNotificationChannel(channel: any): Promise<ActionResponse> {
    const response = await this.api.post('/admin/notifications/channels', channel);
    return response.data;
  }

  async testNotificationChannel(channelId: string): Promise<ActionResponse> {
    const response = await this.api.post('/admin/notifications/test', { channelId });
    return response.data;
  }

  async getNotificationEvents(): Promise<{ success: boolean; events: Array<{ id: string; type: string; severity: string; title: string; message: string; timestamp: string; dispatched: boolean }> }> {
    const response = await this.api.get('/admin/notifications/events');
    return response.data;
  }

  // File des achats hors jeu : le WebAdmin enregistre une commande, le serveur de jeu
  // la debite et la livre. Lecture seule cote interface, sauf la relance d un refus.
  async getShopQueue(
    status: 'pending' | 'processing' | 'applied' | 'refused' | 'all' = 'pending',
  ): Promise<ShopQueueResponse> {
    const response = await this.api.get<ShopQueueResponse>(`${API_ENDPOINTS.SHOP.QUEUE}/${status}`);
    return response.data;
  }

  async retryShopQueueOrder(orderId: number): Promise<{ order_id: number; status: string }> {
    const response = await this.api.post<{ order_id: number; status: string }>(
      `${API_ENDPOINTS.SHOP.QUEUE_RETRY}/${orderId}`,
    );
    return response.data;
  }

  // Liste reelle des encheres actives. A ne pas confondre avec `getAuctions()`, qui attend
  // un tableau d `AuctionItem` alors que le serveur renvoie `{ auctions, total_count }` :
  // ce contrat la est faux et n est utilise par personne.
  async getAdminAuctionListings(): Promise<AdminAuctionListResponse> {
    const response = await this.api.get<AdminAuctionListResponse>(API_ENDPOINTS.ECONOMY.AUCTIONS.LIST);
    return response.data;
  }

}

export const apiService = new ApiService();
export default apiService;
