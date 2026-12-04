export type PlayerSymbol = 'X' | 'O';
export type CellValue = PlayerSymbol | null;
export type BoardState = [
  CellValue, CellValue, CellValue,
  CellValue, CellValue, CellValue,
  CellValue, CellValue, CellValue
];

export type GameMode = 'local' | 'online' | 'ai';
export type AiDifficulty = 'easy' | 'medium' | 'hard';
export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export interface WinResult {
  winner: PlayerSymbol | 'draw' | null;
  line: [number, number, number] | null;
}

export interface LocalStats {
  winsX: number;
  winsO: number;
  winsVsAi: number;
  draws: number;
  lossesVsAi: number;
  currentStreak: number;
  bestStreak: number;
  gamesPlayed: number;
  playerName: string;
}

export const WINNING_LINES: readonly [number, number, number][] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export function createEmptyBoard(): BoardState {
  return [null, null, null, null, null, null, null, null, null];
}

export function evaluateBoard(board: readonly CellValue[]): WinResult {
  for (const line of WINNING_LINES) {
    const [a, b, c] = line;
    const cell = board[a];
    if (cell && cell === board[b] && cell === board[c]) {
      return { winner: cell, line };
    }
  }
  if (board.every((cell) => cell !== null)) {
    return { winner: 'draw', line: null };
  }
  return { winner: null, line: null };
}

export function canPlaceMove(board: readonly CellValue[], index: number): boolean {
  if (index < 0 || index > 8) return false;
  if (board[index] !== null) return false;
  return evaluateBoard(board).winner === null;
}

export function applyMove(
  board: readonly CellValue[],
  index: number,
  player: PlayerSymbol,
): BoardState | null {
  if (!canPlaceMove(board, index)) return null;
  const next = [...board] as BoardState;
  next[index] = player;
  return next;
}

export function getAvailableMoves(board: readonly CellValue[]): number[] {
  const moves: number[] = [];
  for (let i = 0; i < 9; i++) {
    if (board[i] === null) moves.push(i);
  }
  return moves;
}

function minimax(
  board: CellValue[],
  depth: number,
  isMaximizing: boolean,
  aiSymbol: PlayerSymbol,
  humanSymbol: PlayerSymbol,
): number {
  const { winner } = evaluateBoard(board);
  if (winner === aiSymbol) return 10 - depth;
  if (winner === humanSymbol) return depth - 10;
  if (winner === 'draw') return 0;

  if (isMaximizing) {
    let best = -Infinity;
    for (let i = 0; i < 9; i++) {
      if (board[i] === null) {
        board[i] = aiSymbol;
        const score = minimax(board, depth + 1, false, aiSymbol, humanSymbol);
        board[i] = null;
        if (score > best) best = score;
      }
    }
    return best;
  } else {
    let best = Infinity;
    for (let i = 0; i < 9; i++) {
      if (board[i] === null) {
        board[i] = humanSymbol;
        const score = minimax(board, depth + 1, true, aiSymbol, humanSymbol);
        board[i] = null;
        if (score < best) best = score;
      }
    }
    return best;
  }
}

function findImmediateWinningMove(
  board: readonly CellValue[],
  symbol: PlayerSymbol,
): number {
  const scratch = [...board];
  for (let i = 0; i < 9; i++) {
    if (scratch[i] === null) {
      scratch[i] = symbol;
      const { winner } = evaluateBoard(scratch);
      scratch[i] = null;
      if (winner === symbol) return i;
    }
  }
  return -1;
}

