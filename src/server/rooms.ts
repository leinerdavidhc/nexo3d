import {
  applyMove,
  createEmptyBoard,
  evaluateBoard,
  sanitizeDisplayName,
  type BoardState,
  type PlayerSymbol,
  type WinResult,
} from '../game/rules.ts';

export interface RoomPlayer {
  playerId: string;
  name: string;
  connected: boolean;
  lastSeen: number;
}

export interface RoomState {
  code: string;
  board: BoardState;
  currentTurn: PlayerSymbol;
  startingTurn: PlayerSymbol;
  players: {
    X: RoomPlayer | null;
    O: RoomPlayer | null;
  };
  scoreX: number;
  scoreO: number;
  draws: number;
  winResult: WinResult;
  rematchVotes: {
    X: boolean;
    O: boolean;
  };
  createdAt: number;
  updatedAt: number;
}

export interface PublicRoomSnapshot {
  code: string;
  board: BoardState;
  currentTurn: PlayerSymbol;
  players: {
    X: { name: string; connected: boolean } | null;
    O: { name: string; connected: boolean } | null;
  };
  scoreX: number;
  scoreO: number;
  draws: number;
  winResult: WinResult;
  rematchVotes: {
    X: boolean;
    O: boolean;
  };
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_TTL_MS = 30 * 60 * 1000;

export function normalizeRoomCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

export function generateRoomCode(rng: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += CODE_ALPHABET[Math.floor(rng() * CODE_ALPHABET.length)];
  }
  return code;
}

export function toPublicRoomSnapshot(room: RoomState): PublicRoomSnapshot {
  return {
    code: room.code,
    board: [...room.board] as BoardState,
    currentTurn: room.currentTurn,
    players: {
      X: room.players.X
        ? { name: room.players.X.name, connected: room.players.X.connected }
        : null,
      O: room.players.O
        ? { name: room.players.O.name, connected: room.players.O.connected }
        : null,
    },
    scoreX: room.scoreX,
    scoreO: room.scoreO,
    draws: room.draws,
    winResult: room.winResult,
    rematchVotes: { ...room.rematchVotes },
  };
}

export class RoomManager {
  private readonly rooms = new Map<string, RoomState>();

  public getRoom(code: string): RoomState | undefined {
    return this.rooms.get(normalizeRoomCode(code));
  }

  public getRoomCount(): number {
    return this.rooms.size;
  }

  public createRoom(
    playerId: string,
    playerName: string,
    now: number = Date.now(),
    rng: () => number = Math.random,
  ): { room: RoomState; symbol: PlayerSymbol } {
    this.pruneExpiredRooms(now);

    let code = generateRoomCode(rng);
    let guard = 0;
    while (this.rooms.has(code) && guard < 20) {
      code = generateRoomCode(rng);
      guard += 1;
    }

    const room: RoomState = {
      code,
      board: createEmptyBoard(),
      currentTurn: 'X',
      startingTurn: 'X',
      players: {
        X: {
          playerId,
          name: sanitizeDisplayName(playerName),
          connected: true,
          lastSeen: now,
        },
        O: null,
      },
      scoreX: 0,
      scoreO: 0,
      draws: 0,
      winResult: { winner: null, line: null },
      rematchVotes: { X: false, O: false },
      createdAt: now,
      updatedAt: now,
    };

    this.rooms.set(code, room);
    return { room, symbol: 'X' };
  }

  public joinRoom(
    rawCode: string,
    playerId: string,
    playerName: string,
    now: number = Date.now(),
  ): { room: RoomState; symbol: PlayerSymbol } | { error: string } {
    this.pruneExpiredRooms(now);
    const code = normalizeRoomCode(rawCode);
    if (!code) {
      return { error: 'Ingresa un código de sala válido.' };
    }

    const room = this.rooms.get(code);
    if (!room) {
      return { error: `No existe ninguna sala activa con el código ${code}.` };
    }

    const cleanName = sanitizeDisplayName(playerName);

    // Idempotent reconnect for existing player in this room
    if (room.players.X && room.players.X.playerId === playerId) {
      room.players.X.connected = true;
      room.players.X.lastSeen = now;
      if (playerName.trim()) room.players.X.name = cleanName;
      room.updatedAt = now;
      return { room, symbol: 'X' };
    }

    if (room.players.O && room.players.O.playerId === playerId) {
      room.players.O.connected = true;
      room.players.O.lastSeen = now;
      if (playerName.trim()) room.players.O.name = cleanName;
      room.updatedAt = now;
      return { room, symbol: 'O' };
    }

    // Assign open slot
    if (!room.players.O) {
      room.players.O = {
        playerId,
        name: cleanName,
        connected: true,
        lastSeen: now,
      };
      room.updatedAt = now;
      return { room, symbol: 'O' };
    }

    if (!room.players.X) {
      room.players.X = {
        playerId,
        name: cleanName,
        connected: true,
        lastSeen: now,
      };
      room.updatedAt = now;
      return { room, symbol: 'X' };
    }

    return { error: 'Esta sala ya está completa (2/2 jugadores).' };
  }

