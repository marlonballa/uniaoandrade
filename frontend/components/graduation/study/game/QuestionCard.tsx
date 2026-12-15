"use client";

import { useState } from "react";
import type { StudyMedia } from "@/lib/graduation/study-types";
import { focusOnMount } from "../ExerciseShared";
import { InlineVideo } from "./InlineVideo";

export type QuestionCardProps = {
  categoryName: string;
  counter: string;
  ask: string;
  title?: string;
  media?: StudyMedia | null;
};

function QuestionImage({ url, alt }: { url: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <p role="note" className="mt-3 rounded-2xl bg-surface px-4 py-3 text-sm text-muted">
        Imagem indisponível no momento. Responda pelo que você lembra.
      </p>
    );
  }
  return (
    <div className="relative mt-3 aspect-video overflow-hidden rounded-2xl bg-navy-deep">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt={alt} onError={() => setFailed(true)} className="size-full object-contain" />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,transparent,rgb(255_255_255/0.08),transparent)] motion-safe:animate-[game-sweep_1.6s_infinite]"
      />
    </div>
  );
}

export function QuestionCard({ categoryName, counter, ask, title, media }: QuestionCardProps) {
  return (
    <section className="rounded-3xl bg-paper p-4 text-ink shadow-[0_24px_44px_-16px_rgb(0_0_0/0.8)] motion-safe:animate-[game-deal_0.45s_cubic-bezier(0.2,0.9,0.3,1)] lg:p-[22px]">
      <p className="flex items-center justify-between gap-3 text-[11px] font-bold uppercase tracking-[0.16em] text-red">
        <span className="min-w-0 truncate">{categoryName}</span>
        <span className="shrink-0 tabular-nums">{counter}</span>
      </p>
      {title ? (
        <>
          <p className="mt-2.5 text-[13px] text-muted lg:text-sm">{ask}</p>
          <h2
            ref={focusOnMount}
            tabIndex={-1}
            className="mt-1 break-words font-display text-[22px] font-bold leading-tight outline-none focus-visible:outline-none! lg:text-[28px]"
          >
            {title}
          </h2>
        </>
      ) : (
        <h2
          ref={focusOnMount}
          tabIndex={-1}
          className="mt-2.5 break-words text-[13px] font-normal text-muted outline-none focus-visible:outline-none! lg:text-sm"
        >
          {ask}
        </h2>
      )}
      {media?.kind === "image" ? <QuestionImage url={media.url} alt={media.alt} /> : null}
      {media?.kind === "video" ? <InlineVideo key={media.videoId} videoId={media.videoId} className="mt-3" /> : null}
    </section>
  );
}