export function chooseAiMove(
  board: readonly CellValue[],
  aiSymbol: PlayerSymbol = 'O',
  difficulty: AiDifficulty = 'medium',
  rng: () => number = Math.random,
): number {
  const available = getAvailableMoves(board);
  if (available.length === 0) return -1;

  const humanSymbol: PlayerSymbol = aiSymbol === 'O' ? 'X' : 'O';

  // Fácil: mayormente aleatorio para principiantes (80% aleatorio, 20% táctico)
  if (difficulty === 'easy') {
    if (rng() < 0.8) {
      return available[Math.floor(rng() * available.length)];
    }
    const winMove = findImmediateWinningMove(board, aiSymbol);
    if (winMove !== -1) return winMove;
    return available[Math.floor(rng() * available.length)];
  }

  // Medio: aprovecha victorias inmediatas y bloquea amenazas directas, con apertura/juego mixto
  if (difficulty === 'medium') {
    const winMove = findImmediateWinningMove(board, aiSymbol);
    if (winMove !== -1) return winMove;

    const blockMove = findImmediateWinningMove(board, humanSymbol);
    if (blockMove !== -1) return blockMove;

    if (rng() < 0.55) {
      return available[Math.floor(rng() * available.length)];
    }
  }

  // Difícil (y rama táctica de Medio): Minimax óptimo
  if (available.length === 9) return 4;
  if (available.length === 8 && board[4] === null) return 4;

  const scratch = [...board];
  let bestScore = -Infinity;
  let bestMoves: number[] = [];

  for (const idx of available) {
    scratch[idx] = aiSymbol;
    const score = minimax(scratch, 0, false, aiSymbol, humanSymbol);
    scratch[idx] = null;
    if (score > bestScore) {
      bestScore = score;
      bestMoves = [idx];
    } else if (score === bestScore) {
      bestMoves.push(idx);
    }
  }

  return bestMoves[Math.floor(rng() * bestMoves.length)];
}

export function createInitialLocalStats(): LocalStats {
  return {
    winsX: 0,
    winsO: 0,
    winsVsAi: 0,
    draws: 0,
    lossesVsAi: 0,
    currentStreak: 0,
    bestStreak: 0,
    gamesPlayed: 0,
    playerName: 'Jugador 1',
  };
}

export function recordMatchOutcome(
  stats: LocalStats,
  winner: PlayerSymbol | 'draw',
  mode: GameMode,
): LocalStats {
  const next: LocalStats = { ...stats, gamesPlayed: stats.gamesPlayed + 1 };

  if (winner === 'draw') {
    next.draws += 1;
    // Draws preserve streak in casual play or reset? Standard competitive: reset current streak on non-win vs AI, preserve in local or reset cleanly
    if (mode === 'ai') {
      next.currentStreak = 0;
    }
    return next;
  }

  if (mode === 'local' || mode === 'online') {
    if (winner === 'X') {
      next.winsX += 1;
    } else {
      next.winsO += 1;
    }
    next.currentStreak += 1;
    if (next.currentStreak > next.bestStreak) {
      next.bestStreak = next.currentStreak;
    }
  } else {
    if (winner === 'X') {
      next.winsX += 1;
      next.winsVsAi += 1;
      next.currentStreak += 1;
      if (next.currentStreak > next.bestStreak) {
        next.bestStreak = next.currentStreak;
      }
    } else {
      next.lossesVsAi += 1;
      next.currentStreak = 0;
    }
  }

  return next;
}

export function sanitizeDisplayName(name: string): string {
  const trimmed = name.trim().replace(/\s+/g, ' ');
  if (!trimmed) return 'Jugador Anónimo';
  return trimmed.slice(0, 40);
}

export function buildShareText(params: {
  winner: PlayerSymbol | 'draw';
  mode: GameMode;
  scoreX: number;
  scoreO: number;
  bestStreak: number;
  playerXName?: string;
  playerOName?: string;
}): string {
  const { winner, mode, scoreX, scoreO, bestStreak, playerXName, playerOName } = params;
  if (winner === 'draw') {
    return `¡Empate épico en NEXO 3D (Tres en Raya 3D)! Marcador ${scoreX}-${scoreO}. ¿Puedes superarme?`;
  }
  if (mode === 'ai') {
    if (winner === 'X') {
      return `¡Vencí a la IA en NEXO 3D (Tres en Raya 3D)! Marcador ${scoreX}-${scoreO} · Mejor racha: ${bestStreak}.`;
    }
    return `Gran duelo contra la IA en NEXO 3D (Tres en Raya 3D). Marcador ${scoreX}-${scoreO}. ¡Voy por la revancha!`;
  }
  if (mode === 'online') {
    const winnerLabel =
      winner === 'X' ? (playerXName ?? 'Jugador X') : (playerOName ?? 'Jugador O');
    return `¡Victoria online de ${winnerLabel} en NEXO 3D (Tres en Raya 3D)! Marcador: ${scoreX} - ${scoreO}.`;
  }
  return `¡Victoria del Jugador ${winner} en NEXO 3D (Tres en Raya 3D)! Marcador actual: X ${scoreX} - ${scoreO} O.`;
}
