"use client";

import { useState, type SyntheticEvent } from "react";
import { GameIcon } from "./GameIcons";

/**
 * Vídeos removidos/privados não disparam onError: o YouTube devolve um placeholder 120x90.
 * Trata essa miniatura minúscula como falha.
 */
export function isPlaceholderThumb(event: SyntheticEvent<HTMLImageElement>): boolean {
  return event.currentTarget.naturalWidth <= 120;
}

/** Miniatura com botão de play; ao tocar, vira o vídeo (mudo, autoplay) no mesmo quadro. */
export function InlineVideo({ videoId, title = "Vídeo da técnica", className = "" }: { videoId: string; title?: string; className?: string }) {
  const [playing, setPlaying] = useState(false);
  const [thumbFailed, setThumbFailed] = useState(false);
  const id = encodeURIComponent(videoId);

  return (
    <div className={`relative aspect-video w-full overflow-hidden rounded-2xl bg-navy-deep ${className}`.trim()}>
      {playing ? (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${id}?rel=0&autoplay=1&mute=1&playsinline=1`}
          title={title}
          allow="autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
          className="absolute inset-0 size-full border-0"
        />
      ) : (
        <>
          {!thumbFailed ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`https://img.youtube.com/vi/${id}/hqdefault.jpg`}
              alt=""
              loading="lazy"
              onError={() => setThumbFailed(true)}
              onLoad={(event) => {
                if (isPlaceholderThumb(event)) setThumbFailed(true);
              }}
              className="absolute inset-0 size-full object-cover"
            />
          ) : null}
          <button
            type="button"
            onClick={() => setPlaying(true)}
            aria-label={`Reproduzir: ${title}`}
            className="absolute inset-0 grid place-items-center bg-black/25 text-white focus-visible:outline-2! focus-visible:outline-offset-[-4px]! focus-visible:outline-paper!"
          >
            <span className="grid size-16 place-items-center rounded-full bg-red shadow-[0_5px_0_var(--red-deep)]">
              <GameIcon name="play" className="size-8" />
            </span>
          </button>
        </>
      )}
    </div>
  );
}
