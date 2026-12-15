"use client";

import { useState, type CSSProperties } from "react";
import { BeltBadge } from "@/components/graduation/BeltBadge";
import type { CardArt, CardIconArt, StudyCardInfo } from "@/lib/graduation/study-cards";
import { GameIcon } from "./GameIcons";
import { isPlaceholderThumb } from "./InlineVideo";

export type StudyCardSize = "sm" | "md" | "lg";

const SIZE: Record<StudyCardSize, { box: string; art: string; icon: string; title: string }> = {
  sm: { box: "h-[190px] w-[140px] p-2.5", art: "my-1.5", icon: "size-10", title: "text-xs" },
  md: { box: "h-[268px] w-[196px] p-3.5", art: "my-2.5", icon: "size-14", title: "text-[15px]" },
  lg: { box: "h-[322px] w-[236px] p-3.5", art: "my-2.5", icon: "size-[72px]", title: "text-base" },
};

function artKey(art: CardArt): string {
  if (art.kind === "image") return `image:${art.url}`;
  if (art.kind === "video") return `video:${art.videoId}`;
  return `icon:${art.tone}:${art.icon}`;
}

function IconBlock({ art, iconClass }: { art: CardIconArt; iconClass: string }) {
  return (
    <div className={`study-card-tone-${art.tone} grid size-full place-items-center text-navy`}>
      <GameIcon name={art.icon} className={iconClass} />
    </div>
  );
}

export type StudyCardProps = {
  card: StudyCardInfo;
  size?: StudyCardSize;
  className?: string;
  style?: CSSProperties;
};

export function StudyCard({ card, size = "md", className = "", style }: StudyCardProps) {
  const dims = SIZE[size];
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const key = artKey(card.art);
  const art: CardArt = failedKey === key ? card.fallbackArt : card.art;

  let artNode;
  if (art.kind === "image") {
    // eslint-disable-next-line @next/next/no-img-element
    artNode = <img src={art.url} alt={art.alt} loading="lazy" onError={() => setFailedKey(key)} className="size-full object-cover" />;
  } else if (art.kind === "video") {
    artNode = (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`https://img.youtube.com/vi/${encodeURIComponent(art.videoId)}/hqdefault.jpg`}
        alt=""
        loading="lazy"
        onError={() => setFailedKey(key)}
        onLoad={(event) => {
          if (isPlaceholderThumb(event)) setFailedKey(key);
        }}
        // hqdefault é 4:3 com tarjas pretas; a escala corta as tarjas (o pai tem overflow-hidden).
        className="size-full scale-[1.34] object-cover"
      />
    );
  } else {
    artNode = <IconBlock art={art} iconClass={dims.icon} />;
  }

  return (
    <article
      aria-label={card.title}
      style={style}
      className={`relative flex shrink-0 flex-col justify-between overflow-hidden rounded-3xl bg-paper text-left text-ink shadow-[0_22px_40px_-12px_rgb(0_0_0/0.7)] ${dims.box} ${className}`.trim()}
    >
      <p className="truncate text-[10px] font-bold uppercase tracking-[0.16em] text-red">{card.categoryName}</p>
      <div className={`min-h-0 flex-1 overflow-hidden rounded-2xl bg-surface ${dims.art}`}>{artNode}</div>
      <h3 className={`line-clamp-3 break-words font-display font-bold leading-[1.2] ${dims.title}`}>{card.title}</h3>
      <div className="mt-2 flex items-center gap-2 rounded-lg bg-surface px-2 py-1">
        <BeltBadge beltColor={card.beltColor} compact />
        <span className="min-w-0 truncate text-[10px] font-bold uppercase tracking-[0.08em] text-muted">{card.beltName}</span>
      </div>
    </article>
  );
}
