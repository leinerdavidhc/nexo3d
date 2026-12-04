import { useState } from 'react';
import { Check, Copy, RotateCcw, Share2 } from 'lucide-react';
import { buildShareText, type GameMode, type PlayerSymbol } from '../game/rules';
import type { PublicRoomSnapshot } from '../server/rooms';

interface ResultModalProps {
  winner: PlayerSymbol | 'draw';
  mode: GameMode;
  scoreX: number;
  scoreO: number;
  bestStreak: number;
  gamesPlayed: number;
  onlineRoom?: PublicRoomSnapshot | null;
  mySymbol?: PlayerSymbol | null;
  onRematch: () => void;
  onOnlineRematch?: () => void;
  onBackToTitle: () => void;
}

export function ResultModal({
  winner,
  mode,
  scoreX,
  scoreO,
  bestStreak,
  gamesPlayed,
  onlineRoom,
  mySymbol,
  onRematch,
  onOnlineRematch,
  onBackToTitle,
}: ResultModalProps) {
  const [copied, setCopied] = useState(false);

  const isOnline = mode === 'online' && Boolean(onlineRoom);
  const playerXName = onlineRoom?.players.X?.name ?? 'Jug. X';
  const playerOName = onlineRoom?.players.O?.name ?? 'Jug. O';

  const shareMessage = buildShareText({
    winner,
    mode,
    scoreX,
    scoreO,
    bestStreak,
    playerXName: isOnline ? playerXName : undefined,
    playerOName: isOnline ? playerOName : undefined,
  });

  const shareUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handleCopyShare = async () => {
    const fullText = `${shareMessage} ${shareUrl}`.trim();
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'NEXO 3D — Tres en Raya',
          text: shareMessage,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  const twitterHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
    shareMessage,
  )}&url=${encodeURIComponent(shareUrl)}`;

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(
    `${shareMessage} ${shareUrl}`,
  )}`;

  let titleText = `¡Victoria del Jugador ${winner}!`;
  if (winner === 'draw') {
    titleText = 'Empate Táctico';
  } else if (mode === 'ai') {
    titleText = winner === 'X' ? '¡Victoria contra la IA!' : 'La IA ganó esta ronda';
  } else if (isOnline && mySymbol) {
    titleText = winner === mySymbol ? '¡Ganaste la ronda!' : 'Tu rival ganó esta ronda';
  }

  const accentColor =
    winner === 'X'
      ? 'text-cyan-400'
      : winner === 'O'
      ? 'text-amber-400'
      : 'text-slate-200';

  const myRematchVote = isOnline && mySymbol ? Boolean(onlineRoom?.rematchVotes[mySymbol]) : false;
  const oppSymbol: PlayerSymbol | null = mySymbol === 'X' ? 'O' : mySymbol === 'O' ? 'X' : null;
  const oppRematchVote =
    isOnline && oppSymbol ? Boolean(onlineRoom?.rematchVotes[oppSymbol]) : false;

  let rematchLabel = 'Revancha';
  if (isOnline) {
    if (myRematchVote) {
      rematchLabel = 'Esperando al rival... (1/2)';
    } else if (oppRematchVote) {
      rematchLabel = '¡Tu rival quiere revancha! Aceptar';
    }
  }

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#060911]/72 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="result-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-700/80 bg-[#0d1422] p-6 shadow-2xl">
        <div className="text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">
            {isOnline && onlineRoom
              ? `Sala ${onlineRoom.code} · Resultado`
              : 'Resultado de la partida'}
          </p>
          <h2 id="result-modal-title" className={`mt-1 text-2xl font-bold ${accentColor}`}>
            {titleText}
          </h2>
        </div>

        {/* 3 tabular-nums stat tiles */}
        <div className="mt-5 grid grid-cols-3 gap-2.5">
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-center">
            <span className="block truncate text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
              {isOnline ? `${playerXName}${mySymbol === 'X' ? ' (Tú)' : ''}` : mode === 'ai' ? 'Tú (X)' : 'Jug. X'}
            </span>
            <span className="font-mono-num mt-0.5 block text-2xl font-bold text-white">
              {scoreX}
            </span>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-center">
            <span className="block truncate text-[11px] font-semibold uppercase tracking-wider text-amber-400">
              {isOnline ? `${playerOName}${mySymbol === 'O' ? ' (Tú)' : ''}` : mode === 'ai' ? 'IA (O)' : 'Jug. O'}
            </span>
            <span className="font-mono-num mt-0.5 block text-2xl font-bold text-white">
              {scoreO}
            </span>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-center">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Partidas
            </span>
            <span className="font-mono-num mt-0.5 block text-2xl font-bold text-white">
              {gamesPlayed}
            </span>
          </div>
        </div>

        {/* Social Share Section */}
        <div className="mt-5 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
          <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
            <Share2 className="h-3.5 w-3.5 text-cyan-400" />
            Compartir resultado
          </div>
          <div className="grid grid-cols-3 gap-2">
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25"
            >
              WhatsApp
            </a>
            <a
              href={twitterHref}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center rounded-lg border border-sky-500/30 bg-sky-500/15 px-3 py-2 text-xs font-semibold text-sky-300 transition hover:bg-sky-500/25"
            >
              X / Twitter
            </a>
            <button
              type="button"
              onClick={handleCopyShare}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-slate-500 hover:text-white"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  Copiado
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copiar
                </>
              )}
            </button>
          </div>
        </div>

        {/* Actions */}
        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            data-start="true"
            disabled={isOnline && myRematchVote}
            onClick={() => {
              if (isOnline && onOnlineRematch) {
                onOnlineRematch();
              } else {
                onRematch();
              }
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 px-5 py-3 text-sm font-bold text-slate-950 transition hover:bg-cyan-300 disabled:cursor-default disabled:opacity-75"
          >
            <RotateCcw className="h-4 w-4" />
            {rematchLabel}
          </button>

          <button
            type="button"
            onClick={onBackToTitle}
            className="w-full rounded-xl border border-slate-700 bg-slate-800/80 px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-slate-500 hover:text-white"
          >
            {isOnline ? 'Salir de sala' : 'Menú principal'}
          </button>
        </div>
      </div>
    </div>
  );
}
