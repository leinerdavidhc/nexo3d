import {
  ChevronDown,
  ChevronUp,
  Cpu,
  Globe,
  LogOut,
  Pause,
  RotateCcw,
  Users,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AiDifficulty, BoardState, GameMode, PlayerSymbol } from '../game/rules';
import type { PublicRoomSnapshot } from '../server/rooms';

interface GameHudProps {
  board: BoardState;
  currentTurn: PlayerSymbol;
  scoreX: number;
  scoreO: number;
  draws: number;
  mode: GameMode;
  aiDifficulty: AiDifficulty;
  aiThinking: boolean;
  muted: boolean;
  dockCollapsed: boolean;
  onlineRoom?: PublicRoomSnapshot | null;
  mySymbol?: PlayerSymbol | null;
  onToggleDock: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onRestartRound: () => void;
  onResetCamera: () => void;
  onModeChange: (mode: GameMode) => void;
  onDifficultyChange: (diff: AiDifficulty) => void;
  onOpenRoomLobby?: () => void;
  onLeaveOnlineRoom?: () => void;
  onSelectCell: (index: number) => void;
}

function truncateLabel(text: string, maxLen = 11): string {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1)}…`;
}

export function GameHud({
  board,
  currentTurn,
  scoreX,
  scoreO,
  draws,
  mode,
  aiDifficulty,
  aiThinking,
  muted,
  dockCollapsed,
  onlineRoom,
  mySymbol,
  onToggleDock,
  onToggleMute,
  onPause,
  onRestartRound,
  onResetCamera,
  onModeChange,
  onDifficultyChange,
  onOpenRoomLobby,
  onLeaveOnlineRoom,
  onSelectCell,
}: GameHudProps) {
  const isOnline = mode === 'online';
  const bothOnlineJoined = Boolean(onlineRoom?.players.X && onlineRoom?.players.O);
  const opponentSymbol: PlayerSymbol | null = mySymbol === 'X' ? 'O' : mySymbol === 'O' ? 'X' : null;
  const opponentPlayer = opponentSymbol && onlineRoom ? onlineRoom.players[opponentSymbol] : null;
  const onlineCanMove =
    !isOnline || (Boolean(onlineRoom) && bothOnlineJoined && mySymbol === currentTurn);

  const labelX = isOnline
    ? onlineRoom?.players.X
      ? `${truncateLabel(onlineRoom.players.X.name)}${mySymbol === 'X' ? ' (Tú)' : ''}`
      : 'Sala X'
    : mode === 'ai'
    ? 'Tú (X)'
    : 'Jug. X';

  const labelO = isOnline
    ? onlineRoom?.players.O
      ? `${truncateLabel(onlineRoom.players.O.name)}${mySymbol === 'O' ? ' (Tú)' : ''}`
      : 'Esperando...'
    : mode === 'ai'
    ? `IA · ${
        aiDifficulty === 'easy'
          ? 'Fácil'
          : aiDifficulty === 'medium'
          ? 'Medio'
          : 'Difícil'
      }`
    : 'Jug. O';

  let centerStatus = `Turno ${currentTurn}`;
  if (aiThinking) {
    centerStatus = 'IA...';
  } else if (isOnline) {
    if (!onlineRoom) {
      centerStatus = 'Sin sala';
    } else if (!bothOnlineJoined) {
      centerStatus = 'Esperando rival';
    } else if (opponentPlayer && !opponentPlayer.connected) {
      centerStatus = 'Rival fuera';
    } else if (mySymbol === currentTurn) {
      centerStatus = 'Tu turno';
    } else {
      centerStatus = 'Turno rival';
    }
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-5">
      {/* Top Perimeter Status Cluster */}
      <header className="flex items-start justify-between gap-2">
        {/* Compact Scoreboard & Active Turn */}
        <div
          className="pointer-events-auto flex items-center gap-1.5 rounded-2xl border border-slate-700/70 bg-[#0d1422]/92 px-2.5 py-1.5 shadow-xl sm:gap-4 sm:px-4 sm:py-2"
          aria-label="Marcador de partida"
        >
          <div
            className={`flex items-center gap-1.5 rounded-xl px-2 py-1 transition sm:gap-2 sm:px-2.5 ${
              currentTurn === 'X'
                ? 'bg-cyan-500/18 ring-1 ring-cyan-400/70'
                : 'opacity-75'
            }`}
          >
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 text-cyan-400 sm:h-4 sm:w-4" aria-hidden="true">
              <path
                d="M5 5 L19 19 M19 5 L5 19"
                stroke="currentColor"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
            </svg>
            <div className="leading-tight">
              <span className="block whitespace-nowrap text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {labelX}
              </span>
              <span
                data-testid="score-x"
                className="font-mono-num text-base font-bold text-white sm:text-lg"
              >
                {scoreX}
              </span>
            </div>
          </div>

          <div className="flex flex-col items-center px-1 text-center">
            <span
              data-testid="turn-status"
              className={`whitespace-nowrap text-[10px] font-semibold uppercase tracking-widest ${
                isOnline && bothOnlineJoined && mySymbol === currentTurn
                  ? 'text-emerald-300'
                  : 'text-slate-400'
              }`}
            >
              {centerStatus}
            </span>
            <span className="font-mono-num whitespace-nowrap text-[11px] font-semibold text-slate-300 sm:text-xs">
              {draws} emp
            </span>
          </div>

          <div
            className={`flex items-center gap-1.5 rounded-xl px-2 py-1 transition sm:gap-2 sm:px-2.5 ${
              currentTurn === 'O'
                ? 'bg-amber-500/18 ring-1 ring-amber-400/70'
                : 'opacity-75'
            }`}
          >
            <div className="text-right leading-tight">
              <span className="block whitespace-nowrap text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {labelO}
              </span>
              <span
                data-testid="score-o"
                className="font-mono-num text-base font-bold text-white sm:text-lg"
              >
                {scoreO}
              </span>
            </div>
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 text-amber-400 sm:h-4 sm:w-4" aria-hidden="true">
              <circle
                cx="12"
                cy="12"
                r="7.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="3.2"
              />
            </svg>
          </div>
        </div>

        {/* Top-Right Compact Utility Buttons */}
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'Activar audio' : 'Silenciar audio'}
            title="Sonido [M]"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700/70 bg-[#0d1422]/92 text-slate-200 transition hover:border-cyan-400/60 hover:text-white"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4 text-cyan-400" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Pausar juego"
            title="Pausa [P / Esc]"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700/70 bg-[#0d1422]/92 text-slate-200 transition hover:border-slate-500 hover:text-white"
          >
            <Pause className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Screen-reader / keyboard accessible board cell controls (visually hidden so 3D board stays 100% clear) */}
      <div className="sr-only" role="grid" aria-label="Casillas del tablero 3 en raya">
        {board.map((cell, idx) => {
          const row = Math.floor(idx / 3) + 1;
          const col = (idx % 3) + 1;
          return (
            <button
              key={idx}
              type="button"
              disabled={cell !== null || aiThinking || !onlineCanMove}
              onClick={() => onSelectCell(idx)}
              aria-label={`Casilla ${idx + 1}, fila ${row} columna ${col}${
                cell ? `, ocupada por ${cell}` : ', vacía'
              }`}
            >
              {cell ?? idx + 1}
            </button>
          );
        })}
      </div>

      {/* Collapsible Unified Bottom Control Dock */}
      <footer className="flex flex-col items-center">
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleDock();
          }}
          aria-expanded={!dockCollapsed}
          aria-label={dockCollapsed ? 'Mostrar controles' : 'Ocultar controles'}
          className="pointer-events-auto mb-1.5 flex items-center gap-1.5 rounded-t-xl border border-b-0 border-slate-700/70 bg-[#0d1422]/92 px-3.5 py-1 text-[11px] font-semibold tracking-wide text-slate-300 transition hover:text-white"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" />
              Mostrar controles
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" />
              Ocultar controles
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-auto flex w-full max-w-[min(860px,95vw)] flex-wrap items-center justify-center gap-2 rounded-2xl border border-slate-700/70 bg-[#0d1422]/94 px-3 py-2.5 shadow-2xl">
            <div className="flex items-center rounded-xl bg-slate-900/90 p-1">
              <button
                type="button"
                onClick={() => onModeChange('local')}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  mode === 'local'
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                Local
              </button>
              <button
                type="button"
                onClick={() => onModeChange('online')}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  mode === 'online'
                    ? 'bg-emerald-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                Online
              </button>
              <button
                type="button"
                onClick={() => onModeChange('ai')}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  mode === 'ai'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Cpu className="h-3.5 w-3.5" />
                Vs. IA
              </button>
            </div>

            {mode === 'ai' && (
              <div
                className="flex items-center rounded-xl bg-slate-900/90 p-1"
                role="group"
                aria-label="Nivel de dificultad de la IA"
              >
                {([
                  { id: 'easy', label: 'Fácil' },
                  { id: 'medium', label: 'Medio' },
                  { id: 'hard', label: 'Difícil' },
                ] as const).map((tier) => (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() => onDifficultyChange(tier.id)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                      aiDifficulty === tier.id
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {tier.label}
                  </button>
                ))}
              </div>
            )}

            {isOnline && (
              <button
                type="button"
                onClick={onOpenRoomLobby}
                className="flex items-center gap-1.5 rounded-xl border border-emerald-500/45 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25"
              >
                <Globe className="h-3.5 w-3.5" />
                {onlineRoom ? `Sala: ${onlineRoom.code}` : 'Abrir sala'}
              </button>
            )}

            <button
              type="button"
              onClick={onResetCamera}
              className="flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-800/70 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-slate-500 hover:text-white"
            >
              <Video className="h-3.5 w-3.5 text-cyan-400" />
              Centrar vista
            </button>

            {isOnline && onlineRoom ? (
              <button
                type="button"
                onClick={onLeaveOnlineRoom}
                className="flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-800/70 px-3 py-1.5 text-xs font-semibold text-rose-200 transition hover:border-rose-500/50 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5 text-rose-400" />
                Salir de sala
              </button>
            ) : (
              <button
                type="button"
                onClick={onRestartRound}
                className="flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-800/70 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-slate-500 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5 text-amber-400" />
                Reiniciar ronda
              </button>
            )}
          </div>
        )}
      </footer>
    </div>
  );
}
