import {
  createNpcAgentsService,
  type NpcAgentsHttpClient,
  type NpcAgentsService,
} from './npcAgentsCore';

export { createNpcAgentsService } from './npcAgentsCore';
export type { NpcAgentsService } from './npcAgentsCore';

const lazyApiClient: NpcAgentsHttpClient = {
  async get<T>(url: string) {
    const { default: apiService } = await import('./api');
    return apiService.get<T>(url);
  },
};

export const npcAgentsService: NpcAgentsService = createNpcAgentsService(lazyApiClient);
