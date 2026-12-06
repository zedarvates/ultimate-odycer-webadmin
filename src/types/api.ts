// API Types for Zig Server Admin Interface

export interface User {
  id: number;
  username: string;
  email?: string;
  role: UserRole;
  created_at?: string;
  last_login?: string;
  password_change_required?: boolean;
}

export interface AuthSession {
  id: string;
  user_agent: string;
  ip: string;
  last_active: string;
  is_current: boolean;
}

export type UserRole = 'viewer' | 'moderator' | 'admin' | 'super_admin';

export const USER_ROLES = {
  VIEWER: 'viewer',
  MODERATOR: 'moderator',
  ADMIN: 'admin',
  SUPER_ADMIN: 'super_admin'
} as const;


export interface GemRefund {
  transaction_id: string;
  player_id?: number;
  amount_minor: number;
  currency: string;
  status: string;
  refunded_at?: string | null;
  reason?: string;
}

export interface PasswordResetResponse {
  success: boolean;
  implemented?: boolean;
  code?: string;
  message?: string;
  /** Code à usage unique renvoyé hors production (livraison locale, sans SMTP) */
  dev_code?: string | null;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  refresh_token?: string;
  user?: User;
  expires_in?: number;
  mfa_required?: boolean;
}

export interface ActionResponse {
  success: boolean;
  message: string;
  data?: unknown;
}

export interface Player {
  id: number;
  username: string;
  level: number;
  experience?: number;
  health?: number;
  max_health?: number;
  position_x?: number;
  position_y?: number;
  position_z?: number;
  is_online?: boolean;
  is_banned?: boolean;
  is_muted?: boolean;
  last_seen?: string;
  created_at?: string;
  playtime_minutes?: number;
  vip_status?: 'none' | 'silver' | 'gold' | 'platinum' | 'influencer';
  license_key?: string;
  is_globally_banned?: boolean;
  race?: string;
  class?: string;
  updated_at?: string;
}

// RÃ©ponse de GET /players/appearance/:id â€” lecture seule, correspond aux
// colonnes de character_appearance (zig-server-v2/src/webadmin/players.zig).
export interface PlayerAppearance {
  character_id: number;
  skin_palette_id: number;
  skin_color_idx: number;
  hair_palette_id: number;
  hair_color_idx: number;
  eye_palette_id: number;
  eye_color_idx: number;
  hair_style_id: number;
  attachment_style_id: number;
  facial_hair_style_id: number;
  facial_hair_color_idx: number;
  tattoo_decal_id: number;
  tattoo_u: number;
  tattoo_v: number;
  scar_decal_id: number;
  scar_u: number;
  scar_v: number;
  no_data?: boolean;
}

// EntrÃ©e de GET /templates/:type/gallery â€” presets marquÃ©s curated:true
// (webadmin/templates.zig handleTemplateGallery). preview_image absent si le
// preset n'en a pas encore (gÃ©nÃ©rÃ© avant l'ajout de la vignette WebAdmin).
export interface GalleryEntry {
  id: string;
  name: string;
  preview_image?: string | null;
}

export interface PlayerStats {
  player_id: number;
  kills: number;
  deaths: number;
  blocks_placed: number;
  blocks_broken: number;
  distance_traveled: number;
  items_crafted: number;
  damage_dealt: number;
  damage_taken: number;
  playtime_minutes: number;
  playtime_hours: number;
  health: number;
  mana: number;
  gold: number;
  experience: number;
  achievements_unlocked: number;
}

export interface ClusterNode {
  id: number;
  host: string;
  is_leader: boolean;
  status: 'online' | 'offline';
  load: number;
}

export interface ClusterInfo {
  is_cluster_enabled: boolean;
  cluster_name: string;
  leader_id: number;
  node_count: number;
  nodes: ClusterNode[];
}

export interface ServerStatus {
  status: 'online' | 'offline' | 'starting' | 'stopping';
  uptime_seconds: number;
  player_count: number;
  max_players: number;
  tps: number | null;
  memory_used_mb: number | null;
  memory_max_mb: number | null;
  cpu_usage_percent: number | null;
  version: string;
  maintenance_mode: boolean | null;
  maintenance_scope: 'cluster' | null;
  world_name?: string;
  last_update?: string;
  cluster_info?: ClusterInfo;
}

