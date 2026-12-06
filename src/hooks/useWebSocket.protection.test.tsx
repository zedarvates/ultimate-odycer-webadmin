import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useWebSocket } from './useWebSocket'
import { FakeWebSocket } from '../test/fakeWebSocket'

const ticket = 'a'.repeat(64)
let fetchMock: ReturnType<typeof vi.fn>
const flushTicketExchange = async () => {
  await act(async () => {
    vi.advanceTimersByTime(0)
    await Promise.resolve()
    await Promise.resolve()
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  FakeWebSocket.instances = []
  sessionStorage.clear()
  localStorage.clear()
  sessionStorage.setItem('auth_token', 'staff-jwt-secret')
  fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ ticket, expires_in_ms: 30_000 }) })
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('WebSocket', FakeWebSocket)
})
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); sessionStorage.clear(); localStorage.clear() })
describe('native WebSocket subscriptions and lifetime', () => {
  it('exchanges the bearer token for a URL ticket, never places the JWT in the URL, and subscribes once', async () => {
    const messages: unknown[] = []
    renderHook(() => useWebSocket({ ...{ topics: ['logs', 'logs'] }, onMessage: message => messages.push(message) }))
    await flushTicketExchange()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [ticketUrl, ticketInit] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(new URL(ticketUrl, window.location.href).pathname).toBe('/api/ws-ticket')
    expect(ticketInit.method).toBe('POST')
    expect(new Headers(ticketInit.headers).get('Authorization')).toBe('Bearer staff-jwt-secret')
    const socket = FakeWebSocket.instances[0]
    expect(socket.url).toContain(`ticket=${ticket}`)
    expect(socket.url).toContain('topics=')
    expect(socket.url).not.toContain('staff-jwt-secret')
    act(() => socket.open())
    expect(socket.sent.map(value => JSON.parse(value))).toEqual([{ action: 'subscribe', topic: 'logs' }])
    act(() => socket.emit({ type: 'logs', payload: { level: 'warn', message: 'Native log' }, timestamp: 1791676800000 }))
    expect(messages).toEqual([{ type: 'logs', data: { level: 'warn', message: 'Native log' }, timestamp: 1791676800000 }])
  })

  it('does not reconnect after unmount or a late close callback', async () => {
    const { unmount } = renderHook(() => useWebSocket())
    await flushTicketExchange()
    const socket = FakeWebSocket.instances[0]
    const lateClose = socket.onclose
    unmount()
    act(() => lateClose?.(new CloseEvent('close')))
    await act(async () => { vi.advanceTimersByTime(60_000) })
    expect(FakeWebSocket.instances).toHaveLength(1)
  })

  it('keeps an explicit disconnect closed until an explicit reconnect', async () => {
    const { result } = renderHook(() => useWebSocket())
    await flushTicketExchange()
    act(() => FakeWebSocket.instances[0].open())
    act(() => result.current.disconnect())
    await act(async () => { vi.advanceTimersByTime(60_000) })
    expect(FakeWebSocket.instances).toHaveLength(1)
    await act(async () => { result.current.reconnect(); await Promise.resolve(); await Promise.resolve() })
    expect(FakeWebSocket.instances).toHaveLength(2)
  })

  it('does not open a socket without an authenticated staff token', async () => {
    sessionStorage.clear()
    localStorage.clear()
    renderHook(() => useWebSocket())
    await flushTicketExchange()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(FakeWebSocket.instances).toHaveLength(0)
  })

  it('stops automatic retries when the ticket endpoint rejects the token', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 401, json: async () => ({ error: 'Unauthorized', code: 401 }) })
    renderHook(() => useWebSocket({ autoReconnect: true }))
    await flushTicketExchange()
    await act(async () => { vi.advanceTimersByTime(60_000) })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(FakeWebSocket.instances).toHaveLength(0)
  })
})
