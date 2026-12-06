import type {
  NpcAgentDetail,
  NpcAgentListParams,
  NpcAgentPage,
} from '../types/npcAgents';

export interface NpcAgentsHttpClient {
  get<T>(url: string): Promise<{ data: T }>;
}

export function createNpcAgentsService(client: NpcAgentsHttpClient) {
  return {
    async get(entityId: string): Promise<NpcAgentDetail> {
      if (!isEntityId(entityId)) throw new Error('EntityId PNJ invalide');
      const response = await client.get<unknown>(`/pnj/${entityId}`);
      if (!isNpcAgentDetail(response.data)) throw new Error('Détail PNJ non autoritaire');
      return response.data;
    },

    async list(params: NpcAgentListParams): Promise<NpcAgentPage> {
      if (!Number.isInteger(params.limit) || params.limit < 1 || params.limit > 100) {
        throw new Error('Limite PNJ invalide');
      }
      if (params.after !== undefined && !isEntityId(params.after)) {
        throw new Error('Curseur PNJ invalide');
      }
      if (params.faction_id !== undefined && !isNpcFilter(params.faction_id)) {
        throw new Error('Filtre faction PNJ invalide');
      }
      if (params.template_id !== undefined && !isNpcFilter(params.template_id)) {
        throw new Error('Filtre template PNJ invalide');
      }
      const query = new URLSearchParams({ limit: String(params.limit) });
      if (params.after !== undefined) query.set('after', String(params.after));
      if (params.faction_id !== undefined) query.set('faction_id', params.faction_id);
      if (params.template_id !== undefined) query.set('template_id', params.template_id);
      const response = await client.get<unknown>(`/pnj/list?${query.toString()}`);
      if (!isNpcAgentPage(response.data)) throw new Error('Réponse PNJ non autoritaire');
      return response.data;
    },
  };
}

export type NpcAgentsService = ReturnType<typeof createNpcAgentsService>;

function isEntityId(value: unknown): value is string {
  if (typeof value !== 'string' || !/^(0|[1-9][0-9]*)$/.test(value)) return false;
  if (value.length < 20) return true;
  return value.length === 20 && value <= '18446744073709551615';
}

function isSafeCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isNpcFilter(value: unknown): value is string {
  return isBoundedIdentity(value, 64);
}

function isBoundedIdentity(value: unknown, maxBytes: number): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    new TextEncoder().encode(value).length <= maxBytes
  );
}

function isBoundedText(value: unknown, maxBytes: number): value is string {
  return typeof value === 'string' && new TextEncoder().encode(value).length <= maxBytes;
}

function isNpcAgentItem(value: unknown): boolean {
  return (
    !!value &&
    typeof value === 'object' &&
    isEntityId((value as Record<string, unknown>).entity_id) &&
    isBoundedIdentity((value as Record<string, unknown>).template_id, 64) &&
    isBoundedIdentity((value as Record<string, unknown>).name, 128)
  );
}

function isNpcAgentPage(value: unknown): value is NpcAgentPage {
  if (!value || typeof value !== 'object') return false;
  const page = value as Record<string, unknown>;
  return (
    page.success === true &&
    page.available === true &&
    page.source === 'ecs_npc_components' &&
    page.llm_runtime_available === false &&
    isSafeCount(page.generation) &&
    isSafeCount(page.total_count) &&
    Array.isArray(page.items) &&
    page.items.every(isNpcAgentItem) &&
    typeof page.has_more === 'boolean' &&
    (page.next_after === null || isEntityId(page.next_after))
  );
}

function isNpcAgentDetail(value: unknown): value is NpcAgentDetail {
  if (!value || typeof value !== 'object') return false;
  const detail = value as Record<string, unknown>;
  if (
    detail.success !== true ||
    detail.available !== true ||
    detail.source !== 'ecs_npc_components' ||
    detail.llm_runtime_available !== false ||
    !isSafeCount(detail.generation) ||
    !isNpcAgentItem(detail.item)
  ) {
    return false;
  }
  const item = detail.item as Record<string, unknown>;
  return isBoundedText(item.faction_id, 64) && isBoundedText(item.schedule, 128);
}
