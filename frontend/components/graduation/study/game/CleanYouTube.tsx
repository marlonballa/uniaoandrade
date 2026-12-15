"use client";

import { useEffect, useRef, useState } from "react";
import { GameIcon } from "./GameIcons";

/** Tempo que o YouTube leva para esconder o título depois que o vídeo começa a tocar. */
const TITLE_FADE_MS = 2600;
/** Se o player não avisar que começou (rede lenta, API bloqueada), mostra o vídeo assim mesmo. */
const REVEAL_FALLBACK_MS = 7000;

const PLAYER_STATE_PLAYING = 1;

/**
 * Vídeo do YouTube sem a interface do YouTube: sem barra de controles, sem título,
 * sem "Mais vídeos" e sem logo. O iframe fica coberto (o mouse nunca chega nele,
 * então a interface de hover não aparece), toca mudo em loop e fica escondido atrás
 * da miniatura até o título inicial sumir. Tocar no vídeo pausa; pausado, volta a
 * miniatura com o botão de play, porque o YouTube mostra sugestões quando pausa.
 *
 * Preenche o elemento pai (que precisa ser `relative` e `overflow-hidden`).
 */
export function CleanYouTube({ videoId, title, className = "" }: { videoId: string; title: string; className?: string }) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [revealed, setRevealed] = useState(false);
  const [paused, setPaused] = useState(false);
  const id = encodeURIComponent(videoId);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    let revealTimer: ReturnType<typeof setTimeout> | null = null;
    let started = false;
    const fallback = setTimeout(() => setRevealed(true), REVEAL_FALLBACK_MS);

    function listen() {
      frame?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: videoId, channel: "widget" }), "*");
    }

    function onMessage(event: MessageEvent) {
      if (event.source !== frame?.contentWindow || typeof event.data !== "string") return;
      let data: { event?: string; info?: unknown };
      try {
        data = JSON.parse(event.data);
      } catch {
        return;
      }
      const state =
        data.event === "onStateChange"
          ? data.info
          : data.event === "infoDelivery" && data.info && typeof data.info === "object"
            ? (data.info as { playerState?: unknown }).playerState
            : undefined;
      if (state === PLAYER_STATE_PLAYING && !started) {
        started = true;
        revealTimer = setTimeout(() => setRevealed(true), TITLE_FADE_MS);
      }
    }

    window.addEventListener("message", onMessage);
    frame.addEventListener("load", listen);
    listen();
    return () => {
      window.removeEventListener("message", onMessage);
      frame.removeEventListener("load", listen);
      clearTimeout(fallback);
      if (revealTimer) clearTimeout(revealTimer);
    };
  }, [videoId]);

  function command(func: "playVideo" | "pauseVideo") {
    frameRef.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args: [] }), "*");
  }

  function toggle() {
    if (paused) {
      command("playVideo");
      setPaused(false);
    } else {
      command("pauseVideo");
      setPaused(true);
    }
  }

  const params = new URLSearchParams({
    autoplay: "1",
    mute: "1",
    controls: "0",
    disablekb: "1",
    fs: "0",
    iv_load_policy: "3",
    loop: "1",
    playlist: videoId,
    playsinline: "1",
    rel: "0",
    enablejsapi: "1",
  });
  const covered = !revealed || paused;

  return (
    <div className={`absolute inset-0 overflow-hidden bg-navy-deep ${className}`.trim()}>
      <iframe
        ref={frameRef}
        src={`https://www.youtube-nocookie.com/embed/${id}?${params.toString()}`}
        title={title}
        allow="autoplay; encrypted-media"
        tabIndex={-1}
        className="pointer-events-none absolute inset-0 size-full border-0"
      />
      {/* Capa: miniatura enquanto carrega e enquanto está pausado. */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 transition-opacity duration-300 motion-reduce:transition-none ${covered ? "opacity-100" : "opacity-0"}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`https://img.youtube.com/vi/${id}/hqdefault.jpg`} alt="" className="size-full scale-[1.34] object-cover" />
        {!revealed && !paused ? (
          <span className="absolute inset-0 grid place-items-center bg-black/30">
            <span className="size-10 animate-spin rounded-full border-4 border-white/30 border-t-white motion-reduce:animate-none" />
          </span>
        ) : null}
      </div>
      <button
        type="button"
        onClick={toggle}
        aria-label={paused ? `Continuar: ${title}` : `Pausar: ${title}`}
        className="absolute inset-0 grid place-items-center text-white focus-visible:outline-2! focus-visible:outline-offset-[-4px]! focus-visible:outline-paper!"
      >
        {paused ? (
          <span className="grid size-14 place-items-center rounded-full bg-red shadow-[0_5px_0_var(--red-deep)]">
            <GameIcon name="play" className="size-7" />
          </span>
        ) : null}
      </button>
    </div>
  );
}
