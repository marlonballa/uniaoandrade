const COLORS = ["bg-gold", "bg-red", "bg-ok", "bg-paper"] as const;

/** Confete decorativo; só existe com movimento permitido. */
export function Confetti({ pieces = 36 }: { pieces?: number }) {
  const count = Math.max(0, Math.min(80, Math.floor(pieces)));
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[90] hidden overflow-hidden motion-safe:block">
      {Array.from({ length: count }, (_, index) => (
        <i
          key={index}
          className={`absolute -top-5 h-3.5 w-2 ${COLORS[index % COLORS.length]} motion-safe:animate-[game-fall_1.8s_linear_forwards]`}
          style={{
            left: `${(index * 37) % 100}%`,
            animationDelay: `${(index % 9) * 0.12}s`,
            animationDuration: `${1.6 + (index % 5) * 0.25}s`,
          }}
        />
      ))}
    </div>
  );
}
