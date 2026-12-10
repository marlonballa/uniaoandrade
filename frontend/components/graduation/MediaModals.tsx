"use client";

import { useEffect, useId, useRef } from "react";

type YouTubeEmbedModalProps = {
  videoId: string;
  title: string;
  onClose: () => void;
};

type ImageLightboxModalProps = {
  src: string;
  alt: string;
  onClose: () => void;
};

function CloseIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

function ExternalLinkIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M14 5h5v5" />
      <path d="M10 14 19 5" />
      <path d="M19 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h4" />
    </svg>
  );
}

function useModalBehavior(onClose: () => void) {
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      previouslyFocused?.focus();
    };
  }, [onClose]);

  return closeButtonRef;
}

export function YouTubeEmbedModal({ videoId, title, onClose }: YouTubeEmbedModalProps) {
  const titleId = useId();
  const closeButtonRef = useModalBehavior(onClose);
  const encodedVideoId = encodeURIComponent(videoId);
  const embedUrl = `https://www.youtube-nocookie.com/embed/${encodedVideoId}?rel=0`;
  const watchUrl = `https://www.youtube.com/watch?v=${encodedVideoId}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy-deep/90 p-4 backdrop-blur-sm sm:p-6 motion-safe:animate-[lightbox-in_0.22s_cubic-bezier(0.16,1,0.3,1)]"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-4xl overflow-hidden rounded-2xl border border-white/15 bg-navy-deep text-paper shadow-[0_24px_60px_oklch(0.05_0.02_264/0.55)]">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.16em] text-red">
              Vídeo de referência
            </p>
            <h2
              id={titleId}
              className="mt-1 font-display text-base leading-snug text-paper sm:text-lg"
            >
              {title}
            </h2>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Fechar vídeo"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/20 text-paper transition-colors hover:border-red hover:text-red"
          >
            <CloseIcon />
          </button>
        </div>

        <div className="bg-navy-deep p-3 sm:p-5">
          <div className="aspect-video w-full overflow-hidden rounded-xl border border-white/10 bg-navy-deep">
            <iframe
              src={embedUrl}
              title={`Vídeo demonstrativo: ${title}`}
              className="h-full w-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-5 py-3.5 sm:px-6">
          <a
            href={watchUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 font-sans text-sm font-semibold text-paper transition-colors hover:text-red"
          >
            <span>Abrir no YouTube</span>
            <ExternalLinkIcon />
          </a>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/20 px-4 py-2 font-sans text-xs font-semibold text-white/85 transition-colors hover:border-white/45 hover:text-paper"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}

export function ImageLightboxModal({ src, alt, onClose }: ImageLightboxModalProps) {
  const captionId = useId();
  const closeButtonRef = useModalBehavior(onClose);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy-deep/92 p-4 backdrop-blur-sm sm:p-6 motion-safe:animate-[lightbox-in_0.22s_cubic-bezier(0.16,1,0.3,1)]"
      role="dialog"
      aria-modal="true"
      aria-labelledby={captionId}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-4xl overflow-hidden rounded-2xl border border-white/15 bg-navy-deep text-paper shadow-[0_24px_60px_oklch(0.05_0.02_264/0.55)]">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.16em] text-red">
              Imagem de referência
            </p>
            <h2
              id={captionId}
              className="mt-1 font-display text-base leading-snug text-paper sm:text-lg"
            >
              {alt}
            </h2>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Fechar imagem"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/20 text-paper transition-colors hover:border-red hover:text-red"
          >
            <CloseIcon />
          </button>
        </div>

        <div className="flex items-center justify-center bg-navy-deep p-4 sm:p-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={alt}
            className="max-h-[75vh] w-auto max-w-full rounded-xl border border-white/10 bg-paper object-contain"
          />
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-white/10 px-5 py-3.5 sm:px-6">
          <p className="font-sans text-xs leading-relaxed text-white/70">{alt}</p>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-xl border border-white/20 px-4 py-2 font-sans text-xs font-semibold text-white/85 transition-colors hover:border-white/45 hover:text-paper"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
