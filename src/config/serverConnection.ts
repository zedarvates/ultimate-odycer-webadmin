export interface ServerConnection { host: string; port: number; protocol: 'http' | 'https'; mode: 'relay' | 'internet'; }
const key = 'webadmin.server.connection.v1';
const fallback: ServerConnection = { host: '127.0.0.1', port: 8082, protocol: 'http', mode: 'relay' };
export function getServerConnection(): ServerConnection {
  try {
    const raw = sessionStorage.getItem(key) || localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed.host === 'string' && Number.isInteger(parsed.port) && parsed.port > 0 && parsed.port <= 65535 && ['http', 'https'].includes(parsed.protocol) && ['relay', 'internet'].includes(parsed.mode)) {
        // Snapshot per tab: another tab never silently changes its token's destination.
        if (!sessionStorage.getItem(key)) sessionStorage.setItem(key, raw);
        return parsed;
      }
    }
  } catch { /* Unreadable device preference falls back to the existing local target. */ }
  try { sessionStorage.setItem(key, JSON.stringify(fallback)); } catch {}
  return { ...fallback };
}
export function serverHeaders(): Record<string, string> {
  return { 'X-WebAdmin-Target': encodeURIComponent(JSON.stringify(getServerConnection())) };
}
export function saveServerConnection(connection: ServerConnection) {
  sessionStorage.setItem(key, JSON.stringify(connection)); localStorage.setItem(key, JSON.stringify(connection));
  for (const name of ['auth_token', 'refresh_token', 'user', 'auth_user']) { sessionStorage.removeItem(name); localStorage.removeItem(name); }
}
export function serverWebSocketUrl(base: string): string {
  const url = new URL(base); url.searchParams.set('server', JSON.stringify(getServerConnection())); return url.toString();
}
export function serverResourceUrl(resource: string): string {
  if (!resource.startsWith('/editors/') && !resource.startsWith('/dashboard/')) return resource;
  return '/__server/' + encodeURIComponent(JSON.stringify(getServerConnection())) + resource;
}
export function serverFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const url = new URL(input instanceof Request ? input.url : String(input), window.location.origin);
  if (url.origin === window.location.origin && /^(\/api(?:\/|$)|\/admin\/|\/gdpr\/)/.test(url.pathname)) {
    if (!url.pathname.startsWith('/api')) url.pathname = '/api' + url.pathname;
    const headers = new Headers(input instanceof Request ? input.headers : undefined);
    new Headers(init.headers).forEach((value, name) => headers.set(name, value));
    for (const [name, value] of Object.entries(serverHeaders())) headers.set(name, value);
    const token = sessionStorage.getItem('auth_token');
    if (token && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${token}`);
    return fetch(input instanceof Request ? new Request(url, input) : url, { ...init, headers });
  }
  return fetch(input, init);
}
