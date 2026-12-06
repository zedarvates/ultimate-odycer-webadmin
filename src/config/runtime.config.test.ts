import { afterEach, describe, expect, it, vi } from 'vitest'
afterEach(() => { vi.unstubAllEnvs(); vi.resetModules() })
describe('WebSocket endpoint follows the deployed installation', () => {
  it.each(['http://127.0.0.1:39261', 'https://admin.example.test:9443'])('keeps the actual host, port and scheme for %s', async origin => {
    vi.stubEnv('VITE_WS_URL', '')
    vi.stubGlobal('window', { location: new URL(origin) })
    try {
      const { WEB_SOCKET_URL } = await import('./runtime.config')
      expect(WEB_SOCKET_URL).toBe(origin.replace(/^http/, 'ws') + '/ws')
    } finally { vi.unstubAllGlobals() }
  })
  it('retains an explicit deployment override', async () => {
    vi.stubEnv('VITE_WS_URL', 'wss://monitor.example.test/socket/')
    expect((await import('./runtime.config')).WEB_SOCKET_URL).toBe('wss://monitor.example.test/socket')
  })
})
