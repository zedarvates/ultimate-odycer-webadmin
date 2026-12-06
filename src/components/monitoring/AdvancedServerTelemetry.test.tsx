import '@testing-library/jest-dom/vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import type { WebSocketMessage } from '../../hooks/useWebSocket';

const stream = vi.hoisted(() => ({ receive: undefined as undefined | ((m: WebSocketMessage) => void) }));
vi.mock('../../hooks/useWebSocket', () => ({ useWebSocket: ({ onMessage }: { onMessage: (m: WebSocketMessage) => void }) => {
  stream.receive = onMessage;
  return { isConnected: true };
} }));
vi.mock('../../services/api', () => ({ apiService: { getAdvancedTelemetrySection: () => Promise.resolve({}) } }));
vi.mock('../../config/serverConnection', () => ({ getServerConnection: () => 'fixture' }));
vi.mock('recharts', () => Object.fromEntries(
  ['CartesianGrid','Line','LineChart','ResponsiveContainer','Tooltip','XAxis','YAxis'].map(name => [name, () => null])));
import AdvancedServerTelemetry from './AdvancedServerTelemetry';

afterEach(() => { cleanup(); stream.receive = undefined; });

it('shows only measured totals from the game stream and retains a real zero', () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><AdvancedServerTelemetry /></QueryClientProvider>);
  const emit = (pressure: unknown) => {
    const now = Date.now();
    act(() => stream.receive?.({ type: 'metrics', timestamp: now, data: {
      server_status: { active_players: 0 }, performance: { fps: 1 },
      runtime_telemetry: { source: 'runtime_collectors', measured_at_ms: now, window_seconds: 1,
        world_input_pressure: pressure },
    } } as WebSocketMessage));
  };
  expect(screen.getByText('Compteurs de pression indisponibles sur ce flux.')).toBeInTheDocument();
  emit({ scope: 'process_lifetime', deferred_total: 8, resumed_total: 8, expired_total: 0,
    registration_refused_total: 1, peer_ip: '192.0.2.7' });
  expect(screen.getByTestId('advanced-ingress-deferred')).toHaveTextContent('8');
  expect(screen.getByTestId('advanced-ingress-resumed')).toHaveTextContent('8');
  expect(screen.getByTestId('advanced-ingress-expired')).toHaveTextContent('0');
  expect(screen.getByTestId('advanced-ingress-refused')).toHaveTextContent('1');
  expect(screen.queryByText('192.0.2.7')).not.toBeInTheDocument();
  emit({ scope: 'cluster', deferred_total: 8, resumed_total: 8, expired_total: 0, registration_refused_total: 1 });
  expect(screen.queryByTestId('advanced-ingress-expired')).not.toBeInTheDocument();
  expect(screen.getByText('Compteurs de pression indisponibles sur ce flux.')).toBeInTheDocument();
});
