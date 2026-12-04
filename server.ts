import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import type { PlayerSymbol } from './src/game/rules.ts';
import {
  normalizeRoomCode,
  RoomManager,
  toPublicRoomSnapshot,
} from './src/server/rooms.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

interface ClientMeta {
  ws: WebSocket;
  playerId: string | null;
  roomCode: string | null;
}

type ClientInboundMessage =
  | { type: 'room:create'; playerId: string; name: string }
  | { type: 'room:join'; code: string; playerId: string; name: string }
  | { type: 'room:move'; code: string; playerId: string; cellIndex: number }
  | { type: 'room:rematch'; code: string; playerId: string }
  | { type: 'room:leave'; code: string; playerId: string }
  | { type: 'ping' };

async function startServer() {
  const app = express();
  app.use(express.json());

  const roomManager = new RoomManager();
  const roomSockets = new Map<string, Set<ClientMeta>>();

  const sendJson = (ws: WebSocket, payload: unknown) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  };

  const broadcastRoom = (code: string) => {
    const normalized = normalizeRoomCode(code);
    const room = roomManager.getRoom(normalized);
    const sockets = roomSockets.get(normalized);
    if (!room || !sockets) return;
    const snapshot = toPublicRoomSnapshot(room);
    for (const client of sockets) {
      sendJson(client.ws, { type: 'room:state', room: snapshot });
    }
  };

  const attachClientToRoom = (meta: ClientMeta, code: string, playerId: string) => {
    const normalized = normalizeRoomCode(code);
    if (meta.roomCode && meta.roomCode !== normalized) {
      const oldSet = roomSockets.get(meta.roomCode);
      oldSet?.delete(meta);
      if (oldSet && oldSet.size === 0) roomSockets.delete(meta.roomCode);
    }
    meta.roomCode = normalized;
    meta.playerId = playerId;
    let set = roomSockets.get(normalized);
    if (!set) {
      set = new Set();
      roomSockets.set(normalized, set);
    }
    set.add(meta);
  };

  // Health & room lookup endpoints
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: roomManager.getRoomCount() });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const room = roomManager.getRoom(req.params.code);
    if (!room) {
      res.status(404).json({ exists: false });
      return;
    }
    res.json({
      exists: true,
      code: room.code,
      full: Boolean(room.players.X && room.players.O),
    });
  });

  // Mount Vite middleware in development, or static dist in production
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const meta: ClientMeta = { ws, playerId: null, roomCode: null };

    ws.on('message', (raw) => {
      let msg: ClientInboundMessage;
      try {
        msg = JSON.parse(String(raw)) as ClientInboundMessage;
      } catch {
        sendJson(ws, { type: 'room:error', message: 'Mensaje inválido.' });
        return;
      }

      if (msg.type === 'ping') {
        sendJson(ws, { type: 'pong' });
        return;
      }

      if (msg.type === 'room:create') {
        if (!msg.playerId || typeof msg.playerId !== 'string') {
          sendJson(ws, { type: 'room:error', message: 'Identificador de jugador inválido.' });
          return;
        }
        const { room, symbol } = roomManager.createRoom(msg.playerId, msg.name || 'Jugador 1');
        attachClientToRoom(meta, room.code, msg.playerId);
        sendJson(ws, {
          type: 'room:joined',
          symbol,
          room: toPublicRoomSnapshot(room),
        });
        return;
      }

      if (msg.type === 'room:join') {
        if (!msg.playerId || typeof msg.playerId !== 'string') {
          sendJson(ws, { type: 'room:error', message: 'Identificador de jugador inválido.' });
          return;
        }
        const result = roomManager.joinRoom(msg.code || '', msg.playerId, msg.name || 'Jugador 2');
        if ('error' in result) {
          sendJson(ws, { type: 'room:error', message: result.error });
          return;
        }
        attachClientToRoom(meta, result.room.code, msg.playerId);
        sendJson(ws, {
          type: 'room:joined',
          symbol: result.symbol as PlayerSymbol,
          room: toPublicRoomSnapshot(result.room),
        });
        broadcastRoom(result.room.code);
        return;
      }

      if (msg.type === 'room:move') {
        const result = roomManager.makeMove(msg.code, msg.playerId, Number(msg.cellIndex));
        if ('error' in result) {
          sendJson(ws, { type: 'room:error', message: result.error });
          return;
        }
        broadcastRoom(result.room.code);
        return;
      }

      if (msg.type === 'room:rematch') {
        const result = roomManager.voteRematch(msg.code, msg.playerId);
        if ('error' in result) {
          sendJson(ws, { type: 'room:error', message: result.error });
          return;
        }
        broadcastRoom(result.room.code);
        return;
      }

      if (msg.type === 'room:leave') {
        const code = normalizeRoomCode(msg.code);
        const oldSet = roomSockets.get(code);
        oldSet?.delete(meta);
        if (oldSet && oldSet.size === 0) roomSockets.delete(code);
        meta.roomCode = null;
        const remaining = roomManager.leaveRoom(code, msg.playerId);
        if (remaining) {
          broadcastRoom(code);
        }
      }
    });

    ws.on('close', () => {
      if (meta.roomCode && meta.playerId) {
        const code = meta.roomCode;
        const set = roomSockets.get(code);
        set?.delete(meta);
        if (set && set.size === 0) roomSockets.delete(code);
        const updated = roomManager.markDisconnected(code, meta.playerId);
        if (updated) {
          broadcastRoom(code);
        }
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`NEXO 3D server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
