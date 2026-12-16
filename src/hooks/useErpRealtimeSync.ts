import { useEffect, useRef, useState } from 'react';
import { getMemberToken } from '../utils/memberAuth';

export interface ErpRealtimeEventClient {
  id: string;
  topic: string;
  actorName?: string;
  branchId?: string;
  summary: string;
  recordCode?: string;
  stateVersion?: number;
  timestamp: string;
}

export interface ErpRealtimeSyncState {
  connected: boolean;
  transport: 'ws' | 'sse' | 'offline';
  onlineUsers: Array<{ userId: string; userName: string; transport: 'ws' | 'sse' }>;
  events: ErpRealtimeEventClient[];
  lastEvent: ErpRealtimeEventClient | null;
}

export function useErpRealtimeSync(
  enabled: boolean,
  onRemoteStateChanged?: (event: ErpRealtimeEventClient) => void
): ErpRealtimeSyncState {
  const [connected, setConnected] = useState(false);
  const [transport, setTransport] = useState<'ws' | 'sse' | 'offline'>('offline');
  const [onlineUsers, setOnlineUsers] = useState<
    Array<{ userId: string; userName: string; transport: 'ws' | 'sse' }>
  >([]);
  const [events, setEvents] = useState<ErpRealtimeEventClient[]>([]);
  const [lastEvent, setLastEvent] = useState<ErpRealtimeEventClient | null>(null);
  const callbackRef = useRef(onRemoteStateChanged);
  callbackRef.current = onRemoteStateChanged;

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    const token = getMemberToken();
    if (!token) return;

    let disposed = false;
    let ws: WebSocket | null = null;
    let sse: EventSource | null = null;
    let reconnectTimer: number | null = null;
    let heartbeatTimer: number | null = null;
    let wsFailedCount = 0;

    const pushEvent = (evt: ErpRealtimeEventClient) => {
      setLastEvent(evt);
      setEvents((prev) => {
        if (prev.some((x) => x.id === evt.id)) return prev;
        return [evt, ...prev].slice(0, 30);
      });
      callbackRef.current?.(evt);
    };

    const connectSse = () => {
      if (disposed) return;
      try {
        const url = `/api/erp/realtime/stream?token=${encodeURIComponent(token)}`;
        sse = new EventSource(url);
        sse.addEventListener('connected', (ev: MessageEvent) => {
          setConnected(true);
          setTransport('sse');
          try {
            const parsed = JSON.parse(ev.data);
            if (Array.isArray(parsed.onlineUsers)) setOnlineUsers(parsed.onlineUsers);
            if (Array.isArray(parsed.recentEvents)) setEvents(parsed.recentEvents);
          } catch {
            // ignore
          }
        });
        sse.addEventListener('erp_event', (ev: MessageEvent) => {
          try {
            const parsed = JSON.parse(ev.data) as ErpRealtimeEventClient;
            pushEvent(parsed);
          } catch {
            // ignore
          }
        });
        sse.onerror = () => {
          setConnected(false);
          setTransport('offline');
        };
      } catch {
        setConnected(false);
        setTransport('offline');
      }
    };

    const connectWs = () => {
      if (disposed) return;
      try {
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${proto}//${window.location.host}/ws/erp-live?token=${encodeURIComponent(token)}`;
        ws = new WebSocket(wsUrl);

        ws.onopen = () => {
          wsFailedCount = 0;
          setConnected(true);
          setTransport('ws');
          heartbeatTimer = window.setInterval(() => {
            if (ws?.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'ping' }));
            }
          }, 25_000);
        };

        ws.onmessage = (ev) => {
          try {
            const msg = JSON.parse(String(ev.data || '{}'));
            if (msg.type === 'connected') {
              if (Array.isArray(msg.onlineUsers)) setOnlineUsers(msg.onlineUsers);
              if (Array.isArray(msg.recentEvents)) setEvents(msg.recentEvents);
            } else if (msg.type === 'erp:event' && msg.event) {
              pushEvent(msg.event as ErpRealtimeEventClient);
            }
          } catch {
            // ignore malformed payload
          }
        };

        ws.onclose = () => {
          if (heartbeatTimer) {
            window.clearInterval(heartbeatTimer);
            heartbeatTimer = null;
          }
          if (disposed) return;
          setConnected(false);
          wsFailedCount += 1;
          if (wsFailedCount >= 2) {
            connectSse();
          } else {
            setTransport('offline');
            reconnectTimer = window.setTimeout(connectWs, 3500);
          }
        };

        ws.onerror = () => {
          // handled in onclose
        };
      } catch {
        connectSse();
      }
    };

    connectWs();

    return () => {
      disposed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (heartbeatTimer) window.clearInterval(heartbeatTimer);
      try {
        ws?.close();
      } catch {
        // ignore
      }
      try {
        sse?.close();
      } catch {
        // ignore
      }
    };
  }, [enabled]);

  return { connected, transport, onlineUsers, events, lastEvent };
}
