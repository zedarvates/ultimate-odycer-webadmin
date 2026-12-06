import { useQuery } from '@tanstack/react-query';

import {
  npcAgentsService,
  type NpcAgentsService,
} from '../services/npcAgents';
import type { NpcAgentListParams } from '../types/npcAgents';

export function useNpcAgentsPage(
  params: NpcAgentListParams,
  service: NpcAgentsService = npcAgentsService,
) {
  return useQuery({
    queryKey: [
      'npc-agents',
      params.limit,
      params.after ?? null,
      params.faction_id ?? null,
      params.template_id ?? null,
    ],
    queryFn: () => service.list(params),
    staleTime: 1_000,
  });
}

export function useNpcAgentDetail(
  entityId: string | null,
  service: NpcAgentsService = npcAgentsService,
) {
  return useQuery({
    queryKey: ['npc-agent-detail', entityId],
    queryFn: () => service.get(entityId as string),
    enabled: entityId !== null,
    staleTime: 1_000,
  });
}