export interface ManagedServer {
  id: string;
  name: string;
  url: string;
  license_key?: string;
  status?: ServerStatus['status'] | 'unknown';
  player_count?: number;
  version?: string;
}

export interface HealthCheckEntry {
  category: string;
  status: 'healthy' | 'unhealthy' | 'degraded';
  message: string;
  timestamp: number;
}

export interface HealthCheck {
  status: 'healthy' | 'unhealthy' | 'degraded';
  message?: string;
  timestamp: string | number;
  /** checks[] par catégorie renvoyé par /health (Zig) */
  checks?: HealthCheckEntry[];
  uptime_seconds?: number;
  system_metrics?: {
    memory_usage_bytes: number;
    cpu_usage_percent: number;
    uptime_seconds: number;
  };
  server_metrics?: {
    active_connections: number;
    player_count: number;
    request_count: number;
    error_rate: number;
    avg_response_time_ms: number;
    tps?: number;
  };
  database_metrics?: {
    connection_count: number;
    query_count: number;
    error_count: number;
    response_time_ms: number;
  };
  alerts?: HealthAlert[];
}

export interface HealthAlert {
  level?: 'info' | 'warning' | 'error';
  severity?: 'low' | 'medium' | 'high' | 'critical';
  alert_type?: string;
  message: string;
  timestamp: string | number;
  acknowledged?: boolean;
}

export interface DatabasePoolInfo {
  total: number;
  available: number;
  in_use: number;
  opening: number;
  min: number;
  max: number;
  hits: number;
  misses: number;
}

export interface DatabaseStatsInfo {
  total_queries: number;
  cache_hits: number;
  cache_misses: number;
  avg_query_time_ms: number;
  transactions_started: number;
  transactions_committed: number;
  transactions_rolled_back: number;
}

export interface SlowQueryInfo {
  query: string;
  calls: number;
  total_exec_time_ms: number;
  mean_exec_time_ms: number;
}

export interface BlockedQueryInfo {
  pid: number;
  usename: string;
  state: string;
  duration_ms: number;
  query: string;
}

/** Payload de /api/monitoring/database (Zig) */
export interface DatabaseMonitoring {
  source: string;
  status: 'available' | 'unavailable';
  average_query_time_ms: number | null;
  total_players: number | null;
  pool: DatabasePoolInfo;
  stats: DatabaseStatsInfo;
  slow_queries: SlowQueryInfo[] | null;
  active_locks: number | null;
  blocked_queries: BlockedQueryInfo[] | null;
}

export interface Biome {
  id: string;
  name: string;
  temperature: number;
  humidity: number;
  altitude_min: number;
  altitude_max: number;
  blocks: string[];
  entities: string[];
  features: string[];
}

export interface BiomeTemplate {
  template_type: string;
  id: string;
  name: string;
  description: string;
  category: string;
  level_range: {
    min: number;
    max: number;
  };
  difficulty: string;
  size: string;
  climate: string;
  terrain_types: string[];
  visual_theme: {
    sky_color: string;
    ground_texture: string;
    ambient_light: number;
    fog_density: number;
    particle_effects: string[];
  };
  audio_theme: {
    background_music: string;
    ambient_sounds: string[];
    footstep_sounds: string;
  };
  resources: Array<{
    type: string;
    rarity: string;
    respawn_time: number;
    max_per_area: number;
  }>;
  monsters: Array<{
    template_id: string;
    spawn_rate: number;
    max_count: number;
    level_range: [number, number];
  }>;
  npcs: Array<{
    template_id: string;
    spawn_points: string[];
    schedule: string;
  }>;
  environmental_effects: Array<{
    type: string;
    strength: number;
    radius?: number;
    description: string;
  }>;
  exploration_points: Array<{
    id: string;
    type: string;
    description: string;
    rewards?: string[];
    requirements?: unknown;
  }>;
  weather_patterns: Array<{
    type: string;
    probability: number;
    duration_hours: number;
    effects: string[];
  }>;
  day_night_cycle: {
    day_duration_hours: number;
    night_duration_hours: number;
    dawn_dusk_duration_minutes: number;
    night_effects: string[];
  };
}

