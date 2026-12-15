import { GameIcon } from "./GameIcons";

export type GameHudProps = {
  /** 0 a 1. */
  progress: number;
  onExit(): void;
  combo?: number;
  clockMs?: number;
  /** Nome acessível da barra; padrão "Progresso do bloco". */
  progressLabel?: string;
};

function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const seconds = total % 60;
  return `${Math.floor(total / 60)}:${seconds < 10 ? "0" : ""}${seconds}`;
}

export function GameHud({ progress, onExit, combo, clockMs, progressLabel = "Progresso do bloco" }: GameHudProps) {
  const ratio = Math.min(1, Math.max(0, Number.isFinite(progress) ? progress : 0));
  const percent = Math.round(ratio * 100);
  return (
    <div className="mx-auto flex w-full max-w-[1000px] items-center gap-3 px-[18px] py-4">
      <button
        type="button"
        aria-label="Sair"
        onClick={onExit}
        className="grid size-11 shrink-0 place-items-center rounded-full border border-white/15 bg-white/7 text-white focus-visible:outline-2! focus-visible:outline-offset-2! focus-visible:outline-paper!"
      >
        <GameIcon name="close" className="size-5" />
      </button>
      <div
        role="progressbar"
        aria-label={progressLabel}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-4 flex-1 overflow-hidden rounded-full bg-white/15"
      >
        <div
          className="h-full rounded-full bg-gold transition-[width] duration-[450ms] ease-[cubic-bezier(0.2,0.9,0.3,1)] motion-reduce:transition-none"
          style={{ width: `${percent}%` }}
        />
      </div>
      {clockMs !== undefined ? (
        <span className="min-w-14 rounded-full border border-white/15 bg-white/7 px-2.5 py-1.5 text-center font-sans text-sm font-bold tabular-nums">
          {formatClock(clockMs)}
        </span>
      ) : (
        <span aria-live="polite" className="inline-flex min-w-14 items-center justify-end gap-1 font-display text-[15px] font-black text-gold">
          {combo !== undefined && combo >= 2 ? (
            <>
              <GameIcon name="flame" className="size-5" />
              <span>{combo}</span>
              <span className="sr-only"> acertos seguidos</span>
            </>
          ) : null}
        </span>
      )}
    </div>
  );
}
