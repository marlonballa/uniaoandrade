/** Bandeja de cartas: encaixes tracejados que enchem a cada acerto. */
export function CardTray({ total, filled }: { total: number; filled: number }) {
  const slots = Math.max(0, Math.floor(total));
  const got = Math.min(slots, Math.max(0, Math.floor(filled)));
  return (
    <div
      role="img"
      aria-label={`${got} de ${slots} cartas na coleção`}
      className="pointer-events-none fixed inset-x-0 bottom-0 flex flex-wrap justify-center gap-1.5 bg-[linear-gradient(0deg,var(--navy-deep)_60%,transparent)] px-[18px] pb-3.5 pt-2.5"
    >
      {Array.from({ length: slots }, (_, index) =>
        index < got ? (
          <i key={index} className="h-[34px] w-6 rounded-md bg-paper motion-safe:animate-[game-pop_0.4s]" />
        ) : (
          <i key={index} className="h-[34px] w-6 rounded-md border border-dashed border-white/25 bg-white/7" />
        ),
      )}
    </div>
  );
}
