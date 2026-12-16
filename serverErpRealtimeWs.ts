import type http from 'http';
import type express from 'express';
import { WebSocketServer, type WebSocket } from 'ws';

export interface ErpRealtimeEvent {
  id: string;
  topic:
    | 'erp:state_updated'
    | 'kds:ticket_updated'
    | 'pos:checkout'
    | 'bank:vietqr_matched'
    | 'carrier:status_updated'
    | 'stocktake:updated'
    | 'pod:signed'
    | 'alert:dispatched';
  actorName?: string;
  branchId?: string;
  summary: string;
  recordCode?: string;
  stateVersion?: number;
  timestamp: string;
}

interface RealtimeAuthPayload {
  sub: string;
  role: string;
  fullName?: string;
  email?: string;
}

export interface ErpRealtimeDeps {
  requireMemberSession: (
    req: express.Request,
    res: express.Response
  ) => { payload: RealtimeAuthPayload } | null;
  verifyAuthToken: (token: string) => RealtimeAuthPayload | null;
}

interface ConnectedWsClient {
  ws: WebSocket;
  userId: string;
  userName: string;
  role: string;
  connectedAt: string;
}

const wsClients = new Set<ConnectedWsClient>();
const sseClients = new Set<{
  res: express.Response;
  userId: string;
  userName: string;
}>();
const recentEvents: ErpRealtimeEvent[] = [];

export function getRealtimePresenceStats() {
  const uniqueUsers = new Map<string, { userId: string; userName: string; transport: 'ws' | 'sse' }>();
  wsClients.forEach((c) => {
    if (c.ws.readyState === 1) {
      uniqueUsers.set(c.userId, { userId: c.userId, userName: c.userName, transport: 'ws' });
    }
  });
  sseClients.forEach((c) => {
    if (!uniqueUsers.has(c.userId)) {
      uniqueUsers.set(c.userId, { userId: c.userId, userName: c.userName, transport: 'sse' });
    }
  });
  return {
    wsCount: wsClients.size,
    sseCount: sseClients.size,
    onlineUsers: Array.from(uniqueUsers.values()),
    recentEvents: recentEvents.slice(0, 25),
  };
}

export function broadcastErpRealtimeEvent(
  eventInput: Omit<ErpRealtimeEvent, 'id' | 'timestamp'>
): ErpRealtimeEvent {
  const event: ErpRealtimeEvent = {
    ...eventInput,
    id: `rt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
  };

  recentEvents.unshift(event);
  if (recentEvents.length > 60) recentEvents.length = 60;

  const wsPayload = JSON.stringify({ type: 'erp:event', event });
  wsClients.forEach((client) => {
    if (client.ws.readyState === 1) {
      try {
        client.ws.send(wsPayload);
      } catch {
        // Ignore transient write error
      }
    }
  });

  const ssePayload = `event: erp_event\ndata: ${JSON.stringify(event)}\n\n`;
  sseClients.forEach((client) => {
    try {
      client.res.write(ssePayload);
    } catch {
      sseClients.delete(client);
    }
  });

  return event;
}

export function registerErpRealtimeRoutes(app: express.Express, deps: ErpRealtimeDeps): void {
  app.get('/api/erp/realtime/presence', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    res.json({ ok: true, ...getRealtimePresenceStats() });
  });

  // Server-Sent Events (SSE) fallback stream for proxies that block WebSocket upgrades
  app.get('/api/erp/realtime/stream', (req, res) => {
    const authHeader = String(req.headers.authorization || '');
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const queryToken = String(req.query.token || '').trim();
    const payload = deps.verifyAuthToken(bearerToken || queryToken);
    if (!payload) {
      res.status(401).json({ error: 'Vui lòng đăng nhập để kết nối luồng thời gian thực.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const client = {
      res,
      userId: payload.sub,
      userName: payload.fullName || 'Thành viên NEXO',
    };
    sseClients.add(client);

    res.write(
      `event: connected\ndata: ${JSON.stringify({
        ok: true,
        transport: 'sse',
        ...getRealtimePresenceStats(),
      })}\n\n`
    );

    const heartbeat = setInterval(() => {
      try {
        res.write(`event: ping\ndata: ${JSON.stringify({ ts: Date.now() })}\n\n`);
      } catch {
        clearInterval(heartbeat);
        sseClients.delete(client);
      }
    }, 25_000);

    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(client);
    });
  });
}

export function attachErpRealtimeWebSocketServer(
  server: http.Server,
  deps: ErpRealtimeDeps
): void {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    const rawUrl = req.url || '';
    if (!rawUrl.startsWith('/ws/erp-live')) {
      return;
    }

    const parsed = new URL(rawUrl, 'http://localhost');
    const token = String(parsed.searchParams.get('token') || '').trim();
    const authPayload = token ? deps.verifyAuthToken(token) : null;
    if (!authPayload) {
      socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      const client: ConnectedWsClient = {
        ws,
        userId: authPayload.sub,
        userName: authPayload.fullName || 'Thành viên NEXO',
        role: authPayload.role || 'staff',
        connectedAt: new Date().toISOString(),
      };
      wsClients.add(client);

      try {
        ws.send(
          JSON.stringify({
            type: 'connected',
            transport: 'ws',
            ...getRealtimePresenceStats(),
          })
        );
      } catch {
        // ignore initial send error
      }

      ws.on('message', (raw) => {
        try {
          const msg = JSON.parse(String(raw || '{}'));
          if (msg.type === 'ping') {
            ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
          }
        } catch {
          // ignore malformed messages
        }
      });

      ws.on('close', () => {
        wsClients.delete(client);
      });

      ws.on('error', () => {
        wsClients.delete(client);
      });
    });
  });
}
