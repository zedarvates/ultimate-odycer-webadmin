import { serverWebSocketUrl } from '../config/serverConnection';
import { useCallback, useEffect, useRef, useState } from 'react';
import { API_CONFIG, WS_CONFIG } from '../config/api.config';
import { getServerConnection } from '../config/serverConnection';
import { normalizeWebSocketMessage, subscriptionMessages } from '../services/websocketProtocol';
import type { WebSocketMessage } from '../services/websocketProtocol';
export type { WebSocketMessage } from '../services/websocketProtocol';

const previewWebSocketDisabled = import.meta.env.DEV && import.meta.env.VITE_ENABLE_MOCK_API === 'true';

export interface WebSocketTicketResponse {
  ticket: string;
  expires_in_ms: number;
}

export class WebSocketTicketError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
    this.name = 'WebSocketTicketError';
  }
}

const parseWebSocketTicket = (value: unknown): WebSocketTicketResponse => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid WebSocket ticket response');
  const record = value as Record<string, unknown>;
  if (typeof record.ticket !== 'string' || !/^[a-f0-9]{64}$/.test(record.ticket)) {
    throw new Error('Invalid WebSocket ticket');
  }
  if (typeof record.expires_in_ms !== 'number' || !Number.isFinite(record.expires_in_ms) || record.expires_in_ms <= 0 || record.expires_in_ms > 60_000) {
    throw new Error('Invalid WebSocket ticket lifetime');
  }
  return { ticket: record.ticket, expires_in_ms: record.expires_in_ms };
};

export const requestWebSocketTicket = async (token: string, signal?: AbortSignal): Promise<WebSocketTicketResponse> => {
  const base = API_CONFIG.BASE_URL.replace(/\/+$/, '');
  const response = await fetch(`${base}/ws-ticket`, {
    method: 'POST',
    headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
    cache: 'no-store',
    credentials: 'same-origin',
    signal,
  });
  if (!response.ok) throw new WebSocketTicketError(`WebSocket ticket request failed with status ${response.status}`, response.status);
  return parseWebSocketTicket(await response.json());
};

export const buildWebSocketUrl = (topics: readonly string[], ticket: string): string => {
  const address = new URL(WS_CONFIG.URL, window.location.href);
  if (address.protocol === 'http:') address.protocol = 'ws:';
  if (address.protocol === 'https:') address.protocol = 'wss:';
  if (topics.length) address.searchParams.set('topics', JSON.stringify([...new Set(topics)].filter(Boolean)));
  address.searchParams.set('ticket', ticket);
  return import.meta.env.VITE_WS_URL?.trim() ? address.toString() : serverWebSocketUrl(address.toString());
};

const isAbortError = (error: unknown): boolean => error instanceof DOMException && error.name === 'AbortError';

interface UseWebSocketOptions {
  topics?: readonly string[];
  onMessage?: (message: WebSocketMessage) => void;
  onConnect?: () => void;
  onDisconnect?: () => void;
  onError?: (error: Event) => void;
  autoReconnect?: boolean;
}

