"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Tela cheia do treino: fundo arcade, rolagem própria e foco no topo ao abrir. */
export function GameShell({ children, label = "Treino" }: { children: ReactNode; label?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div
      ref={ref}
      role="region"
      aria-label={label}
      tabIndex={-1}
      className="fixed inset-0 z-[60] overflow-y-auto bg-navy-deep font-sans text-white outline-none [background-image:radial-gradient(120%_80%_at_50%_-10%,var(--navy-light),transparent_60%)]"
    >
      {children}
    </div>
  );
}
