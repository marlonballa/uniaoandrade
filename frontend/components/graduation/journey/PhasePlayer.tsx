"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  buildPhaseSteps,
  phaseStars,
  QUICK_CHALLENGE_MS,
  type JourneyPhase,
  type PhaseStep,
} from "@/lib/graduation/journey";
import type { GraduationItem } from "@/lib/graduation/types";
import { CleanYouTube } from "@/components/graduation/study/game/CleanYouTube";
import { prefersReducedMotion, type GameArt } from "./gameArt";
import { sfx } from "./gameSound";
import { DojoScene } from "./Scenes";

export type PhaseResult = { stars: 1 | 2 | 3; hits: number; tries: number; bestCombo: number };

type PhasePlayerProps = {
  art: GameArt | null;
  phase: JourneyPhase;
  phaseNumber: number;
  seed: number;
  testHref: string;
  nextLabel: string | null;
  onNextPhase: () => void;
  onBackToMap: () => void;
  onCleared: (result: PhaseResult) => void;
  /** Energia Ki da visita: cada passo, acerto e combo somam. */
  onKi: (amount: number) => void;
};

type View = "cards" | "list";

const SUBTITLE_LABEL: Record<string, string> = {
  translation: "Significado",
  answer: "Resposta",
  goal: "Meta",
};

/** Reinicia uma animação de CSS (tremida, flash) no elemento. */
function replay(element: HTMLElement | null, className: string) {
  if (!element || prefersReducedMotion()) return;
  element.classList.remove(className);
  void element.offsetWidth;
  element.classList.add(className);
}

/** Faíscas em DOM saindo do centro do elemento. */
function burst(element: HTMLElement | null, count = 10, color = "#ffcc3a") {
  if (!element || prefersReducedMotion()) return;
  const rect = element.getBoundingClientRect();
  for (let i = 0; i < count; i += 1) {
    const spark = document.createElement("i");
    spark.className = "px-burst";
    const angle = (Math.PI * 2 * i) / count;
    const distance = 40 + Math.random() * 50;
    spark.style.left = `${rect.left + rect.width / 2}px`;
    spark.style.top = `${rect.top + rect.height / 2}px`;
    spark.style.background = i % 3 ? color : "#fff";
    spark.style.setProperty("--dx", `${Math.cos(angle) * distance}px`);
    spark.style.setProperty("--dy", `${Math.sin(angle) * distance}px`);
    document.body.appendChild(spark);
    window.setTimeout(() => spark.remove(), 650);
  }
}

/** Moeda que salta do bloco "?" e cai girando, com gravidade. */
function coinPop(element: HTMLElement | null) {
  if (!element || prefersReducedMotion()) return;
  const rect = element.getBoundingClientRect();
  const coin = document.createElement("i");
  coin.className = "px-coin";
  document.body.appendChild(coin);
  let y = 0;
  let vy = -9;
  let t = 0;
  const step = () => {
    t += 1;
    vy += 0.55;
    y += vy;
    coin.style.transform = `translate(${rect.left + rect.width / 2 - 9}px, ${rect.top - 10 + y}px) scaleX(${Math.cos(t * 0.35).toFixed(2)})`;
    if (t < 34) requestAnimationFrame(step);
    else coin.remove();
  };
  requestAnimationFrame(step);
}