  public getPlayerSymbol(room: RoomState, playerId: string): PlayerSymbol | null {
    if (room.players.X?.playerId === playerId) return 'X';
    if (room.players.O?.playerId === playerId) return 'O';
    return null;
  }

  public makeMove(
    rawCode: string,
    playerId: string,
    cellIndex: number,
    now: number = Date.now(),
  ): { room: RoomState } | { error: string } {
    const room = this.rooms.get(normalizeRoomCode(rawCode));
    if (!room) {
      return { error: 'La sala ya no existe.' };
    }

    if (!room.players.X || !room.players.O) {
      return { error: 'Esperando a que se una el segundo jugador.' };
    }

    const symbol = this.getPlayerSymbol(room, playerId);
    if (!symbol) {
      return { error: 'No perteneces a esta sala.' };
    }

    if (room.winResult.winner !== null) {
      return { error: 'La ronda ya ha finalizado.' };
    }

    if (room.currentTurn !== symbol) {
      return { error: 'Aún no es tu turno.' };
    }

    const nextBoard = applyMove(room.board, cellIndex, symbol);
    if (!nextBoard) {
      return { error: 'Movimiento inválido en esa casilla.' };
    }

    room.board = nextBoard;
    room.updatedAt = now;

    const evaluated = evaluateBoard(nextBoard);
    if (evaluated.winner) {
      room.winResult = evaluated;
      if (evaluated.winner === 'X') room.scoreX += 1;
      else if (evaluated.winner === 'O') room.scoreO += 1;
      else room.draws += 1;
    } else {
      room.currentTurn = symbol === 'X' ? 'O' : 'X';
    }

    return { room };
  }

  public voteRematch(
    rawCode: string,
    playerId: string,
    now: number = Date.now(),
  ): { room: RoomState; restarted: boolean } | { error: string } {
    const room = this.rooms.get(normalizeRoomCode(rawCode));
    if (!room) {
      return { error: 'La sala ya no existe.' };
    }

    const symbol = this.getPlayerSymbol(room, playerId);
    if (!symbol) {
      return { error: 'No perteneces a esta sala.' };
    }

    room.rematchVotes[symbol] = true;
    room.updatedAt = now;

    // Restart once both players agree (or if opponent hasn't joined yet)
    const bothReady = room.rematchVotes.X && room.rematchVotes.O;
    if (bothReady) {
      const nextStarter: PlayerSymbol = room.startingTurn === 'X' ? 'O' : 'X';
      room.startingTurn = nextStarter;
      room.currentTurn = nextStarter;
      room.board = createEmptyBoard();
      room.winResult = { winner: null, line: null };
      room.rematchVotes = { X: false, O: false };
      return { room, restarted: true };
    }

    return { room, restarted: false };
  }

  public markDisconnected(
    rawCode: string,
    playerId: string,
    now: number = Date.now(),
  ): RoomState | null {
    const room = this.rooms.get(normalizeRoomCode(rawCode));
    if (!room) return null;

    if (room.players.X?.playerId === playerId) {
      room.players.X.connected = false;
      room.players.X.lastSeen = now;
      room.updatedAt = now;
      return room;
    }

    if (room.players.O?.playerId === playerId) {
      room.players.O.connected = false;
      room.players.O.lastSeen = now;
      room.updatedAt = now;
      return room;
    }

    return null;
  }

  public leaveRoom(
    rawCode: string,
    playerId: string,
    now: number = Date.now(),
  ): RoomState | null {
    const code = normalizeRoomCode(rawCode);
    const room = this.rooms.get(code);
    if (!room) return null;

    if (room.players.X?.playerId === playerId) {
      room.players.X = null;
      room.rematchVotes.X = false;
    } else if (room.players.O?.playerId === playerId) {
      room.players.O = null;
      room.rematchVotes.O = false;
    }

    room.updatedAt = now;
    if (!room.players.X && !room.players.O) {
      this.rooms.delete(code);
      return null;
    }
    return room;
  }

  public pruneExpiredRooms(now: number = Date.now()): void {
    for (const [code, room] of this.rooms.entries()) {
      const xDead = !room.players.X || (!room.players.X.connected && now - room.players.X.lastSeen > ROOM_TTL_MS);
      const oDead = !room.players.O || (!room.players.O.connected && now - room.players.O.lastSeen > ROOM_TTL_MS);
      if (now - room.updatedAt > ROOM_TTL_MS && xDead && oDead) {
        this.rooms.delete(code);
      }
    }
  }
}
