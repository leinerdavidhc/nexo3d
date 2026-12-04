import { Home, Play, RotateCcw } from 'lucide-react';

interface PauseModalProps {
  isOnline?: boolean;
  onResume: () => void;
  onRestart: () => void;
  onBackToTitle: () => void;
}

export function PauseModal({ isOnline = false, onResume, onRestart, onBackToTitle }: PauseModalProps) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#060911]/72 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-modal-title"
    >
      <div className="w-full max-w-sm rounded-2xl border border-slate-700/80 bg-[#0d1422] p-6 shadow-2xl">
        <h2 id="pause-modal-title" className="text-center text-xl font-bold text-white">
          Juego en Pausa
        </h2>
        <p className="mt-1 text-center text-xs text-slate-400">
          Pulsa Esc o P para reanudar en cualquier momento
        </p>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 px-5 py-3 text-sm font-bold text-slate-950 transition hover:bg-cyan-300"
          >
            <Play className="h-4 w-4" />
            Reanudar
          </button>

          {!isOnline && (
            <button
              type="button"
              onClick={onRestart}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-5 py-2.5 text-sm font-semibold text-slate-200 transition hover:border-slate-500 hover:text-white"
            >
              <RotateCcw className="h-4 w-4 text-amber-400" />
              Reiniciar ronda
            </button>
          )}

          <button
            type="button"
            onClick={onBackToTitle}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-5 py-2.5 text-sm font-semibold text-slate-200 transition hover:border-slate-500 hover:text-white"
          >
            <Home className="h-4 w-4 text-slate-400" />
            {isOnline ? 'Salir de sala' : 'Menú principal'}
          </button>
        </div>
      </div>
    </div>
  );
}
