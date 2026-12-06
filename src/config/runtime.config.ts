function normalizeBaseUrl(value: string | undefined, fallback: string): string {
  const normalized = (value?.trim() || fallback).replace(/\/+$/, '');
  return normalized || '/';
}

function defaultWebSocketUrl(): string {
  if (typeof window === 'undefined') return 'ws://localhost:8082/ws';

  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

export const API_BASE_URL = normalizeBaseUrl(import.meta.env.VITE_API_URL, '/api');
export const PRIVATE_PILOT = import.meta.env.VITE_PRIVATE_PILOT === 'true';

export const BACKEND_BASE_URL = normalizeBaseUrl(
  import.meta.env.VITE_BACKEND_URL,
  API_BASE_URL,
);

export const WEB_SOCKET_URL = normalizeBaseUrl(
  import.meta.env.VITE_WS_URL,
  defaultWebSocketUrl(),
);
