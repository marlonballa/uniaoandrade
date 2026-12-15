"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { buildPhaseSteps, type JourneyPhase, type PhaseStep } from "@/lib/graduation/journey";
import type { GraduationItem } from "@/lib/graduation/types";
import { CleanYouTube } from "@/components/graduation/study/game/CleanYouTube";
import { HeroSprite } from "./sprites";

type PhasePlayerProps = {
  phase: JourneyPhase;
  phaseNumber: number;
  belt: { main: string; tip: string };
  seed: number;
  testHref: string;
  nextLabel: string | null;
  onNextPhase: () => void;
  onBackToMap: () => void;
  onCleared: () => void;
};

type View = "cards" | "list";

const SUBTITLE_LABEL: Record<string, string> = {
  translation: "Significado",
  answer: "Resposta",
  goal: "Meta",
};

function StageScreen({ item }: { item: GraduationItem }) {
  return (
    <div className="px-box relative aspect-video w-full overflow-hidden bg-[linear-gradient(#1c2470,#2b1d5e)]">
      {item.videoId ? (
        <CleanYouTube key={item.videoId} videoId={item.videoId} title={`Vídeo: ${item.title}`} />
      ) : item.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.imageUrl} alt={item.imageAlt || item.title} className="absolute inset-0 size-full object-contain" />
      ) : (
        <span className="absolute inset-0 grid place-items-center text-[16px] text-[var(--px-muted)]">
          Sem vídeo cadastrado
        </span>
      )}
    </div>
  );
}

function Pips({ steps, index }: { steps: PhaseStep[]; index: number }) {
  if (steps.length > 14) {
    // Fase longa: barra de progresso em blocos em vez de um quadradinho por passo.
    const filled = Math.round((index / Math.max(1, steps.length - 1)) * 10);
    return (
      <div className="px-pips" aria-hidden="true">
        {Array.from({ length: 10 }, (_, i) => (
          <i key={i} data-state={i < filled ? "seen" : i === filled ? "on" : undefined} />
        ))}
      </div>
    );
  }
  return (
    <div className="px-pips" aria-hidden="true">
      {steps.map((step, i) => (
        <i
          key={i}
          data-kind={step.kind}
          data-state={i === index ? "on" : i < index ? "seen" : undefined}
        />
      ))}
    </div>
  );
}

