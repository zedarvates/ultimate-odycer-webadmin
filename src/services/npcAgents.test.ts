import { describe, expect, it } from 'vitest';

import { createNpcAgentsService } from './npcAgentsCore';

describe('npcAgentsService', () => {
  it('requests and validates the authoritative PNJ detail', async () => {
    const requestedUrls: string[] = [];
    const service = createNpcAgentsService({
      get: async <T>(url: string) => {
        requestedUrls.push(url);
        return {
          data: {
            success: true,
            available: true,
            source: 'ecs_npc_components',
            llm_runtime_available: false,
            generation: 9,
            item: {
              entity_id: '18446744073709551615',
              template_id: 'probe-guard',
              name: 'Guard Ada',
              faction_id: 'city-watch',
              schedule: 'day-patrol',
            },
          } as T,
        };
      },
    });

    const detail = await service.get('18446744073709551615');

    expect(requestedUrls).toEqual(['/pnj/18446744073709551615']);
    expect(detail.item).toMatchObject({
      name: 'Guard Ada',
      faction_id: 'city-watch',
      schedule: 'day-patrol',
    });
  });

  it('requests the authoritative PNJ page with an exclusive cursor', async () => {
    const requestedUrls: string[] = [];
    const service = createNpcAgentsService({
      get: async <T>(url: string) => {
        requestedUrls.push(url);
        return {
          data: {
            success: true,
            available: true,
            source: 'ecs_npc_components',
            llm_runtime_available: false,
            generation: 8,
            total_count: 3,
            items: [
              { entity_id: '7', template_id: 'probe-guard', name: 'Guard Ada' },
              { entity_id: '18446744073709551615', template_id: 'probe-banker', name: 'Banker Lin' },
            ],
            has_more: true,
            next_after: '18446744073709551615',
          } as T,
        };
      },
    });

    const page = await service.list({
      limit: 2,
      after: '3',
      faction_id: 'city-watch',
      template_id: 'probe-guard',
    });

    expect(requestedUrls).toEqual([
      '/pnj/list?limit=2&after=3&faction_id=city-watch&template_id=probe-guard',
    ]);
    expect(page.items.map((item) => item.entity_id)).toEqual(['7', '18446744073709551615']);
    expect(page.items[0]).toMatchObject({ template_id: 'probe-guard', name: 'Guard Ada' });
    expect(page.next_after).toBe('18446744073709551615');
  });

  it('rejects empty and overlong authoritative PNJ filters before the request', async () => {
    const service = createNpcAgentsService({
      get: async () => {
        throw new Error('La requête ne doit pas partir');
      },
    });

    await expect(service.list({ limit: 50, faction_id: '' })).rejects.toThrow(
      'Filtre faction PNJ invalide',
    );
    await expect(service.list({ limit: 50, template_id: 'x'.repeat(65) })).rejects.toThrow(
      'Filtre template PNJ invalide',
    );
  });

  it('rejects an ECS item whose authoritative identity is missing', async () => {
    const service = createNpcAgentsService({
      get: async <T>() => ({
        data: {
          success: true,
          available: true,
          source: 'ecs_npc_components',
          llm_runtime_available: false,
          generation: 8,
          total_count: 1,
          items: [{ entity_id: 7 }],
          has_more: false,
          next_after: null,
        } as T,
      }),
    });

    await expect(service.list({ limit: 50 })).rejects.toThrow('Réponse PNJ non autoritaire');
  });

  it('rejects a numeric PNJ EntityId to prevent u64 precision loss', async () => {
    const service = createNpcAgentsService({
      get: async <T>() => ({
        data: {
          success: true,
          available: true,
          source: 'ecs_npc_components',
          llm_runtime_available: false,
          generation: 8,
          total_count: 1,
          items: [{ entity_id: 7, template_id: 'probe-guard', name: 'Guard Ada' }],
          has_more: false,
          next_after: null,
        } as T,
      }),
    });

    await expect(service.list({ limit: 50 })).rejects.toThrow('Réponse PNJ non autoritaire');
  });

  it('rejects a successful-looking payload from a non-authoritative source', async () => {
    const service = createNpcAgentsService({
      get: async <T>() => ({
        data: {
          success: true,
          available: true,
          source: 'demo_registry',
          items: [{ entity_id: 1 }],
        } as T,
      }),
    });

    await expect(service.list({ limit: 50 })).rejects.toThrow('Réponse PNJ non autoritaire');
  });

  it('rejects a detail whose authoritative schedule is missing', async () => {
    const service = createNpcAgentsService({
      get: async <T>() => ({
        data: {
          success: true,
          available: true,
          source: 'ecs_npc_components',
          llm_runtime_available: false,
          generation: 9,
          item: {
            entity_id: 7,
            template_id: 'probe-guard',
            name: 'Guard Ada',
            faction_id: 'city-watch',
          },
        } as T,
      }),
    });

    await expect(service.get('7')).rejects.toThrow('Détail PNJ non autoritaire');
  });
});
