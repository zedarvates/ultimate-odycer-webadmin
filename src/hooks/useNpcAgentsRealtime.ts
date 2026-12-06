import { useCallback, useEffect, useRef } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';

import type { NpcAgentDetail, NpcAgentPage } from '../types/npcAgents';
import { useWebSocket } from './useWebSocket';

export function extractNewerNpcGeneration(
  message: unknown,
  currentGeneration: number,
): number | null {
  if (!message || typeof message !== 'object') return null;
  const envelope = message as Record<string, unknown>;
  if (envelope.type !== 'pnj' || !envelope.payload || typeof envelope.payload !== 'object') {
    return null;
  }
  const payload = envelope.payload as Record<string, unknown>;
  const generation = payload.generation;
  if (
    payload.available !== true ||
    payload.source !== 'ecs_npc_components' ||
    payload.llm_runtime_available !== false ||
    typeof generation !== 'number' ||
    !Number.isSafeInteger(generation) ||
    generation <= currentGeneration
  ) {
    return null;
  }
  return generation;
}

export function applyNpcRealtimeMessage(
  queryClient: QueryClient,
  message: unknown,
  currentGeneration: number,
): number | null {
  const generation = extractNewerNpcGeneration(message, currentGeneration);
  if (generation === null) return null;
  void queryClient.invalidateQueries({ queryKey: ['npc-agents'] });
  void queryClient.invalidateQueries({ queryKey: ['npc-agent-detail'] });
  return generation;
}

export function useNpcAgentsRealtime(): boolean {
  const queryClient = useQueryClient();
  const latestGeneration = useRef(0);

  const onMessage = useCallback(
    (message: unknown) => {
      let currentGeneration = latestGeneration.current;
      for (const [, page] of queryClient.getQueriesData<NpcAgentPage>({
        queryKey: ['npc-agents'],
      })) {
        if (page) currentGeneration = Math.max(currentGeneration, page.generation);
      }
      for (const [, detail] of queryClient.getQueriesData<NpcAgentDetail>({
        queryKey: ['npc-agent-detail'],
      })) {
        if (detail) currentGeneration = Math.max(currentGeneration, detail.generation);
      }

      const generation = applyNpcRealtimeMessage(queryClient, message, currentGeneration);
      if (generation === null) return;
      latestGeneration.current = generation;
    },
    [queryClient],
  );

  const { isConnected, send } = useWebSocket({ onMessage });
  useEffect(() => {
    if (!isConnected) return;
    send({ action: 'subscribe', topic: 'pnj' });
  }, [isConnected, send]);

  return isConnected;
}
