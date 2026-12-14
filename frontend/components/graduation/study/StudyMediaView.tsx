"use client";

import { useState } from "react";
import { ImageLightboxModal, YouTubeEmbedModal } from "@/components/graduation/MediaModals";
import type { StudyMedia } from "@/lib/graduation/study-types";
import { PlayIcon } from "./ExerciseShared";

type StudyMediaViewProps = {
  media: StudyMedia;
  size: "prompt" | "option";
  /** Rótulo usado no título do modal de vídeo. */
  label?: string;
  /** Miniatura sem botão de play (o pai fornece o controle). */
  bare?: boolean;
};

export default function StudyMediaView({ media, size, label, bare = false }: StudyMediaViewProps) {
  const [open, setOpen] = useState(false);

  if (media.kind === "image") {
    const imageClass =
      size === "prompt"
        ? "aspect-[2/1] w-full rounded-xl border border-line bg-surface object-contain"
        : "aspect-video w-full rounded-lg bg-surface object-cover";
    return (
      <>
        <div className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={media.url} alt={media.alt} className={imageClass} />
          {bare ? null : (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                setOpen(true);
              }}
              aria-label={`Ampliar imagem: ${media.alt}`}
              className="absolute inset-0 min-h-[44px] min-w-[44px] rounded-[inherit] focus-visible:outline focus-visible:outline-2 focus-visible:outline-navy"
            />
          )}
        </div>
        {open ? (
          <ImageLightboxModal src={media.url} alt={media.alt} onClose={() => setOpen(false)} />
        ) : null}
      </>
    );
  }

  const id = encodeURIComponent(media.videoId);
  if (size === "prompt") {
    return (
      <div className="aspect-[2/1] w-full overflow-hidden rounded-xl border border-line bg-navy-deep">
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${id}?rel=0`}
          title={label ? `Vídeo: ${label}` : "Vídeo do movimento"}
          className="h-full w-full border-0"
          allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          loading="lazy"
        />
      </div>
    );
  }

  return (
    <>
      <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-navy-deep">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`https://img.youtube.com/vi/${id}/hqdefault.jpg`}
          alt=""
          className="h-full w-full object-cover"
          loading="lazy"
        />
        {bare ? null : (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            setOpen(true);
          }}
          aria-label="Assistir ao vídeo"
          className="absolute bottom-1.5 right-1.5 flex h-11 w-11 items-center justify-center rounded-full bg-navy-deep/85 text-paper transition-colors hover:bg-navy"
        >
          <PlayIcon />
        </button>
        )}
      </div>
      {open ? (
        <YouTubeEmbedModal
          videoId={media.videoId}
          title={label ?? "Vídeo do movimento"}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
