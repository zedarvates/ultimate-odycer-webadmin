import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';

import {
  applyNpcRealtimeMessage,
  extractNewerNpcGeneration,
} from './useNpcAgentsRealtime';

describe('extractNewerNpcGeneration', () => {
  it('accepts a newer authoritative PNJ generation from the server envelope', () => {
    expect(
      extractNewerNpcGeneration(
        {
          type: 'pnj',
          payload: {
            available: true,
            source: 'ecs_npc_components',
            llm_runtime_available: false,
            generation: 5,
          },
          timestamp: 1234,
        },
        4,
      ),
    ).toBe(5);
  });

  it('ignores stale, unavailable and non-authoritative PNJ events', () => {
    expect(
      extractNewerNpcGeneration(
        {
          type: 'pnj',
          payload: {
            available: true,
            source: 'ecs_npc_components',
            generation: 4,
          },
        },
        4,
      ),
    ).toBeNull();
    expect(
      extractNewerNpcGeneration(
        { type: 'pnj', payload: { available: false, generation: 6 } },
        4,
      ),
    ).toBeNull();
    expect(
      extractNewerNpcGeneration(
        {
          type: 'pnj',
          payload: { available: true, source: 'demo_registry', generation: 6 },
        },
        4,
      ),
    ).toBeNull();
  });
});

describe('applyNpcRealtimeMessage', () => {
  it('invalidates both list and detail caches for a newer ECS generation', () => {
    const queryClient = new QueryClient();
    const listKey = ['npc-agents', 50, null] as const;
    const detailKey = ['npc-agent-detail', 7] as const;
    queryClient.setQueryData(listKey, { generation: 4 });
    queryClient.setQueryData(detailKey, { generation: 4 });

    const generation = applyNpcRealtimeMessage(
      queryClient,
      {
        type: 'pnj',
        payload: {
          available: true,
          source: 'ecs_npc_components',
          llm_runtime_available: false,
          generation: 5,
        },
      },
      4,
    );

    expect(generation).toBe(5);
    expect(queryClient.getQueryState(listKey)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(detailKey)?.isInvalidated).toBe(true);
  });
});