export interface Template {
  id: string;
  type: 'item' | 'entity' | 'block' | 'biome' | 'structure';
  name: string;
  data: unknown;
  created_at: string;
  updated_at: string;
  version: string;
}

export interface LogEntry {
  id?: string;
  timestamp: string;
  level: 'debug' | 'info' | 'warning' | 'error' | 'critical';
  message: string;
  source?: string;
  metadata?: Record<string, unknown>;
}

export interface AuditLogEntry {
  id: number;
  timestamp: string;
  event_type: string;
  user_id: string;
  description: string;
  ip_address?: string;
  user_agent?: string;
  resource_type?: string;
  resource_id?: string;
}

export type AntiCheatType = 'speed_hack' | 'teleport' | 'fly_hack' | 'noclip' | 'multi_attack' | 'modified_client' | 'unnatural_rotation' | 'limb_desync' | 'rate_limit_exceeded' | 'bot_movement' | 'cultivation_anomaly' | 'unknown';
export type AntiCheatSeverity = 'low' | 'medium' | 'high' | 'critical';
export type AntiCheatAction = 'warned' | 'kicked' | 'banned' | 'none';

export interface AntiCheatViolation {
  id: number;
  playerId: number;
  playerName: string;
  cheatType: AntiCheatType;
  severity: AntiCheatSeverity;
  timestamp: string;
  details: string;
  actionTaken: AntiCheatAction;
}

export interface AntiCheatViolationsResponse {
  success: boolean;
  autoSanctionMode: string;
  violations: AntiCheatViolation[];
  nextCursor: number | null;
  hasMore: boolean;
}

export interface AntiCheatConfig {
  entropyThreshold: number;
  maxSpeedMps: number;
  vrRotationLimitDeg: number;
  autoSanctionMode: string;
}

export interface MetricsData {
  timestamp: string;
  cpu_usage: number;
  memory_usage: number;
  disk_usage: number;
  network_in: number;
  network_out: number;
  active_connections: number;
  requests_per_second: number;
}

export interface PrometheusMetrics {
  players_online: number;
  memory_usage_bytes: number;
  uptime_seconds: number;
  active_connections: number;
  player_count: number;
  request_count: number;
  error_rate: number;
  avg_response_time_ms: number;
}

export interface ConfigValue {
  key: string;
  value: unknown;
  type: 'string' | 'number' | 'boolean' | 'object' | 'array';
  description?: string;
  default_value?: unknown;
  requires_restart?: boolean;
}

export interface AdminStats {
  players: {
    online: number | null;
    new_today: number | null;
  };
  economy: {
    total_gold: number | null;
    transaction_volume_24h: number | null;
    market_active_listings: number | null;
  };
  system: {
    avg_tps: number | null;
    uptime_seconds: number;
    alerts_count: number;
    disk_usage_percent: number | null;
  };
  last_updated_unix: number;
}

export interface BanRecord {
  id: number;
  player_id: number;
  player_username: string;
  reason: string;
  banned_by: string;
  banned_at: string;
  expires_at?: string;
  is_permanent: boolean;
  is_active: boolean;
}

export interface MuteRecord {
  id: number;
  player_id: number;
  player_username: string;
  reason: string;
  muted_by: string;
  muted_at: string;
  expires_at?: string;
  is_permanent: boolean;
  is_active: boolean;
}

export interface Guild {
  id: number;
  name: string;
  description: string;
  leader_id: number;
  leader_username: string;
  level: number;
  experience: number;
  member_count: number;
  max_members: number;
  created_at: string;
  last_active?: string;
  is_active: boolean;
  alliance_id?: number;
  alliance_name?: string;
}

export interface GuildMember {
  id: number;
  player_id: number;
  player_username: string;
  guild_id: number;
  guild_name: string;
  rank: GuildRank;
  joined_at: string;
  last_active?: string;
  contribution_points: number;
  is_online: boolean;
}