function StageScreen({ item, art }: { item: GraduationItem; art: GameArt | null }) {
  return (
    <div className="px-box relative aspect-video w-full overflow-hidden bg-[linear-gradient(#1c2470,#2b1d5e)]">
      {item.videoId ? (
        <CleanYouTube key={item.videoId} videoId={item.videoId} title={`Vídeo: ${item.title}`} />
      ) : item.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.imageUrl} alt={item.imageAlt || item.title} className="absolute inset-0 size-full object-contain" />
      ) : art ? (
        <>
          <DojoScene art={art} />
          <span className="px-title absolute top-2.5 left-2.5 bg-black/60 px-2 py-1.5 text-[8px]">SEM VÍDEO CADASTRADO</span>
        </>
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
  art,
  phase,
  phaseNumber,
  seed,
  testHref,
  nextLabel,
  onNextPhase,
  onBackToMap,
  onCleared,
  onKi,
}: PhasePlayerProps) {
  const steps = useMemo(() => buildPhaseSteps(phase.items, seed), [phase.items, seed]);
  const itemCount = phase.items.length;
  const [index, setIndex] = useState(0);
  const [view, setView] = useState<View>("cards");
  const [review, setReview] = useState(false);
  const [revealed, setRevealed] = useState(false);
  /** Resposta do relâmpago: id do item escolhido, "timeout" quando o tempo acaba, null antes. */
  const [answer, setAnswer] = useState<string | null>(null);
  const [score, setScore] = useState({ hits: 0, tries: 0, combo: 0, best: 0 });
  const [toReview, setToReview] = useState<string[]>([]);
  const cardRef = useRef<HTMLDivElement>(null);
  const blockRef = useRef<HTMLButtonElement>(null);
  const finished = index >= steps.length;
  const step = finished ? null : steps[index];
  const stars = phaseStars(score.hits, score.tries);

  const reported = useRef(false);
  useEffect(() => {
    if (!finished || reported.current) return;
    reported.current = true;
    sfx.clear();
    onKi(10);
    onCleared({ stars, hits: score.hits, tries: score.tries, bestCombo: score.best });
  }, [finished, onCleared, onKi, score, stars]);

  function goTo(next: number) {
    const target = Math.max(0, Math.min(steps.length, next));
    if (target > index && steps[index]?.kind === "item") onKi(3);
    if (target === 0) {
      reported.current = false;
      setScore({ hits: 0, tries: 0, combo: 0, best: 0 });
      setToReview([]);
    }
    setIndex(target);
    setRevealed(false);
    setAnswer(null);
  }

  const markForReview = useCallback((title: string) => {
    setToReview((list) => (list.includes(title) ? list : [...list, title]));
  }, []);

  const answerChallenge = useCallback(
    (choice: string, target?: HTMLElement | null) => {
      if (answer !== null || step?.kind !== "challenge") return;
      setAnswer(choice);
      const right = choice === step.answer.item.id;
      setScore((current) => {
        const combo = right ? current.combo + 1 : 0;
        return { hits: current.hits + (right ? 1 : 0), tries: current.tries + 1, combo, best: Math.max(current.best, combo) };
      });
      if (right) {
        sfx.ok();
        onKi(5 + Math.min(score.combo + 1, 5));
        replay(cardRef.current, "px-flash");
        burst(target ?? cardRef.current, 12);
      } else {
        sfx.bad();
        replay(cardRef.current, "px-shake");
        markForReview(step.answer.item.title);
      }
    },
    [answer, step, onKi, score.combo, markForReview],
  );

  // Relógio do relâmpago: acabou o tempo, conta como erro e mostra a resposta.
  useEffect(() => {
    if (step?.kind !== "challenge" || answer !== null) return;
    const timer = window.setTimeout(() => answerChallenge("timeout"), QUICK_CHALLENGE_MS);
    return () => window.clearTimeout(timer);
  }, [step, answer, answerChallenge]);

  const blockedByChallenge = step?.kind === "challenge" && answer === null;

  useEffect(() => {
    if (view !== "cards") return;
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (event.key === "ArrowRight" && !finished && !blockedByChallenge) goTo(index + 1);
      else if (event.key === "ArrowLeft" && index > 0) goTo(index - 1);
      else if (event.key === " " && !revealed && (step?.kind === "recall" || (review && step?.kind === "item"))) {
        event.preventDefault();
        reveal();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function reveal() {
    setRevealed(true);
    sfx.block();
    window.setTimeout(sfx.coin, 90);
    replay(blockRef.current, "px-qblock--hit");
    coinPop(blockRef.current);
  }

  const itemPosition =
    step?.kind === "item" ? step.position : steps.slice(0, index).filter((s) => s.kind === "item").length;

  const header = (
    <div className="mb-4 flex flex-wrap items-center gap-2.5">
      <span className="px-title text-[11px] text-[var(--px-gold)]">
        FASE {phaseNumber} · {phase.category.name.toUpperCase()}
      </span>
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
        <ol className="grid gap-3">
          {phase.items.map((entry, i) => (
            <li key={entry.item.id}>
              <button
                type="button"
                className="px-box flex w-full items-center gap-3 px-4 py-3 text-left"
                onClick={() => {
                  goTo(steps.findIndex((s) => s.kind === "item" && s.view === entry));
                  setView("cards");
                }}
              >
                <span className="px-title text-[10px] text-[var(--px-gold)]">{String(i + 1).padStart(2, "0")}</span>
                <span className="min-w-0">
                  <strong className="block text-[18px]">
                    {entry.item.title}
                    {entry.isNewInTargetBelt ? <span className="px-new ml-2">NOVO</span> : null}
                  </strong>
                  {entry.item.subtitle ? <small className="block text-[15px] text-[var(--px-muted)]">{entry.item.subtitle}</small> : null}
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
      <div className="px-box mx-auto max-w-[620px] px-5 py-7 text-center">
        <span className="px-title text-[10px] text-[var(--px-gold)]">FASE {phaseNumber} · {phase.category.name.toUpperCase()}</span>
        <h2 className="px-h1 mt-2">FASE CONCLUÍDA!</h2>
        <div className="my-5 flex justify-center gap-3.5" role="img" aria-label={`${stars} de 3 estrelas`}>
          {[0, 1, 2].map((k) => (
            <i
              key={k}
              className="px-bigstar"
              data-off={k >= stars || undefined}
              style={{ animationDelay: `${300 + k * 320}ms` }}
              onAnimationStart={() => {
                if (k < stars) sfx.star(k);
              }}
            />
          ))}
        </div>
        <div className="mb-4 grid grid-cols-3 gap-2.5">
          {[
            ["Relâmpago", score.tries ? `${score.hits}/${score.tries}` : "-"],
            ["Melhor combo", `x${score.best}`],
            ["Movimentos", String(itemCount)],
          ].map(([label, value]) => (
            <div key={label} className="bg-[#111748] px-1.5 py-2.5">
              <span className="block text-[14px] text-[var(--px-muted)]">{label}</span>
              <b className="px-title mt-1 block text-[16px] text-[var(--px-gold)]">{value}</b>
            </div>
          ))}
        </div>
        <p className="mb-5 text-[16px] text-[var(--px-muted)]">
          {toReview.length ? `Para rever: ${toReview.join(", ")}` : "Nada para rever. Mandou bem!"}
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <button type="button" className="px-btn px-btn--gold" onClick={nextLabel ? onNextPhase : onBackToMap}>
            {nextLabel ? `Seguir para ${nextLabel} ▶` : "Voltar ao mapa ▶"}
          </button>
          <Link href={testHref} className="px-btn">
            Treinar com jogos
          </Link>
          <button type="button" className="px-btn" onClick={() => goTo(0)}>
            Rever a fase
          </button>
        </div>
        <p className="mt-3 text-[14px] text-[var(--px-muted)]">
          {nextLabel ? "O aluno anda até a próxima fase no mapa." : "Falta só o chefe final: o simulado."}
        </p>
      </div>
    );
  }

  const current = step!;
  const stageItem = current.kind === "challenge" ? current.answer.item : current.view.item;
  const hideName = current.kind === "recall" || (review && current.kind === "item");

  return (
    <div className="pb-24">
      {header}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div>
          <StageScreen item={stageItem} art={art} />
          <div className="mt-4 flex items-center gap-3">
            <Pips steps={steps} index={index} />
            <span className="whitespace-nowrap text-[16px] text-[var(--px-muted)]">
              {current.kind === "recall" ? "Revisão" : `${itemPosition} de ${itemCount}`}
            </span>
          </div>
        </div>

        <div aria-live="polite" ref={cardRef}>
          {current.kind === "challenge" ? (
            <div className="px-box relative px-4 pb-4 pt-5">
              <span className="px-title absolute -top-4 left-3.5 bg-[var(--px-gold)] px-2.5 py-1 text-[10px] text-[var(--px-deep)]">
                DESAFIO RELÂMPAGO
              </span>
              <div className="px-timer mt-1" aria-hidden="true">
                <i key={index} data-stopped={answer !== null || undefined} style={{ animationDuration: `${QUICK_CHALLENGE_MS}ms` }} />
              </div>
              <p className="px-title mt-2 min-h-[22px] text-[11px] text-[var(--px-gold)]" aria-hidden="true">
                {answer === null
                  ? score.combo > 1
                    ? `COMBO x${score.combo}`
                    : ""
                  : answer === current.answer.item.id
                    ? <b key={score.combo} className="px-pop inline-block">{score.combo > 1 ? `COMBO x${score.combo}!` : "BOA!"}</b>
                    : <b className="text-[#ff8a80]">{answer === "timeout" ? "TEMPO!" : "QUASE"}</b>}
              </p>
              <h2 className="px-title my-2 text-[15px] text-white">Qual é este movimento?</h2>
              <div className="grid gap-2.5">
                {current.options.map((option) => {
                  const isAnswer = option === current.answer;
                  const result =
                    answer === null ? undefined : isAnswer ? "ok" : answer === option.item.id ? "wrong" : undefined;
                  return (
                    <button
                      key={option.item.id}
                      type="button"
                      className="px-option"
                      data-result={result}
                      disabled={answer !== null}
                      onClick={(event) => answerChallenge(option.item.id, event.currentTarget)}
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
                <p className={`mt-3 text-[17px] ${answer === current.answer.item.id ? "text-[var(--px-ok)]" : "text-[#ff8a80]"}`}>
                  {answer === current.answer.item.id
                    ? "Acertou! Siga em frente."
                    : `${answer === "timeout" ? "O tempo acabou. " : ""}Era ${current.answer.item.title}. Ele entra na lista para rever.`}
                </p>
              ) : null}
            </div>
          ) : hideName && !revealed ? (
            <div className="px-box px-4 pb-5 pt-5 text-center">
              {current.kind === "recall" ? (
                <span className="px-title text-[10px] text-[var(--px-gold)]">BLOCO SURPRESA {current.position}</span>
              ) : null}
              {current.view.item.subtitle ? <p className="mt-2 text-[19px] text-[var(--px-muted)]">{current.view.item.subtitle}</p> : null}
              <button ref={blockRef} type="button" className="px-qbox" onClick={reveal} aria-label="Revelar o nome">
                ?
              </button>
              <p className="text-[16px] text-[var(--px-muted)]">Lembre o nome e toque no bloco.</p>
            </div>
          ) : (
            <>
              <ItemDialog view={current.view} />
              {current.kind === "recall" ? (
                <div className="mt-4 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    className="px-btn"
                    onClick={() => {
                      sfx.tap();
                      markForReview(current.view.item.title);
                      goTo(index + 1);
                    }}
                  >
                    Rever depois
                  </button>
                  <button
                    type="button"
                    className="px-btn px-btn--gold"
                    onClick={() => {
                      sfx.ok();
                      onKi(4);
                      goTo(index + 1);
                    }}
                  >
                    Lembrei ▶
                  </button>
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t-4 border-[#1d2468] bg-[var(--px-deep)] px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-[1080px] items-center gap-2.5">
          <button type="button" className="px-btn" disabled={index === 0} onClick={() => goTo(index - 1)}>
            ◀ <span className="max-sm:hidden">Anterior</span>
          </button>
          <span className="min-w-0 flex-1 truncate text-center text-[16px] text-[var(--px-muted)]">
            {phase.category.name} · {current.kind === "recall" ? "revisão" : `${itemPosition}/${itemCount}`}
          </span>
          <button
            type="button"
            className="px-btn px-btn--red"
            disabled={blockedByChallenge}
            onClick={() => {
              sfx.tap();
              goTo(index + 1);
            }}
          >
            {current.kind === "challenge" ? "Continuar" : index === steps.length - 1 ? "Concluir" : current.kind === "recall" ? "Pular" : "Próximo"} ▶
          </button>
        </div>
      </div>
    </div>
  );
}

function ItemDialog({ view }: { view: Extract<PhaseStep, { kind: "item" }>["view"] }) {
  const { item, isNewInTargetBelt, originBelt } = view;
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
