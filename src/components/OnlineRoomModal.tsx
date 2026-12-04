import { useState } from 'react';
import { Check, Copy, Globe, Link2, LogIn, Plus, Users, X } from 'lucide-react';
import type { PlayerSymbol } from '../game/rules';
import type { PublicRoomSnapshot } from '../server/rooms';

interface OnlineRoomModalProps {
  playerName: string;
  wsConnected: boolean;
  room: PublicRoomSnapshot | null;
  mySymbol: PlayerSymbol | null;
  error: string | null;
  initialCode?: string;
  onCreateRoom: (name: string) => void;
  onJoinRoom: (code: string, name: string) => void;
  onLeaveRoom: () => void;
  onEnterGame: () => void;
  onClose: () => void;
}

export function OnlineRoomModal({
  playerName,
  wsConnected,
  room,
  mySymbol,
  error,
  initialCode = '',
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onEnterGame,
  onClose,
}: OnlineRoomModalProps) {
  const [nameInput, setNameInput] = useState(playerName);
  const [codeInput, setCodeInput] = useState(initialCode);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const inviteUrl =
    room && typeof window !== 'undefined'
      ? `${window.location.origin}/?sala=${room.code}`
      : '';

  const copyText = async (text: string, which: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === 'code') {
        setCopiedCode(true);
        window.setTimeout(() => setCopiedCode(false), 2000);
      } else {
        setCopiedLink(true);
        window.setTimeout(() => setCopiedLink(false), 2000);
      }
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const bothJoined = Boolean(room?.players.X && room?.players.O);

  const whatsappInviteHref = room
    ? `https://wa.me/?text=${encodeURIComponent(
        `¡Juega conmigo a NEXO 3D (Tres en Raya 3D)! Código de sala: ${room.code} · Entra directo aquí: ${inviteUrl}`,
      )}`
    : '';

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#060911]/82 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="online-room-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-700/80 bg-[#0d1422] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <Globe className="h-5 w-5 text-cyan-400" />
            <h2 id="online-room-title" className="text-lg font-bold text-white">
              Multijugador Online
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar sala online"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs font-medium text-rose-200"
          >
            {error}
          </div>
        )}

        {!room ? (
          <div className="mt-5 space-y-5">
            <div>
              <label
                htmlFor="online-player-name"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-400"
              >
                Tu nombre en la sala
              </label>
              <input
                id="online-player-name"
                type="text"
                maxLength={40}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="Jugador 1"
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm font-medium text-white outline-none focus:border-cyan-400"
              />
            </div>

            <button
              type="button"
              onClick={() => onCreateRoom(nameInput)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 px-5 py-3 text-sm font-bold text-slate-950 transition hover:bg-cyan-300"
            >
              <Plus className="h-4 w-4" />
              Crear Sala Nueva
            </button>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-slate-800" />
              <span className="mx-3 shrink text-xs font-medium uppercase tracking-wider text-slate-500">
                o únete con código
              </span>
              <div className="flex-grow border-t border-slate-800" />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                onJoinRoom(codeInput, nameInput);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                aria-label="Código de sala"
                maxLength={8}
                value={codeInput}
                onChange={(e) =>
                  setCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                }
                placeholder="Ej. K7M9P"
                className="font-mono-num flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-center text-base font-bold uppercase tracking-[0.22em] text-white outline-none focus:border-amber-400"
              />
              <button
                type="submit"
                disabled={codeInput.trim().length < 4}
                className="flex items-center gap-1.5 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <LogIn className="h-4 w-4" />
                Unirse
              </button>
            </form>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            {/* Room Code Display */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 text-center">
              <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-400">
                Código de Sala
              </span>
              <div
                data-testid="room-code-display"
                className="font-mono-num mt-1 text-3xl font-bold tracking-[0.28em] text-cyan-300"
              >
                {room.code}
              </div>

              <div className="mt-3 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => copyText(room.code, 'code')}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-cyan-400"
                >
                  {copiedCode ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Código copiado
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copiar código
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => copyText(inviteUrl, 'link')}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-cyan-400"
                >
                  {copiedLink ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Enlace copiado
                    </>
                  ) : (
                    <>
                      <Link2 className="h-3.5 w-3.5" />
                      Copiar enlace
                    </>
                  )}
                </button>

                <a
                  href={whatsappInviteHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25"
                >
                  WhatsApp
                </a>
              </div>
            </div>

            {/* Players Roster */}
            <div className="space-y-2">
              <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="font-mono-num flex h-6 w-6 items-center justify-center rounded-md bg-cyan-500/20 text-xs font-bold text-cyan-300">
                    X
                  </span>
                  <span className="text-sm font-semibold text-white">
                    {room.players.X ? room.players.X.name : 'Disponible'}
                    {mySymbol === 'X' && (
                      <span className="ml-2 text-xs text-cyan-400">(Tú)</span>
                    )}
                  </span>
                </div>
                <span className="text-xs font-medium text-emerald-400">
                  {room.players.X?.connected ? 'Conectado' : 'Sin conexión'}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="font-mono-num flex h-6 w-6 items-center justify-center rounded-md bg-amber-500/20 text-xs font-bold text-amber-300">
                    O
                  </span>
                  <span className="text-sm font-semibold text-white">
                    {room.players.O ? room.players.O.name : 'Esperando rival...'}
                    {mySymbol === 'O' && (
                      <span className="ml-2 text-xs text-amber-400">(Tú)</span>
                    )}
                  </span>
                </div>
                <span
                  className={`text-xs font-medium ${
                    room.players.O?.connected ? 'text-emerald-400' : 'text-slate-400'
                  }`}
                >
                  {room.players.O
                    ? room.players.O.connected
                      ? 'Conectado'
                      : 'Desconectado'
                    : 'Pendiente'}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5" />
                {bothJoined
                  ? '¡Sala lista! Ambos jugadores conectados.'
                  : 'Comparte el código o enlace en otro dispositivo.'}
              </span>
              <span>{wsConnected ? 'En línea' : 'Reconectando...'}</span>
            </div>

            <div className="flex gap-2.5 pt-1">
              {bothJoined && (
                <button
                  type="button"
                  data-start="true"
                  onClick={onEnterGame}
                  className="flex-1 rounded-xl bg-cyan-400 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-cyan-300"
                >
                  Ir al tablero
                </button>
              )}
              <button
                type="button"
                onClick={onLeaveRoom}
                className={`rounded-xl border border-slate-700 bg-slate-800/80 px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-rose-500/50 hover:text-rose-200 ${
                  bothJoined ? '' : 'w-full'
                }`}
              >
                Salir de la sala
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
