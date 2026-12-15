"use client";

import { useEffect, useRef, useState } from "react";
import { GameButton } from "./GameButton";
import { InlineVideo } from "./InlineVideo";

export type FeedbackSheetProps = {
  open: boolean;
  correctLabel: string;
  videoId: string | null;
  onContinue(): void;
};

export function FeedbackSheet({ open, correctLabel, videoId, onContinue }: FeedbackSheetProps) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const [showVideo, setShowVideo] = useState(false);
  const continueCallback = useRef<() => void>(() => {});

  const continued = useRef(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (!open) setShowVideo(false);
  }

  const handleContinue = () => {
    if (continued.current) return;
    continued.current = true;
    setShowVideo(false);
    onContinue();
  };

  useEffect(() => {
    continueCallback.current = handleContinue;
  });

  useEffect(() => {
    if (!open) return;
    continued.current = false;
    bodyRef.current?.querySelector<HTMLButtonElement>("[data-continue]")?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || event.repeat || event.defaultPrevented) return;
      const target = event.target instanceof Element ? event.target : null;
      const interactive = target?.closest("button, a, input, textarea, select, summary, iframe, [role='button'], [contenteditable]");
      // Botões/links próprios (vídeo, play) tratam o próprio Enter; só o Continuar ou o corpo da página disparam.
      if (interactive && !interactive.hasAttribute("data-continue")) return;
      event.preventDefault();
      continueCallback.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div
      role="alert"
      aria-hidden={!open}
      inert={!open}
      className={`fixed inset-x-0 bottom-0 z-[70] border-t-2 border-white/15 bg-navy px-[18px] pb-[22px] pt-[18px] transition-transform duration-[280ms] ease-[cubic-bezier(0.2,0.9,0.3,1)] motion-reduce:transition-none ${open ? "translate-y-0" : "translate-y-full"}`}
    >
      <div ref={bodyRef} className="mx-auto grid max-w-[1000px] gap-2.5 lg:grid-cols-[1fr_auto] lg:items-center">
        <div className="min-w-0">
          <h3 className="border-l-4 border-red pl-2.5 font-display text-lg font-black text-paper">Quase!</h3>
          <p className="mt-1 break-words text-sm text-white/85">
            Resposta certa: <strong className="font-bold text-white">{correctLabel}</strong>
          </p>
          {videoId ? (
            showVideo && open ? (
              <InlineVideo key={videoId} videoId={videoId} className="mt-3 max-w-md" />
            ) : (
              <button
                type="button"
                onClick={() => setShowVideo(true)}
                className="mt-2 inline-flex min-h-11 items-center text-sm font-bold text-gold underline underline-offset-4 focus-visible:outline-2! focus-visible:outline-offset-2! focus-visible:outline-paper!"
              >
                Ver vídeo da técnica
              </button>
            )
          ) : null}
        </div>
        <GameButton variant="gold" size="lg" data-continue="" onClick={handleContinue} className="lg:w-auto lg:px-10">
          Continuar
        </GameButton>
      </div>
    </div>
  );
}