export type GuildRank = 'leader' | 'co_leader' | 'officer' | 'member' | 'recruit';

export const GUILD_RANKS = {
  LEADER: 'leader',
  CO_LEADER: 'co_leader',
  OFFICER: 'officer',
  MEMBER: 'member',
  RECRUIT: 'recruit'
} as const;

export interface GuildWar {
  id: number;
  guild_a_id: number;
  guild_a_name: string;
  guild_b_id: number;
  guild_b_name: string;
  status: GuildWarStatus;
  started_at: string;
  ended_at?: string;
  winner_guild_id?: number;
  winner_guild_name?: string;
  score_a: number;
  score_b: number;
  total_duration_hours: number;
}

export type GuildWarStatus = 'pending' | 'active' | 'completed' | 'cancelled';

export const GUILD_WAR_STATUS = {
  PENDING: 'pending',
  ACTIVE: 'active',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled'
} as const;

export interface GuildAlliance {
  id: number;
  name: string;
  description: string;
  leader_guild_id: number;
  leader_guild_name: string;
  member_guilds: Guild[];
  created_at: string;
  is_active: boolean;
}

export interface GuildStats {
  total_guilds?: number;
  active_guilds?: number;
  total_members?: number;
  average_level?: number;
  active_wars?: number;
  total_alliances?: number;
  active_members_7d?: number;
  average_member_level?: number;
  total_contribution_points?: number;
  total_wars?: number;
  wars_won?: number;
  wars_lost?: number;
}

export interface GuildWalletBreakdown {
  main_vault: number;
  war_chest: number;
  reserve: number;
  tax_pool: number;
  dev_fund: number;
}

export interface GuildBankItemSlot {
  slot_id: number;
  item_id: number;
  item_name: string;
  quantity: number;
  durability_pct: number;
  is_locked: boolean;
  deposited_by: string;
  deposited_at: string;
}

export interface GuildTaxConfig {
  loot_tax_pct: number;
  market_tax_pct: number;
  bounty_tax_pct: number;
  split_war_chest_pct: number;
  split_reserve_pct: number;
  split_dev_fund_pct: number;
  split_main_vault_pct: number;
}

export interface GuildBankAuditLog {
  id: number;
  guild_id: number;
  actor_id: number;
  actor_name: string;
  action_type: 'deposit_gold' | 'withdraw_gold' | 'deposit_item' | 'withdraw_item' | 'tax_collected' | 'vault_freeze';
  amount?: number;
  item_name?: string;
  wallet_target?: keyof GuildWalletBreakdown;
  timestamp: string;
  tx_signature: string;
}

export interface GuildBank {
  guild_id: number;
  guild_name: string;
  total_balance: number;
  is_frozen: boolean;
  wallets: GuildWalletBreakdown;
  slots: GuildBankItemSlot[];
  tax_config: GuildTaxConfig;
  recent_logs: GuildBankAuditLog[];
}

export interface GuildStatsLegacy {
  guild_id: number;
  total_members: number;
  active_members_7d: number;
  total_wars: number;
  wars_won: number;
  wars_lost: number;
  total_experience: number;
  average_member_level: number;
  total_contribution_points: number;
  created_structures: number;
  destroyed_structures: number;
  last_war_date?: string;
}

export interface ServerConfig {
  server_name: string;
  max_players: number;
  port: number;
  database_url: string;
  log_level: 'debug' | 'info' | 'warn' | 'error';
  features: {
    pvp_enabled: boolean;
    economy_enabled: boolean;
    guilds_enabled: boolean;
  };
}

export interface GameRules {
  combat: {
    base_damage_multiplier: number;
    critical_hit_chance: number;
    dodge_chance: number;
  };
  economy: {
    starting_gold: number;
    tax_rate: number;
    shop_markup: number;
  };
  progression: {
    xp_multiplier: number;
    level_cap: number;
    skill_points_per_level: number;
  };
}

export interface ApiError {
  error: string;
  code?: number;
}

