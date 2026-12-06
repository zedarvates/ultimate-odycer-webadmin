import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { NpcAgentsService } from '../../services/npcAgents';
import NpcAiStudio from './NpcAiStudio';

function renderStudio(service: NpcAgentsService) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <NpcAiStudio service={service} />
    </QueryClientProvider>,
  );
}

describe('NpcAiStudio', () => {
  it('shows the NPC runtime as unavailable when the authoritative request fails', async () => {
    const service: NpcAgentsService = {
      list: vi.fn().mockRejectedValue(new Error('Runtime indisponible')),
      get: vi.fn().mockRejectedValue(new Error('Détail indisponible')),
    };

    renderStudio(service);

    expect(await screen.findByRole('alert')).toHaveTextContent('Runtime PNJ indisponible');
    expect(screen.queryByRole('button', { name: /save lore/i })).not.toBeInTheDocument();
  });

  it('renders authoritative EntityIds and advances with the server cursor', async () => {
    const list = vi.fn().mockImplementation(async ({ after }: { after?: string }) =>
      after === '7'
        ? {
            success: true,
            available: true,
            source: 'ecs_npc_components' as const,
            llm_runtime_available: false as const,
            generation: 4,
            total_count: 3,
            items: [{ entity_id: '9', template_id: 'probe-banker', name: 'Banker Lin' }],
            has_more: false,
            next_after: null,
          }
        : {
            success: true,
            available: true,
            source: 'ecs_npc_components' as const,
            llm_runtime_available: false as const,
            generation: 4,
            total_count: 3,
            items: [
              { entity_id: '3', template_id: 'probe-guard', name: 'Guard Ada' },
              { entity_id: '7', template_id: 'probe-merchant', name: 'Merchant Ivo' },
            ],
            has_more: true,
            next_after: '7',
          },
    );

    renderStudio({ list, get: vi.fn().mockRejectedValue(new Error('Détail indisponible')) });

    expect(await screen.findByText('Guard Ada')).toBeInTheDocument();
    expect(screen.getByText('probe-guard')).toBeInTheDocument();
    expect(screen.getByText('EntityId 3')).toBeInTheDocument();
    expect(screen.getByText('3 entités ECS')).toBeInTheDocument();
    expect(screen.queryByText(/modèle/i)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Page suivante' }));

    expect(await screen.findByText('Banker Lin')).toBeInTheDocument();
    expect(list).toHaveBeenLastCalledWith({ limit: 50, after: '7' });
  });

  it('applies exact filters, keeps them during pagination and resets to the first page', async () => {
    const list = vi.fn().mockImplementation(async ({ faction_id }: { faction_id?: string }) =>
      faction_id
        ? {
            success: true,
            available: true,
            source: 'ecs_npc_components' as const,
            llm_runtime_available: false as const,
            generation: 4,
            total_count: 1,
            items: [{ entity_id: '7', template_id: 'probe-guard', name: 'Guard Ada' }],
            has_more: true,
            next_after: '7',
          }
        : {
            success: true,
            available: true,
            source: 'ecs_npc_components' as const,
            llm_runtime_available: false as const,
            generation: 4,
            total_count: 2,
            items: [{ entity_id: '3', template_id: 'probe-scout', name: 'Scout Nia' }],
            has_more: true,
            next_after: '3',
          },
    );

    renderStudio({ list, get: vi.fn().mockRejectedValue(new Error('Détail indisponible')) });
    await screen.findByText('Scout Nia');

    await userEvent.type(screen.getByRole('textbox', { name: 'Faction PNJ' }), ' city-watch ');
    await userEvent.type(screen.getByRole('textbox', { name: 'Template PNJ' }), ' probe-guard ');
    await userEvent.click(screen.getByRole('button', { name: 'Appliquer les filtres' }));

    expect(await screen.findByText('Guard Ada')).toBeInTheDocument();
    expect(list).toHaveBeenLastCalledWith({
      limit: 50,
      faction_id: 'city-watch',
      template_id: 'probe-guard',
    });

    await userEvent.click(screen.getByRole('button', { name: 'Page suivante' }));
    expect(list).toHaveBeenLastCalledWith({
      limit: 50,
      after: '7',
      faction_id: 'city-watch',
      template_id: 'probe-guard',
    });

    await userEvent.click(screen.getByRole('button', { name: 'Réinitialiser les filtres' }));
    expect(await screen.findByText('Scout Nia')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Faction PNJ' })).toHaveValue('');
    expect(screen.getByRole('textbox', { name: 'Template PNJ' })).toHaveValue('');

    await userEvent.click(screen.getByRole('button', { name: 'Page suivante' }));
    expect(list).toHaveBeenLastCalledWith({ limit: 50, after: '3' });
  });

  it('opens a read-only authoritative detail panel for the selected PNJ', async () => {
    const list = vi.fn().mockResolvedValue({
      success: true,
      available: true,
      source: 'ecs_npc_components' as const,
      llm_runtime_available: false as const,
      generation: 9,
      total_count: 1,
      items: [{ entity_id: '7', template_id: 'probe-guard', name: 'Guard Ada' }],
      has_more: false,
      next_after: null,
    });
    const get = vi.fn().mockResolvedValue({
      success: true,
      available: true,
      source: 'ecs_npc_components' as const,
      llm_runtime_available: false as const,
      generation: 9,
      item: {
        entity_id: '7',
        template_id: 'probe-guard',
        name: 'Guard Ada',
        faction_id: 'city-watch',
        schedule: 'day-patrol',
      },
    });

    renderStudio({ list, get });
    await userEvent.click(await screen.findByRole('button', { name: /Guard Ada/i }));

    expect(await screen.findByRole('region', { name: 'Détail PNJ Guard Ada' })).toBeInTheDocument();
    expect(screen.getByText('Faction : city-watch')).toBeInTheDocument();
    expect(screen.getByText('Planning : day-patrol')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /modifier|sauvegarder/i })).not.toBeInTheDocument();
    expect(get).toHaveBeenCalledWith('7');
  });

});
