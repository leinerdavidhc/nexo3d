import type { PlayerSymbol } from '../game/rules';
import type { PublicRoomSnapshot } from '../server/rooms';

type ServerInbound =
  | { type: 'room:joined'; symbol: PlayerSymbol; room: PublicRoomSnapshot }
  | { type: 'room:state'; room: PublicRoomSnapshot }
  | { type: 'room:error'; message: string }
  | { type: 'pong' };

const PLAYER_ID_STORAGE_KEY = 'nexo3d_ws_player_id';

export function getSessionPlayerId(): string {
  if (typeof window === 'undefined') return 'server-probe';
  try {
    const existing = window.sessionStorage.getItem(PLAYER_ID_STORAGE_KEY);
    if (existing) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `p_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(PLAYER_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `p_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private readonly playerId: string;
  private activeRoomCode: string | null = null;
  private activePlayerName = 'Jugador';
  private pendingQueue: string[] = [];
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private manuallyClosed = false;

  private onJoinedCb: ((symbol: PlayerSymbol, room: PublicRoomSnapshot) => void) | null = null;
  private onStateCb: ((room: PublicRoomSnapshot) => void) | null = null;
  private onErrorCb: ((message: string) => void) | null = null;
  private onStatusCb: ((connected: boolean) => void) | null = null;

  constructor() {
    this.playerId = getSessionPlayerId();
  }

  public getPlayerId(): string {
    return this.playerId;
  }

  public setHandlers(handlers: {
    onJoined: (symbol: PlayerSymbol, room: PublicRoomSnapshot) => void;
    onState: (room: PublicRoomSnapshot) => void;
    onError: (message: string) => void;
    onStatus: (connected: boolean) => void;
  }): void {
    this.onJoinedCb = handlers.onJoined;
    this.onStateCb = handlers.onState;
    this.onErrorCb = handlers.onError;
    this.onStatusCb = handlers.onStatus;
  }

  public connect(): void {
    if (typeof window === 'undefined') return;
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    this.manuallyClosed = false;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.onStatusCb?.(true);
      // Flush queued messages
      while (this.pendingQueue.length > 0 && ws.readyState === WebSocket.OPEN) {
        const next = this.pendingQueue.shift();
        if (next) ws.send(next);
      }
      // Auto-rejoin room after reconnect
      if (this.activeRoomCode) {
        ws.send(
          JSON.stringify({
            type: 'room:join',
            code: this.activeRoomCode,
            playerId: this.playerId,
            name: this.activePlayerName,
          }),
        );
      }
      this.startPing();
    };

    ws.onmessage = (event) => {
      let msg: ServerInbound;
      try {
        msg = JSON.parse(String(event.data)) as ServerInbound;
      } catch {
        return;
      }
      if (msg.type === 'room:joined') {
        this.activeRoomCode = msg.room.code;
        this.onJoinedCb?.(msg.symbol, msg.room);
      } else if (msg.type === 'room:state') {
        this.onStateCb?.(msg.room);
      } else if (msg.type === 'room:error') {
        this.onErrorCb?.(msg.message);
      }
    };

    ws.onclose = () => {
      this.stopPing();
      this.onStatusCb?.(false);
      if (!this.manuallyClosed && this.activeRoomCode) {
        this.reconnectTimer = window.setTimeout(() => {
          this.connect();
        }, 1500);
      }
    };

    ws.onerror = () => {
      // onclose handles reconnect
    };
  }

  private startPing(): void {
    this.stopPing();
    this.pingTimer = window.setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'ping' }));
      }
    }, 20000);
  }

  private stopPing(): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private sendPayload(payload: unknown): void {
    const raw = JSON.stringify(payload);
    this.connect();
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(raw);
    } else {
      this.pendingQueue.push(raw);
    }
  }

  public createRoom(playerName: string): void {
    this.activePlayerName = playerName;
    this.activeRoomCode = null;
    this.sendPayload({
      type: 'room:create',
      playerId: this.playerId,
      name: playerName,
    });
  }

  public joinRoom(code: string, playerName: string): void {
    this.activePlayerName = playerName;
    this.activeRoomCode = code.trim().toUpperCase();
    this.sendPayload({
      type: 'room:join',
      code: this.activeRoomCode,
      playerId: this.playerId,
      name: playerName,
    });
  }

  public sendMove(code: string, cellIndex: number): void {
    this.sendPayload({
      type: 'room:move',
      code,
      playerId: this.playerId,
      cellIndex,
    });
  }

  public voteRematch(code: string): void {
    this.sendPayload({
      type: 'room:rematch',
      code,
      playerId: this.playerId,
    });
  }

  public leaveRoom(code: string): void {
    this.activeRoomCode = null;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: 'room:leave',
          code,
          playerId: this.playerId,
        }),
      );
    }
  }

  public disconnect(): void {
    this.manuallyClosed = true;
    this.activeRoomCode = null;
    this.stopPing();
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
  }
}

export const multiplayerClient = new MultiplayerClient();