// Economy Types
export interface Currency {
  id: string;
  name: string;
  symbol: string;
  total_supply: number;
  circulating_supply: number;
  max_supply?: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CurrencyBalance {
  player_id: number;
  player_username: string;
  currency_id: string;
  currency_name: string;
  balance: number;
  last_transaction?: string;
}

export interface MarketplaceTransaction {
  id: string;
  seller_id: number;
  seller_username: string;
  buyer_id?: number;
  buyer_username?: string;
  item_type: string;
  item_id: string;
  item_name: string;
  quantity: number;
  price: number;
  currency_id: string;
  currency_symbol: string;
  transaction_type: 'buy' | 'sell' | 'auction_win' | 'auction_bid';
  status: 'pending' | 'completed' | 'cancelled' | 'failed';
  created_at: string;
  completed_at?: string;
}

export interface AuctionItem {
  id: string;
  seller_id: number;
  seller_username: string;
  item_type: string;
  item_id: string;
  item_name: string;
  quantity: number;
  starting_price: number;
  current_bid?: number;
  currency_id: string;
  currency_symbol: string;
  bid_count: number;
  highest_bidder_id?: number;
  highest_bidder_username?: string;
  end_time: string;
  status: 'active' | 'ended' | 'cancelled';
  created_at: string;
}

export interface EconomicReport {
  total_transactions: number;
  total_volume: number;
  active_auctions: number;
  total_currencies: number;
  top_selling_items: Array<{
    item_name: string;
    total_sold: number;
    revenue: number;
  }>;
  currency_distribution: Array<{
    currency_name: string;
    total_supply: number;
    circulating_supply: number;
  }>;
  daily_stats: Array<{
    date: string;
    transactions: number;
    volume: number;
    active_users: number;
  }>;
  generated_at: string;
}

export interface EconomicConfig {
  tax_rate: number;
  transaction_fee: number;
  auction_house_fee: number;
  max_auction_duration_hours: number;
  min_starting_price: number;
  currency_exchange_enabled: boolean;
  marketplace_enabled: boolean;
  auction_house_enabled: boolean;
  max_listings_per_player: number;
  welcome_gems?: number;
  starter_pack_enabled?: boolean;
  first_purchase_bonus_pct?: number;
  inflation_rate?: number;
  stripe_paid_gem_invoices?: boolean;
  stripe_gem_tax_inclusive?: boolean;
  updated_at: string;
}

// Authoritative paid-gem analytics. Amounts remain in provider minor units and
// are never combined across currencies.
export interface RevenueCurrencyTotal {
  currency: string;
  amount_minor: number;
  transactions: number;
  paying_players: number;
  gems_added: number;
}

export interface RevenueDailyPoint {
  date: string;
  currency: string;
  amount_minor: number;
  transactions: number;
  gems_added: number;
}

export interface RevenuePackagePoint {
  package_id: string;
  currency: string;
  amount_minor: number;
  transactions: number;
  gems_added: number;
}

export interface RevenueAnalytics {
  source: 'gem_purchase_ledger';
  start_timestamp: number;
  end_timestamp: number;
  totals_by_currency: RevenueCurrencyTotal[];
  daily_revenue: RevenueDailyPoint[];
  package_breakdown: RevenuePackagePoint[];
  generated_at: number;
}

export interface PlayerActivityPoint {
  timestamp: number;
  online_players: number;
  active_npcs: number;
}

export interface PlayerLevelCount {
  level: number;
  players: number;
}

export interface PlayerBehaviorAnalytics {
  source: 'runtime_metrics_history';
  scope: 'process_lifetime';
  start_timestamp: number;
  end_timestamp: number;
  current_online_players: number;
  current_active_vr_players: number;
  history: PlayerActivityPoint[];
  level_distribution: PlayerLevelCount[];
  generated_at: number;
}

export interface DashboardWidgetData {
  id: string;
  type: 'line' | 'bar' | 'pie' | 'area' | 'scatter';
  title: string;
  data: unknown[];
  dataKey: string;
  x_axis_key?: string;
  y_axis_key?: string;
  color?: string;
  size: { width: number; height: number };
  position: { x: number; y: number };
  last_updated: string;
}

export interface RealTimeMetric {
  type: 'revenue' | 'players' | 'sessions' | 'performance';
  value: number;
  change: number;
  timestamp: string;
}

export interface WebSocketMessage {
  type: string;
  data: unknown;
  timestamp?: number;
}

export interface WebSocketAnalyticsMessage extends WebSocketMessage {
  type: 'analytics_update' | 'metric_update' | 'dashboard_update';
  data: RealTimeMetric | DashboardWidgetData | unknown;
}

// Support & Tickets
export interface Ticket {
  id: number;
  player_id?: number;
  player_username: string;
  category: 'bug' | 'support' | 'incidence' | 'report' | 'other';
  subject: string;
  description: string;
  status: 'open' | 'in_progress' | 'waiting_player' | 'waiting_technical' | 'resolved' | 'closed';
  priority: 'low' | 'medium' | 'high' | 'urgent' | 'critical';
  created_at: string | number;
  updated_at?: string | number;
  assigned_to?: number;
  comments?: TicketComment[];
}

export type FeedbackSource = 'github' | 'godot_editor_outbox' | 'godot_remote_intake';

export interface FeedbackReport {
  id: string;
  dedup_key: string;
  kind: 'bug' | 'suggestion';
  title: string;
  summary: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  state: string;
  source: FeedbackSource;
  source_key: string;
  source_url: string | null;
  repository: string | null;
  labels: string[];
  privacy: 'public' | 'local_draft' | 'server_private';
  created_at: string;
  updated_at: string;
  environment?: Record<string, string>;
}

export interface FeedbackTemplateExample {
  id: string;
  repository: string;
  path: string;
  source_url: string;
  github_blob_sha: string;
  content_sha256: string | null;
  license_spdx: string;
  review_status: 'approved' | 'license_review_required';
  content_captured: boolean;
  content: string | null;
}

export interface FeedbackIntakeSnapshot {
  schema_version: 1;
  generated_at: string | null;
  collector: {
    status: 'ok' | 'warning' | 'not_configured' | 'degraded';
    source_count: number;
    report_count: number;
    template_count: number;
    errors: string[];
    warnings?: string[];
    queues?: Array<{
      source: 'godot_remote_intake';
      pending: number;
      capacity: number;
      warning_threshold: number;
      retention_days: number;
      expired: number;
    }>;
    retention?: {
      expired_reports: number;
      deleted_reports: number;
    };
  };
  policy: {
    github_mode: 'read_only';
    external_actions_enabled: false;
  };
  reports: FeedbackReport[];
  templates: FeedbackTemplateExample[];
}

export interface TicketComment {
  id: number;
  author_id?: number;
  author_username: string;
  is_staff?: boolean;
  content: string;
  created_at: string | number;
}

// Community & Polls
export interface Poll {
  id: number;
  title: string;
  description: string;
  category?: 'GAMEPLAY' | 'ECONOMY' | 'FEATURES' | 'EVENTS';
  target_audience?: 'ALL' | 'VIP_PLAYERS' | 'GUILD_LEADERS' | 'BETA_TESTERS';
  options: PollOption[];
  is_active: boolean;
  starts_at: string;
  ends_at: string;
  total_votes: number;
  created_at: string;
}

export interface PollOption {
  id: number;
  text: string;
  votes: number;
}

// Announcements
export interface Announcement {
  id: number;
  title: string;
  content: string;
  author_username: string;
  is_active: boolean;
  scheduled_for?: string;
  expires_at?: string;
  created_at: string;
}

// Licenses â€” modÃ¨le de rÃ©fÃ©rence : business/plans/licensing_model_b2b.md
// Trois paliers vendus, un seul gate : le CCU. Aucune fonctionnalitÃ© n'est bridÃ©e.

/// Palier commercial. `type` en base porte cette mÃªme valeur.
export type LicenseTier = 'free' | 'growth' | 'sovereign';

/// RÃ©ponse de `/license/status` : ce que couvre l'instance courante.
export interface LicenseStatus {
  licensed: boolean;
  /** true = aucune clÃ© valide : Free Alpha, moteur complet. */
  evaluation: boolean;
  tier: LicenseTier;
  tier_label: string;
  /** CCU couverts. 0 = illimitÃ©. */
  ccu: number;
  unlimited_ccu: boolean;
  org: string;
  project: string;
  license_id: string;
  /** Epoch secondes. 0 = perpÃ©tuelle. */
  expires_at: number;
  /** Couverture commerciale dÃ©passÃ©e â€” n'entraÃ®ne jamais de coupure. */
  coverage_expired: boolean;
  /** Add-ons achetÃ©s. Sert aux tÃ©lÃ©chargements, jamais Ã  gater le runtime. */
  entitlements: string[];
}

export interface LicenseValidationResponse {
  valid: boolean;
  /** Motif de rejet renvoyÃ© par le vÃ©rificateur serveur. */
  reason?: string;
  tier?: LicenseTier;
  tier_label?: string;
  ccu?: number;
  unlimited_ccu?: boolean;
  org?: string;
  project?: string;
  license_id?: string;
  issued_at?: number;
  expires_at?: number;
  coverage_expired?: boolean;
  entitlements?: string[];
  message?: string;
}

export interface ShopItem {
  id: number;
  template_id: number;
  name: string;
  category: string;
  price: number;
  currency: string;
  stock: number | 'unlimited';
  sales: number;
  is_active: boolean;
}

// Legal
export interface TOSContent {
  version: string;
  content: string;
  effective_date: string;
  must_accept: boolean;
}

export type ComplianceVerificationStatus = 'verified' | 'unverified' | 'not_applicable';

export interface SystemConfig {
  source: 'server_capability_registry' | 'unavailable';
  aiTransparency: ComplianceVerificationStatus;
  eInvoicing: ComplianceVerificationStatus;
  privacyGdpr: ComplianceVerificationStatus;
  taxGlobal: ComplianceVerificationStatus;
  version?: string;
  environment?: string | null;
}

export interface ClientPerformanceEvent {
  schema_version: 1;
  event: 'monitoring_data_grid_loaded';
  duration_ms: number;
  transfer_size_bytes: number;
}

export interface Shard {
  id: string;
  name: string;
  status: 'online' | 'offline' | 'maint';
  players: number;
  max_players: number;
  load: number | null;
}

// Weather
export interface WeatherInfo {
  type: string;
  intensity: number;
  temperature: number;
  humidity: number;
  wind_speed: number;
  wind_direction: number;
  timestamp: number;
}

export interface WeatherForecast {
  hour: number;
  type: string;
  intensity: number;
}

// Events
export interface WorldEvent {
  id: string;
  template_id: string;
  name: string;
  status: 'active' | 'scheduled' | 'ended';
  started_at: string;
  remaining_seconds: number;
  participants: number;
}

export interface EventTemplate {
  id: string;
  name: string;
  description: string;
}

// Rankings
export interface RankingCategory {
  id: string;
  name: string;
  description?: string;
  icon?: string;
}

export interface RankingEntry {
  id: number;
  rank: number;
  name: string;
  value: number;
  class?: string;
  level?: number;
}

// Une commande de la file des achats hors jeu. `pending` attend le drain du serveur de
// jeu, `processing` attend une verification en cas de panne, `applied` a ete
// debitee et livree, `refused` a ete rejetee avec une note.
export interface ShopQueueOrder {
  id: number;
  account_id: number;
  character_db_id: number;
  listing_id: number;
  price_gold: number;
  template_key: string;
  item_name: string;
  quantity: number;
  status: 'pending' | 'processing' | 'applied' | 'refused';
  note: string;
  created_at: string;
  applied_at: string;
}

export interface ShopQueueResponse {
  filter: string;
  total: number;
  orders: ShopQueueOrder[];
}

// Enchere active telle que `/economy/auctions/list` la renvoie reellement. La table
// `auction_listings` ne porte ni nom d objet ni pseudo de vendeur : seuls l identifiant
// d objet et les montants existent, et l interface ne doit pas les inventer.
export interface AdminAuctionListing {
  id: number;
  item_id: number;
  current_bid: number;
  buyout_price: number;
}

export interface AdminAuctionListResponse {
  auctions: AdminAuctionListing[];
  total_count: number;
}
