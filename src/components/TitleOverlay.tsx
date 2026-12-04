import { Users, Cpu, Globe, Volume2, VolumeX } from 'lucide-react';
import type { AiDifficulty, GameMode } from '../game/rules';

interface TitleOverlayProps {
  mode: GameMode;
  aiDifficulty: AiDifficulty;
  muted: boolean;
  onModeChange: (mode: GameMode) => void;
  onDifficultyChange: (diff: AiDifficulty) => void;
  onStart: () => void;
  onToggleMute: () => void;
}

export function TitleOverlay({
  mode,
  aiDifficulty,
  muted,
  onModeChange,
  onDifficultyChange,
  onStart,
  onToggleMute,
}: TitleOverlayProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between px-4 py-6 sm:px-8 sm:py-8">
      {/* Upper calm negative-space lockup */}
      <header className="flex items-start justify-between">
        <div className="pointer-events-auto flex items-center gap-3.5">
          <svg
            viewBox="0 0 48 48"
            className="h-11 w-11 shrink-0 drop-shadow-[0_2px_10px_rgba(34,211,238,0.28)]"
            aria-hidden="true"
          >
            <polygon
              points="24,3 43,13.5 43,34.5 24,45 5,34.5 5,13.5"
              fill="#0f172a"
              stroke="#334155"
              strokeWidth="2.5"
            />
            <path
              d="M15 17 L23 25 M23 17 L15 25"
              stroke="#22d3ee"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <circle
              cx="30.5"
              cy="28.5"
              r="5"
              fill="none"
              stroke="#f59e0b"
              strokeWidth="3.2"
            />
          </svg>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl [text-shadow:0_2px_16px_rgba(0,0,0,0.85)]">
              NEXO <span className="text-cyan-400">3D</span>
            </h1>
            <p className="text-xs font-medium uppercase tracking-[0.22em] text-slate-400">
              Tres en Raya Espacial
            </p>
          </div>
        </div>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
          className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700/70 bg-[#0d1422]/90 text-slate-200 transition hover:border-cyan-400/60 hover:text-white"
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4 text-cyan-400" />}
        </button>
      </header>

      {/* Center stays 100% open so the floating 3D turntable board is the hero */}
      <div className="flex-1" />

      {/* Lower control region */}
      <div className="flex flex-col items-center gap-4">
        <div
          className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-slate-700/70 bg-[#0d1422]/92 p-1.5 shadow-2xl"
          role="group"
          aria-label="Modo de juego"
        >
          <button
            type="button"
            onClick={() => onModeChange('local')}
            className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
              mode === 'local'
                ? 'bg-cyan-500 text-slate-950 shadow-sm'
                : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
            }`}
          >
            <Users className="h-4 w-4" />
            Local 2P
          </button>
          <button
            type="button"
            onClick={() => onModeChange('online')}
            className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
              mode === 'online'
                ? 'bg-emerald-400 text-slate-950 shadow-sm'
                : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
            }`}
          >
            <Globe className="h-4 w-4" />
            Online (Salas)
          </button>
          <button
            type="button"
            onClick={() => onModeChange('ai')}
            className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
              mode === 'ai'
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
            }`}
          >
            <Cpu className="h-4 w-4" />
            Contra IA
          </button>
        </div>

        {mode === 'ai' && (
          <div
            className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-slate-700/70 bg-[#0d1422]/92 p-1 shadow-xl"
            role="group"
            aria-label="Nivel de dificultad de la IA"
          >
            <span className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Dificultad
            </span>
            {([
              { id: 'easy', label: 'Fácil' },
              { id: 'medium', label: 'Medio' },
              { id: 'hard', label: 'Difícil' },
            ] as const).map((tier) => (
              <button
                key={tier.id}
                type="button"
                onClick={() => onDifficultyChange(tier.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  aiDifficulty === tier.id
                    ? 'bg-amber-400 text-slate-950 shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                {tier.label}
              </button>
            ))}
          </div>
        )}

        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="rounded-xl bg-cyan-400 px-8 py-3.5 text-base font-bold tracking-wide text-slate-950 shadow-[0_8px_28px_rgba(34,211,238,0.28)] transition hover:bg-cyan-300 active:scale-[0.98]"
          >
            {mode === 'online' ? 'Crear o Unirse a Sala' : 'Jugar Ahora'}
          </button>
        </div>

        <p className="text-center text-xs tracking-wide text-slate-400">
          Toca o haz clic para colocar · Arrastra para rotar · Espacio para iniciar
        </p>
      </div>
    </div>
  );
}
