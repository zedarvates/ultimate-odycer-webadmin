export interface NpcAgentItem {
  entity_id: string;
  template_id: string;
  name: string;
}

export interface NpcAgentPage {
  success: true;
  available: true;
  source: 'ecs_npc_components';
  llm_runtime_available: false;
  generation: number;
  total_count: number;
  items: NpcAgentItem[];
  has_more: boolean;
  next_after: string | null;
}

export interface NpcAgentDetailItem extends NpcAgentItem {
  faction_id: string;
  schedule: string;
}

export interface NpcAgentDetail {
  success: true;
  available: true;
  source: 'ecs_npc_components';
  llm_runtime_available: false;
  generation: number;
  item: NpcAgentDetailItem;
}

export interface NpcAgentListParams {
  limit: number;
  after?: string;
  faction_id?: string;
  template_id?: string;
}