export const useWebSocket = (options: UseWebSocketOptions = {}) => {
  const optionsRef = useRef(options);
  useEffect(() => { optionsRef.current = options }, [options]);
  const [isConnected, setIsConnected] = useState(false);
  const mountedRef = useRef(false);
  const allowedRef = useRef(false);
  const authBlockedRef = useRef(false);
  const wsRef = useRef<WebSocket | null>(null);
  const ticketAbortRef = useRef<AbortController | null>(null);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const bridgeTickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const connectRef = useRef<() => void>(() => undefined);

  const clearBridge = useCallback(() => {
    if (bridgeTickRef.current) clearInterval(bridgeTickRef.current);
    bridgeTickRef.current = null;
  }, []);

  const closeSocket = useCallback(() => {
    ticketAbortRef.current?.abort();
    ticketAbortRef.current = null;
    if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
    reconnectTimeoutRef.current = null;
    clearBridge();
    const socket = wsRef.current;
    wsRef.current = null;
    if (socket) {
      socket.onopen = socket.onclose = socket.onerror = socket.onmessage = null;
      socket.close();
    }
  }, [clearBridge]);

  const scheduleReconnect = useCallback(() => {
    if (!mountedRef.current || !allowedRef.current || authBlockedRef.current || reconnectTimeoutRef.current !== null) return;
    if (!(optionsRef.current.autoReconnect ?? true) || reconnectAttemptsRef.current >= WS_CONFIG.MAX_RECONNECT_ATTEMPTS) return;
    reconnectAttemptsRef.current++;
    reconnectTimeoutRef.current = setTimeout(() => {
      reconnectTimeoutRef.current = null;
      connectRef.current();
    }, WS_CONFIG.RECONNECT_INTERVAL);
  }, []);

  const connect = useCallback(() => {
    if (previewWebSocketDisabled || !mountedRef.current || !allowedRef.current) return;
    closeSocket();
    setIsConnected(false);
    const token = sessionStorage.getItem('auth_token') || localStorage.getItem('auth_token');
    if (!token) {
      authBlockedRef.current = true;
      console.warn('WebSocket requires an authenticated staff session');
      return;
    }
    authBlockedRef.current = false;
    const controller = new AbortController();
    ticketAbortRef.current = controller;

    void requestWebSocketTicket(token, controller.signal).then(ticket => {
      if (!mountedRef.current || !allowedRef.current || ticketAbortRef.current !== controller) return;
      ticketAbortRef.current = null;
      try {
        const socket = new WebSocket(buildWebSocketUrl(optionsRef.current.topics ?? [], ticket.ticket));
        wsRef.current = socket;
        const ownsConnection = () => mountedRef.current && allowedRef.current && wsRef.current === socket;

        socket.onopen = () => {
          if (!ownsConnection()) return;
          console.log('WebSocket connected');
          setIsConnected(true);
          reconnectAttemptsRef.current = 0;
          for (const message of subscriptionMessages(optionsRef.current.topics ?? [])) socket.send(JSON.stringify(message));
          optionsRef.current.onConnect?.();
          if (import.meta.env.VITE_OUTBOUND_BRIDGE === 'true' && getServerConnection().mode === 'relay') {
            clearBridge();
            bridgeTickRef.current = setInterval(() => {
              if (socket.readyState === WebSocket.OPEN) socket.send('{"type":"__webadmin_bridge_tick_v1"}');
            }, 1000);
          }
        };
        socket.onmessage = event => {
          if (!ownsConnection()) return;
          try {
            const message = normalizeWebSocketMessage(JSON.parse(event.data));
            if (message) optionsRef.current.onMessage?.(message);
          } catch (error) {
            console.error('Failed to parse WebSocket message:', error);
          }
        };
        socket.onerror = error => {
          if (!ownsConnection()) return;
          console.error('WebSocket error:', error);
          setIsConnected(false);
          optionsRef.current.onError?.(error);
        };
        socket.onclose = () => {
          if (!ownsConnection()) return;
          wsRef.current = null;
          clearBridge();
          console.log('WebSocket disconnected');
          setIsConnected(false);
          optionsRef.current.onDisconnect?.();
          scheduleReconnect();
        };
      } catch (error) {
        console.error('Failed to create WebSocket connection:', error);
        setIsConnected(false);
        scheduleReconnect();
      }
    }).catch(error => {
      if (controller.signal.aborted || isAbortError(error) || !mountedRef.current || ticketAbortRef.current !== controller) return;
      ticketAbortRef.current = null;
      if (error instanceof WebSocketTicketError && (error.status === 401 || error.status === 403)) {
        authBlockedRef.current = true;
        console.error('WebSocket authentication rejected:', error.status);
        setIsConnected(false);
        return;
      }
      console.error('Failed to obtain WebSocket ticket:', error);
      setIsConnected(false);
      scheduleReconnect();
    });
  }, [clearBridge, closeSocket, scheduleReconnect]);

  useEffect(() => { connectRef.current = connect }, [connect]);

  const disconnect = useCallback(() => {
    allowedRef.current = false;
    authBlockedRef.current = true;
    closeSocket();
    setIsConnected(false);
  }, [closeSocket]);

  const reconnect = useCallback(() => {
    allowedRef.current = true;
    authBlockedRef.current = false;
    reconnectAttemptsRef.current = 0;
    connect();
  }, [connect]);

  const send = useCallback((message: unknown) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(message));
    } else {
      console.warn('WebSocket is not connected');
    }
  }, []);

  useEffect(() => {
    if (previewWebSocketDisabled) return closeSocket;
    mountedRef.current = true;
    allowedRef.current = true;
    const initialConnect = setTimeout(connect, 0);
    return () => {
      mountedRef.current = false;
      allowedRef.current = false;
      clearTimeout(initialConnect);
      closeSocket();
    };
  }, [closeSocket, connect]);

  return { send, disconnect, reconnect, isConnected };
};

