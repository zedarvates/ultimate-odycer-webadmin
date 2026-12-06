// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useWebSocket } from './useWebSocket';

class FakeWebSocket {
  static OPEN = 1;
  static instances: FakeWebSocket[] = [];
  readyState = 0;
  sent: string[] = [];
  onopen: ((event: Event) => void) | null = null;
  onclose: ((event: CloseEvent) => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  readonly url: string;
  constructor(url: string) { this.url = url; FakeWebSocket.instances.push(this) }
  open() { this.readyState = FakeWebSocket.OPEN; this.onopen?.(new Event('open')) }
  send(value: string) { this.sent.push(value) }
  close() { this.readyState = 3; this.onclose?.(new CloseEvent('close')) }
}

const ticket = 'a'.repeat(64);
let fetchMock: ReturnType<typeof vi.fn>;
const flushTicket = async () => {
  await act(async () => {
    vi.advanceTimersByTime(0);
    await Promise.resolve();
    await Promise.resolve();
  });
};

beforeEach(() => {
  vi.useFakeTimers();
  FakeWebSocket.instances = [];
  sessionStorage.clear();
  localStorage.clear();
  sessionStorage.setItem('auth_token', 'staff-jwt-secret');
  fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ ticket, expires_in_ms: 30_000 }) });
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('WebSocket', FakeWebSocket);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  sessionStorage.clear();
  localStorage.clear();
});

describe('WebSocket ticket authentication', () => {
  it('keeps the JWT in the POST header and opens the socket with a one-use ticket', async () => {
    renderHook(() => useWebSocket({ topics: ['logs', 'logs'] }));
    await flushTicket();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(new URL(url, window.location.href).pathname).toBe('/api/ws-ticket');
    expect(init.method).toBe('POST');
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer staff-jwt-secret');
    expect(FakeWebSocket.instances).toHaveLength(1);
    const socket = FakeWebSocket.instances[0];
    expect(socket.url).toContain('ticket=' + ticket);
    expect(socket.url).toContain('topics=');
    expect(socket.url).not.toContain('staff-jwt-secret');
    act(() => socket.open());
    expect(socket.sent.map(value => JSON.parse(value))).toEqual([{ action: 'subscribe', topic: 'logs' }]);
  });

  it('does not open without an authenticated token', async () => {
    sessionStorage.clear();
    localStorage.clear();
    renderHook(() => useWebSocket());
    await flushTicket();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(FakeWebSocket.instances).toHaveLength(0);
  });

  it('stops retrying after a rejected ticket request', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 401, json: async () => ({ error: 'Unauthorized', code: 401 }) });
    renderHook(() => useWebSocket({ autoReconnect: true }));
    await flushTicket();
    await act(async () => { vi.advanceTimersByTime(60_000) });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(FakeWebSocket.instances).toHaveLength(0);
  });
});