export function PhasePlayer({
  phase,
  phaseNumber,
  belt,
  seed,
  testHref,
  nextLabel,
  onNextPhase,
  onBackToMap,
  onCleared,
}: PhasePlayerProps) {
  const steps = useMemo(() => buildPhaseSteps(phase.items, seed), [phase.items, seed]);
  const itemCount = phase.items.length;
  const [index, setIndex] = useState(0);
  const [view, setView] = useState<View>("cards");
  const [review, setReview] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const finished = index >= steps.length;
  const step = finished ? null : steps[index];

  useEffect(() => {
    if (finished) onCleared();
  }, [finished, onCleared]);

  function goTo(next: number) {
    setIndex(Math.max(0, Math.min(steps.length, next)));
    setRevealed(false);
    setAnswer(null);
  }

  const blockedByChallenge = step?.kind === "challenge" && answer === null;

  useEffect(() => {
    if (view !== "cards") return;
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (event.key === "ArrowRight" && !finished && !blockedByChallenge) goTo(index + 1);
      else if (event.key === "ArrowLeft" && index > 0) goTo(index - 1);
      else if (event.key === " " && review && !revealed && step?.kind === "item") {
        event.preventDefault();
        setRevealed(true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const itemPosition = step?.kind === "item" ? step.position : steps.slice(0, index).filter((s) => s.kind === "item").length;

  const header = (
    <div className="mb-4 flex flex-wrap items-center gap-2.5">
      <span className="px-title text-[11px] text-[var(--px-gold)]">FASE {phaseNumber}</span>
      <div className="inline-flex gap-1" role="group" aria-label="Como ver">
        <button type="button" className="px-chip" aria-pressed={view === "cards"} onClick={() => setView("cards")}>
          Um por vez
        </button>
        <button type="button" className="px-chip" aria-pressed={view === "list"} onClick={() => setView("list")}>
          Lista
        </button>
      </div>
      {view === "cards" ? (
        <button
          type="button"
          className="px-chip"
          aria-pressed={review}
          onClick={() => {
            setReview((value) => !value);
            setRevealed(false);
          }}
        >
          <i className="px-switch" aria-hidden="true" />
          Modo revisão
        </button>
      ) : null}
      <button type="button" className="px-chip ml-auto" onClick={onBackToMap}>
        ◀ Mapa
      </button>
    </div>
  );

  if (view === "list") {
    return (
      <div>
        {header}
        <h2 className="px-h1 mb-4">{phase.category.name.toUpperCase()}</h2>
        <ol className="grid gap-3">
          {phase.items.map((view, i) => (
            <li key={view.item.id}>
              <button
                type="button"
                className="px-box flex w-full items-center gap-3 px-4 py-3 text-left"
                onClick={() => {
                  goTo(steps.findIndex((s) => s.kind === "item" && s.view === view));
                  setView("cards");
                }}
              >
                <span className="px-title text-[10px] text-[var(--px-gold)]">{String(i + 1).padStart(2, "0")}</span>
                <span className="min-w-0">
                  <strong className="block text-[18px]">
                    {view.item.title}
                    {view.isNewInTargetBelt ? <span className="px-new ml-2">NOVO</span> : null}
                  </strong>
                  {view.item.subtitle ? <small className="block text-[15px] text-[var(--px-muted)]">{view.item.subtitle}</small> : null}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    );
  }

  if (finished) {
    return (
      <div className="mx-auto max-w-[560px] py-4 text-center">
        <div className="px-clear relative mx-auto w-[72px]" aria-hidden="true">
          <HeroSprite belt={belt} className="px-clear__hero w-[72px]" />
          {[0, 1, 2, 3, 4, 5].map((n) => (
            <span key={n} className="px-clear__spark" style={{ "--i": n } as CSSProperties} />
          ))}
        </div>
        <h2 ref={headingRef} className="px-title mt-3 text-[clamp(18px,4vw,28px)] text-[var(--px-gold)] [text-shadow:4px_4px_0_#000]">
          FASE COMPLETA!
        </h2>
        <p className="mx-auto mt-2 max-w-[44ch] text-[18px] text-[var(--px-muted)]">
          Você viu {itemCount === 1 ? "o movimento" : `os ${itemCount} movimentos`} de {phase.category.name}. Confira se ficou com o teste da fase.
        </p>
        <div className="mt-6 grid gap-4 text-left">
          <Link href={testHref} className="px-box flex items-center gap-3 bg-[#232b7c] px-5 py-4">
            <span className="text-[var(--px-gold)]" aria-hidden="true">▶</span>
            <span>
              <strong className="block text-[20px]">Testar {phase.category.name}</strong>
              <small className="text-[16px] text-[var(--px-muted)]">Perguntas só desta fase, nos jogos do treino.</small>
            </span>
          </Link>
          <button type="button" className="px-box flex items-center gap-3 px-5 py-4 text-left" onClick={nextLabel ? onNextPhase : onBackToMap}>
            <span className="text-[var(--px-gold)]" aria-hidden="true">▶</span>
            <span>
              <strong className="block text-[20px]">{nextLabel ? `Próxima fase: ${nextLabel}` : "Voltar ao mapa"}</strong>
              <small className="text-[16px] text-[var(--px-muted)]">
                {nextLabel ? "O personagem anda até ela no mapa." : "Falta só o chefe final: o simulado."}
              </small>
            </span>
          </button>
          <button type="button" className="px-box flex items-center gap-3 px-5 py-4 text-left" onClick={() => goTo(0)}>
            <span className="text-[var(--px-gold)]" aria-hidden="true">▶</span>
            <span>
              <strong className="block text-[20px]">Rever a fase</strong>
              <small className="text-[16px] text-[var(--px-muted)]">Do primeiro movimento.</small>
            </span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="pb-24">
      {header}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div>
          <StageScreen item={step!.kind === "item" ? step!.view.item : step!.answer.item} />
          <div className="mt-4 flex items-center gap-3">
            <Pips steps={steps} index={index} />
            <span className="whitespace-nowrap text-[16px] text-[var(--px-muted)]">
              {itemPosition} de {itemCount}
            </span>
          </div>
        </div>

        <div aria-live="polite">
          {step!.kind === "challenge" ? (
            <div className="px-box relative px-4 pb-4 pt-5">
              <span className="px-title absolute -top-4 left-3.5 bg-[var(--px-gold)] px-2.5 py-1 text-[10px] text-[var(--px-deep)]">
                DESAFIO RELÂMPAGO
              </span>
              <h2 className="px-title my-2 text-[15px] text-white">Qual é este movimento?</h2>
              <div className="grid gap-2.5">
                {step!.options.map((option) => {
                  const isAnswer = option === step!.answer;
                  const result =
                    answer === null ? undefined : isAnswer ? "ok" : answer === option.item.id ? "wrong" : undefined;
                  return (
                    <button
                      key={option.item.id}
                      type="button"
                      className="px-option"
                      data-result={result}
                      disabled={answer !== null}
                      onClick={() => setAnswer(option.item.id)}
                    >
                      <span>{option.item.title}</span>
                      {result ? (
                        <span aria-hidden="true" className="px-option__mark">
                          {result === "ok" ? "✓" : "✗"}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
              {answer !== null ? (
                <p className={`mt-3 text-[17px] ${answer === step!.answer.item.id ? "text-[var(--px-ok)]" : "text-[#ff8a80]"}`}>
                  {answer === step!.answer.item.id
                    ? "Acertou! Siga em frente."
                    : `Era ${step!.answer.item.title}. Ele volta no teste da fase.`}
                </p>
              ) : null}
            </div>
          ) : review && !revealed ? (
            <button type="button" className="px-qblock" onClick={() => setRevealed(true)}>
              <b className="px-title mb-2.5 block text-[28px]">?</b>
              Que movimento é esse?
              <small className="mt-1 block font-normal">Tente lembrar e toque no bloco</small>
            </button>
          ) : (
            <ItemDialog step={step as Extract<PhaseStep, { kind: "item" }>} />
          )}
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t-4 border-[#1d2468] bg-[var(--px-deep)] px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-[1080px] items-center gap-2.5">
          <button type="button" className="px-btn" disabled={index === 0} onClick={() => goTo(index - 1)}>
            ◀ <span className="max-sm:hidden">Anterior</span>
          </button>
          <span className="min-w-0 flex-1 truncate text-center text-[16px] text-[var(--px-muted)]">
            {phase.category.name} · {itemPosition}/{itemCount}
          </span>
          <button type="button" className="px-btn px-btn--red" disabled={blockedByChallenge} onClick={() => goTo(index + 1)}>
            {step!.kind === "challenge" ? "Continuar" : index === steps.length - 1 ? "Concluir" : "Próximo"} ▶
          </button>
        </div>
      </div>
    </div>
  );
}

function ItemDialog({ step }: { step: Extract<PhaseStep, { kind: "item" }> }) {
  const { item, isNewInTargetBelt, originBelt } = step.view;
  const subtitleLabel = item.answerType ? SUBTITLE_LABEL[item.answerType] : undefined;
  const answerItems = item.answerItems ?? [];
  return (
    <div className="px-box relative px-4 pb-4 pt-5">
      <span className="px-title absolute -top-4 left-3.5 bg-[var(--px-red)] px-2.5 py-1 text-[10px] text-white">MESTRE</span>
      <h2 className="px-title my-1.5 text-[clamp(15px,2.2vw,20px)] text-white">
        {item.title}
        {isNewInTargetBelt ? <span className="px-new ml-2">NOVO</span> : null}
      </h2>
      {!isNewInTargetBelt ? (
        <p className="text-[15px] text-[var(--px-muted)]">Vem da faixa {originBelt.name}</p>
      ) : null}
      {item.subtitle ? (
        <p className="mt-2 text-[21px] text-[var(--px-gold)]">
          {subtitleLabel ? <span className="mr-1.5 text-[15px] text-[var(--px-muted)]">{subtitleLabel}:</span> : null}“{item.subtitle}”
        </p>
      ) : null}
      {answerItems.length > 0 ? (
        <ol className={`mt-3 grid gap-1 pl-6 text-[17px] marker:text-[var(--px-gold)] ${item.answerType === "set" ? "list-disc" : "list-decimal"}`}>
          {answerItems.map((entry, i) => (
            <li key={`${i}-${entry}`}>{entry}</li>
          ))}
        </ol>
      ) : null}
      {item.notes ? (
        <div className="mt-3 border-t-[3px] border-dashed border-[var(--px-edge)] pt-2.5 text-[17px]">
          <b className="text-[var(--px-muted)]">O que observar:</b> {item.notes}
        </div>
      ) : null}
    </div>
  );
}
