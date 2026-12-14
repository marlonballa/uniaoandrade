type StudyProgressBarProps = {
  current: number;
  total: number;
};

export default function StudyProgressBar({ current, total }: StudyProgressBarProps) {
  const percent = total > 0 ? Math.min(100, Math.max(0, (current / total) * 100)) : 0;
  return (
    <div
      role="progressbar"
      aria-label="Progresso do bloco"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={Math.min(current, total)}
      className="h-1 w-full bg-white/15"
    >
      <div
        className="h-full bg-paper transition-[width] duration-300 motion-reduce:transition-none"
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
