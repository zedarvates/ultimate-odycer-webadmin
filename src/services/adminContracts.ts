import type { Player, Guild, MarketplaceTransaction, AuctionItem, RankingCategory, RankingEntry } from '../types/api';

type Row = Record<string, unknown>;
function row(value: unknown): Row {
  if (!value || typeof value !== 'object' || Array.isArray(value) || 'error' in value) throw new Error('Réponse du serveur incompatible avec ce module.');
  return value as Row;
}
function text(value: unknown): value is string { return typeof value === 'string' && value.trim().length > 0; }
function integer(value: unknown, minimum = 0): value is number { return Number.isSafeInteger(value) && (value as number) >= minimum; }
export function readCollection<T>(value: unknown, key?: string): T[] {
  const items = Array.isArray(value) ? value : key ? row(value)[key] : undefined;
  if (!Array.isArray(items)) throw new Error('Liste du serveur incompatible avec ce module.');
  items.forEach(row);
  return items as T[];
}
export function readPlayer(value: unknown): Player {
  const item = row(value);
  const username = text(item.username) ? item.username : item.name;
  if (!integer(item.id, 1) || !text(username) || !integer(item.level)) throw new Error('Identité joueur invalide dans la réponse du serveur.');
  const result: Player = { ...item, id: item.id, username, level: item.level };
  if (typeof item.is_online === 'boolean') result.is_online = item.is_online;
  else if (typeof item.online === 'boolean') result.is_online = item.online;
  else if (item.status === 'online' || item.status === 'offline') result.is_online = item.status === 'online';
  for (const key of ['last_seen', 'created_at', 'updated_at'] as const) {
    const stamp = item[key];
    if (stamp == null) { delete result[key]; continue; }
    const date = new Date(typeof stamp === 'number' ? stamp * (stamp < 1e12 ? 1000 : 1) : String(stamp));
    if (Number.isNaN(date.getTime())) delete result[key];
    else result[key] = date.toISOString();
  }
  return result;
}
export function readPlayers(value: unknown): { players: Player[]; total: number } {
  const data = row(value);
  if (!integer(data.total)) throw new Error('Total joueurs invalide dans la réponse du serveur.');
  return { players: readCollection<unknown>(data, 'players').map(readPlayer), total: data.total };
}
export function readRankingCategories(value: unknown): RankingCategory[] {
  return readCollection<Row>(value).map(item => {
    if (!text(item.id) || !text(item.name)) throw new Error('Catégorie de classement invalide.');
    return { id: item.id, name: item.name, description: typeof item.description === 'string' ? item.description : undefined };
  });
}
export function readRankings(value: unknown): RankingEntry[] {
  return readCollection<Row>(value, 'entries').map(item => {
    if (!integer(item.id, 1) || !integer(item.rank, 1) || !text(item.name) || !integer(item.value)) throw new Error('Entrée de classement invalide.');
    return { id: item.id, rank: item.rank, name: item.name, value: item.value, class: typeof item.class === 'string' ? item.class : undefined, level: integer(item.level) ? item.level : undefined };
  });
}
export function readGuilds(value: unknown): Guild[] {
  return readCollection<Row>(value, 'guilds').map(item => {
    if (!integer(item.id, 1) || !text(item.name) || !integer(item.level) || !integer(item.member_count)) throw new Error('Identité de guilde invalide.');
    return { ...item, leader_username: text(item.leader_username) ? item.leader_username : item.leader_name } as unknown as Guild;
  });
}
export function readMarketplaceTransactions(value: unknown): MarketplaceTransaction[] {
  return readCollection<Row>(value, 'transactions').map(item => {
    if (!text(item.item_name) || !text(item.seller_username) || !Number.isFinite(item.price) || !text(item.created_at) || Number.isNaN(Date.parse(item.created_at))) throw new Error('Le serveur ne fournit pas encore les détails du marché nécessaires à cet écran.');
    return item as unknown as MarketplaceTransaction;
  });
}
export function readAuctions(value: unknown): AuctionItem[] {
  return readCollection<Row>(value, 'auctions').map(item => {
    if (!text(item.item_name) || !text(item.seller_username) || !Number.isFinite(item.starting_price) || !text(item.end_time) || Number.isNaN(Date.parse(item.end_time))) throw new Error('Le serveur ne fournit pas encore les détails d’enchères nécessaires à cet écran.');
    return item as unknown as AuctionItem;
  });
}
export function readWorldStatus(value: unknown): Row {
  const data = row(value);
  for (const name of ['phasing_enabled', 'dynamic_events_enabled', 'weather_enabled', 'day_night_enabled']) if (typeof data[name] !== 'boolean') throw new Error('État mondial du serveur incompatible.');
  return data;
}
export function readWorldMetrics(value: unknown): Row {
  const data = row(value);
  for (const key of ['phasing', 'events', 'weather', 'time', 'system']) row(data[key]);
  return data;
}
export interface Sanction { id: number; timestamp: string; action: string; details: string }
export function readSanctions(value: unknown): { sanctions: Sanction[] } {
  return { sanctions: readCollection<Row>(value, 'sanctions').map(item => {
    if (!integer(item.id, 1) || !text(item.timestamp) || Number.isNaN(Date.parse(item.timestamp)) || !text(item.action) || !['ban', 'unban', 'mute', 'unmute', 'kick'].includes(item.action) || typeof item.details !== 'string') throw new Error('Historique des sanctions incompatible avec ce module.');
    return { id: item.id, timestamp: item.timestamp, action: item.action, details: item.details };
  }) };
}
export function readDeletionStatus(value: unknown, playerId: number) {
  const data = row(value);
  if (data.user_id !== playerId || !['none', 'pending', 'completed', 'cancelled'].includes(String(data.deletion_status))) throw new Error('Statut RGPD incompatible avec ce compte.');
  if (data.deletion_status !== 'none' && (!text(data.request_id) || !integer(data.grace_period_ends))) throw new Error('Demande RGPD incomplète.');
  return { user_id: playerId, deletion_status: data.deletion_status as string, request_id: data.request_id as string | undefined, grace_period_ends: data.grace_period_ends as number | undefined };
}
