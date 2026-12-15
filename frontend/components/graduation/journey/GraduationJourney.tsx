"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { BELT_PIXEL_COLORS, buildJourneyPhases } from "@/lib/graduation/journey";
import { loadStoredCurriculum, subscribeCurriculumChanges } from "@/lib/graduation/storage";
import type { GraduationBelt, GraduationCurriculum } from "@/lib/graduation/types";
import type { GraduationPersistenceMode } from "@/lib/graduation/db";
import { biomeForBelt } from "@/lib/graduation/journey-art";
import { hashText, useGameArt } from "./gameArt";
import { stopMusic, toggleMusic, toggleSound, useGameSound, sfx } from "./gameSound";
import { PhasePlayer, type PhaseResult } from "./PhasePlayer";
import { PixelMap, type MapStop } from "./PixelMap";
import { DuelScene, TitleScene, WorldScenery } from "./Scenes";
import { pixelFontClasses } from "./pixelFonts";

type Step = "world" | "menu" | "map" | "phase";

type GraduationJourneyProps = {
  initialCurriculum: GraduationCurriculum;
  persistenceMode?: GraduationPersistenceMode;
  initialBeltSlug?: string;
};

const STEP_PARAM: Record<Step, string> = { world: "", menu: "menu", map: "mapa", phase: "fase" };

const NARROW_QUERY = "(max-width: 760px)";
function subscribeNarrow(callback: () => void) {
  const query = window.matchMedia(NARROW_QUERY);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}
const readNarrow = () => window.matchMedia(NARROW_QUERY).matches;

function PixelBelt({ belt, className = "" }: { belt: GraduationBelt; className?: string }) {
  const colors = BELT_PIXEL_COLORS[belt.beltColor] ?? BELT_PIXEL_COLORS.white;
  return (
    <i
      aria-hidden="true"
      className={`px-belt ${className}`.trim()}
      style={{
        background: `linear-gradient(90deg, ${colors.main} 75%, ${colors.tip} 0)`,
        ["--knot" as string]: colors.main,
      }}
    />
  );
}

export default function GraduationJourney({
  initialCurriculum,
  persistenceMode = "database",
  initialBeltSlug,
}: GraduationJourneyProps) {
  const [localCurriculum, setLocalCurriculum] = useState(initialCurriculum);
  const curriculum = persistenceMode === "database" ? initialCurriculum : localCurriculum;
  const belts = useMemo(() => [...curriculum.belts].sort((a, b) => a.order - b.order), [curriculum.belts]);
  const validInitial = belts.some((belt) => belt.slug === initialBeltSlug) ? initialBeltSlug! : null;

  const [beltSlug, setBeltSlug] = useState<string | null>(validInitial);
  const [step, setStep] = useState<Step>(validInitial ? "menu" : "world");
  const [onlyNew, setOnlyNew] = useState(false);
  const [mapAt, setMapAt] = useState(0);
  const [phaseIndex, setPhaseIndex] = useState(0);
  const [cleared, setCleared] = useState<Set<string>>(() => new Set());
  const [phaseRun, setPhaseRun] = useState(0);
  /** Abertura só para quem chega sem faixa escolhida. */
  const [showTitle, setShowTitle] = useState(!validInitial);
  /** Ki, estrelas e fase recém-concluída valem só nesta visita: nada é salvo. */
  const [ki, setKi] = useState(0);
  const [stars, setStars] = useState<Record<string, number>>({});
  const [justCleared, setJustCleared] = useState<number | null>(null);
  const art = useGameArt();
  const sound = useGameSound();
  useEffect(() => stopMusic, []);
  const addKi = useCallback((amount: number) => setKi((value) => Math.min(100, value + amount)), []);
  const totalStars = Object.values(stars).reduce((sum, value) => sum + value, 0);
  const helpRef = useRef<HTMLDialogElement>(null);
  const mainRef = useRef<HTMLDivElement>(null);
  const narrow = useSyncExternalStore(subscribeNarrow, readNarrow, () => false);

  useEffect(() => {
    if (persistenceMode !== "local") return;
    queueMicrotask(() => setLocalCurriculum(loadStoredCurriculum(initialCurriculum)));
    return subscribeCurriculumChanges(initialCurriculum, setLocalCurriculum);
  }, [initialCurriculum, persistenceMode]);

  const belt = belts.find((entry) => entry.slug === beltSlug) ?? null;
  const beltColors = belt ? BELT_PIXEL_COLORS[belt.beltColor] ?? BELT_PIXEL_COLORS.white : BELT_PIXEL_COLORS.white;
  const phases = useMemo(
    () => (belt ? buildJourneyPhases(curriculum, belt.slug, { onlyNew }) : []),
    [curriculum, belt, onlyNew],
  );
  const totals = useMemo(() => {
    if (!belt) return { items: 0, fresh: 0 };
    const all = buildJourneyPhases(curriculum, belt.slug);
    return {
      items: all.reduce((sum, phase) => sum + phase.items.length, 0),
      fresh: all.reduce((sum, phase) => sum + phase.newCount, 0),
    };
  }, [curriculum, belt]);

  /** Etapa e faixa na URL: o botão voltar do celular volta uma etapa. */
  const navigate = useCallback((next: Step, nextBelt: string | null, push = true) => {
    setStep(next);
    setBeltSlug(nextBelt);
    const params = new URLSearchParams();
    if (nextBelt) params.set("faixa", nextBelt);
    if (STEP_PARAM[next]) params.set("etapa", STEP_PARAM[next]);
    const url = `${window.location.pathname}${params.size ? `?${params}` : ""}`;
    if (push) window.history.pushState({ graduationStep: next }, "", url);
    else window.history.replaceState({ graduationStep: next }, "", url);
    mainRef.current?.scrollIntoView({ block: "start" });
  }, []);

  useEffect(() => {
    function onPop() {
      const params = new URLSearchParams(window.location.search);
      const slug = params.get("faixa");
      const validSlug = slug && belts.some((entry) => entry.slug === slug) ? slug : null;
      const etapa = params.get("etapa");
      const next: Step = !validSlug ? "world" : etapa === "mapa" || etapa === "fase" ? "map" : "menu";
      setBeltSlug(validSlug);
      setStep(next);
    }
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [belts]);

  const markCleared = useCallback(
    (result: PhaseResult) => {
      const id = phases[phaseIndex]?.category.id;
      if (!id) return;
      setCleared((current) => (current.has(id) ? current : new Set(current).add(id)));
      setStars((current) => ({ ...current, [id]: Math.max(current[id] ?? 0, result.stars) }));
      setJustCleared(phaseIndex);
    },
    [phases, phaseIndex],
  );
  const biome = belt ? biomeForBelt(belt.beltColor) : biomeForBelt("green");

  const treinarHref = belt ? `/graduacao/treinar?faixa=${encodeURIComponent(belt.slug)}` : "/graduacao/treinar";
  const simuladoHref = `${treinarHref}${belt ? "&" : "?"}modo=simulado`;

  const crumbs: { step: Step; label: string; enabled: boolean }[] = [
    { step: "world", label: belt ? belt.name : "Mundo", enabled: true },
    { step: "menu", label: "Menu", enabled: Boolean(belt) },
    { step: "map", label: "Mapa", enabled: Boolean(belt) },
    { step: "phase", label: step === "phase" ? phases[phaseIndex]?.category.name ?? "Fase" : "Fase", enabled: step === "phase" },
  ];

  const stops: MapStop[] = [
    ...phases.map((phase, index) => ({
      key: phase.category.id,
      label: phase.category.name,
      ariaLabel: `Fase ${index + 1}: ${phase.category.name}, ${phase.items.length} ${phase.items.length === 1 ? "movimento" : "movimentos"}${
        cleared.has(phase.category.id) ? ", concluída" : ""
      }`,
      done: cleared.has(phase.category.id),
    })),
    { key: "simulado", label: "Simulado", ariaLabel: "Chefe final: simulado", done: false, boss: true },
  ];
  const at = Math.min(mapAt, stops.length - 1);
  const selectedPhase = at < phases.length ? phases[at] : null;

  return (
    <section className={`${pixelFontClasses} pixel-ui min-h-[80svh] pt-16 lg:pt-[72px]`} aria-label="Central de graduação">
      <div className="border-b-4 border-[#1d2468] bg-[var(--px-deep)]">
        <div className="mx-auto flex max-w-[1080px] flex-wrap items-center gap-2.5 px-4 py-2.5">
          <span className="px-title text-[11px] text-[var(--px-gold)]">GRADUAÇÃO</span>
          <nav aria-label="Etapas" className="flex flex-wrap gap-1.5">
            {crumbs.map((crumb, index) => (
              <button
                key={crumb.step}
                type="button"
                className="px-chip"
                aria-current={step === crumb.step ? "step" : undefined}
                disabled={!crumb.enabled || step === crumb.step}
                onClick={() => navigate(crumb.step, crumb.step === "world" ? beltSlug : beltSlug)}
              >
                {index === 0 && belt ? <PixelBelt belt={belt} className="!h-2 !w-5 after:!hidden" /> : <span>{index + 1}</span>}
                <span className={step === crumb.step ? "" : "max-sm:hidden"}>{crumb.label}</span>
              </button>
            ))}
          </nav>
          <span className="flex-1" />
          <span className="px-chip !gap-1.5" title="Energia Ki desta visita" aria-label={`Energia Ki: ${ki} de 100`}>
            <span className="px-title text-[8px] text-[#7cf3ff]" aria-hidden="true">KI</span>
            <span className="px-ki" aria-hidden="true">
              <i style={{ width: `${ki}%` }} />
            </span>
          </span>
          <span className="px-chip" title="Estrelas desta visita" aria-label={`${totalStars} estrelas`}>
            <i className="px-star" aria-hidden="true" />
            {totalStars}
          </span>
          <button type="button" className="px-chip" aria-pressed={sound.sound} onClick={toggleSound}>
            Som
          </button>
          <button type="button" className="px-chip" aria-pressed={sound.music} onClick={toggleMusic}>
            Música
          </button>
          <button type="button" className="px-chip" aria-label="Como funciona" onClick={() => helpRef.current?.showModal()}>
            ?<span className="max-sm:hidden">Como funciona</span>
          </button>
        </div>
      </div>

      <div ref={mainRef} className="mx-auto max-w-[1080px] scroll-mt-24 px-4 pt-6 pb-16">
        {step === "world" && showTitle ? (
          <div className="grid min-h-[60svh] place-items-center content-center gap-6 py-6 text-center">
            <h1 className="px-title text-[clamp(22px,5.4vw,44px)] leading-[1.4] text-[var(--px-gold)] [text-shadow:4px_4px_0_var(--px-red),8px_8px_0_#000]">
              JORNADA
              <span className="mt-2 block text-[0.4em] text-white [text-shadow:3px_3px_0_#000]">DA GRADUAÇÃO</span>
            </h1>
            {art ? <TitleScene art={art} biome={biomeForBelt("green")} /> : <div className="aspect-[120/56] w-[min(360px,80vw)]" />}
            <button
              type="button"
              className="px-btn px-btn--gold"
              autoFocus
              onClick={() => {
                sfx.start();
                setShowTitle(false);
              }}
            >
              Começar ▶
            </button>
            <p className="max-w-[44ch] text-[16px] text-[var(--px-muted)]">
              Escolha sua faixa, atravesse o mapa fase por fase e enfrente o Mestre no final. Sem cadastro e sem placar: o que
              você conquista vale só nesta visita.
            </p>
          </div>
        ) : null}

        {step === "world" && !showTitle ? (
          <>
            <h1 className="px-h1">ESCOLHA SEU MUNDO</h1>
            <p className="mt-1 mb-6 text-[18px] text-[var(--px-muted)]">Qual faixa você vai buscar no próximo exame?</p>
            <ul className="grid grid-cols-2 gap-4 p-1.5 sm:grid-cols-[repeat(auto-fill,minmax(220px,1fr))] sm:gap-5">
              {belts.map((entry, index) => (
                <li key={entry.slug}>
                  <button
                    type="button"
                    className="px-box flex h-full w-full flex-col overflow-hidden text-left transition-transform hover:-translate-y-0.5 motion-reduce:transition-none"
                    onClick={() => {
                      sfx.start();
                      if (entry.slug !== beltSlug) {
                        setMapAt(0);
                        setCleared(new Set());
                        setStars({});
                        setJustCleared(null);
                      }
                      navigate("menu", entry.slug);
                    }}
                  >
                    {art ? (
                      <WorldScenery
                        art={art}
                        biome={biomeForBelt(entry.beltColor)}
                        seed={hashText(entry.slug)}
                        belt={(BELT_PIXEL_COLORS[entry.beltColor] ?? BELT_PIXEL_COLORS.white).main}
                      />
                    ) : (
                      <span className="block aspect-[128/48] w-full bg-[#2a3290]" />
                    )}
                    <span className="block p-3 sm:p-3.5">
                      <span className="px-title block text-[9px] leading-[1.7] text-[var(--px-gold)]">
                        MUNDO {index + 1} · {biomeForBelt(entry.beltColor).name.toUpperCase()}
                      </span>
                      <strong className="block text-[17px] sm:text-[20px]">{entry.name}</strong>
                      <small className="text-[15px] text-[var(--px-muted)]">{entry.grade}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : null}

        {step === "menu" && belt ? (
          <>
            <div className="px-box mb-7 inline-flex flex-wrap items-center gap-3 px-4 py-3">
              <PixelBelt belt={belt} />
              <span>
                <b className="text-[19px]">Faixa {belt.name}</b>
                <br />
                <small className="text-[15px] text-[var(--px-muted)]">
                  {phases.length} fases · {totals.items} movimentos · {totals.fresh} novos
                </small>
              </span>
              <button type="button" className="px-chip ml-1" onClick={() => navigate("world", belt.slug)}>
                Trocar
              </button>
            </div>
            <h1 className="px-h1">O QUE VAMOS FAZER?</h1>
            <div className="mt-5 grid max-w-[560px] gap-4">
              <button type="button" className="px-box group flex items-center gap-3.5 bg-[#232b7c] px-5 py-4 text-left" onClick={() => navigate("map", belt.slug)}>
                <span className="text-[var(--px-gold)]" aria-hidden="true">▶</span>
                <span>
                  <strong className="block text-[21px]">Estudar</strong>
                  <small className="text-[16px] text-[var(--px-muted)]">Mapa de fases: um movimento por vez, com vídeo.</small>
                </span>
              </button>
              <Link href={treinarHref} className="px-box group flex items-center gap-3.5 px-5 py-4">
                <span className="invisible text-[var(--px-gold)] group-hover:visible group-focus-visible:visible" aria-hidden="true">▶</span>
                <span>
                  <strong className="block text-[21px]">Treinar com jogos</strong>
                  <small className="text-[16px] text-[var(--px-muted)]">Blocos rápidos de cartas, vídeos e memória.</small>
                </span>
              </Link>
              <Link href={simuladoHref} className="px-box group flex items-center gap-3.5 px-5 py-4">
                <span className="invisible text-[var(--px-gold)] group-hover:visible group-focus-visible:visible" aria-hidden="true">▶</span>
                <span>
                  <strong className="block text-[21px]">Simulado</strong>
                  <small className="text-[16px] text-[var(--px-muted)]">Todas as categorias, com relógio. Veja o seu Grupo.</small>
                </span>
              </Link>
            </div>
          </>
        ) : null}

        {step === "map" && belt ? (
          <>
            <h1 className="px-h1">
              {belt.name.toUpperCase()} · {biome.name.toUpperCase()}
            </h1>
            <div className="mt-2 mb-4">
              <button type="button" className="px-chip" aria-pressed={onlyNew} onClick={() => setOnlyNew((value) => !value)}>
                <i className="px-switch" aria-hidden="true" />
                Só o que é novo nesta faixa
              </button>
            </div>
            {phases.length === 0 ? (
              <p className="px-box p-5 text-[18px]">
                {onlyNew ? "Nada novo cadastrado nesta faixa ainda." : "O conteúdo desta faixa ainda está sendo cadastrado."}
              </p>
            ) : (
              <>
                {art ? (
                  <PixelMap
                    art={art}
                    biome={biome}
                    seed={hashText(belt.slug)}
                    stops={stops}
                    current={at}
                    narrow={narrow}
                    flag={beltColors.main}
                    justCleared={justCleared}
                    onSelect={(index) => {
                      sfx.tap();
                      setMapAt(index);
                    }}
                  />
                ) : (
                  <div className="px-box grid aspect-[2/1] place-items-center text-[16px] text-[var(--px-muted)]">Carregando o mapa…</div>
                )}
                <div className="px-box mt-6 flex flex-wrap items-center gap-4 p-4 sm:p-5">
                  {selectedPhase ? (
                    <>
                      <div className="min-w-0">
                        <h2 className="px-title text-[13px] text-[var(--px-gold)]">
                          FASE {at + 1} · {selectedPhase.category.name.toUpperCase()}
                          {stars[selectedPhase.category.id] ? (
                            <span className="ml-2 inline-flex gap-1 align-middle" aria-label={`${stars[selectedPhase.category.id]} estrelas`}>
                              {Array.from({ length: stars[selectedPhase.category.id] }, (_, k) => (
                                <i key={k} className="px-star" />
                              ))}
                            </span>
                          ) : null}
                        </h2>
                        <span className="text-[16px] text-[var(--px-muted)]">
                          {selectedPhase.items.length} {selectedPhase.items.length === 1 ? "movimento" : "movimentos"}
                          {selectedPhase.newCount ? ` · ${selectedPhase.newCount} novos` : ""}
                        </span>
                      </div>
                      <span className="flex-1" />
                      <button
                        type="button"
                        className="px-btn px-btn--red"
                        onClick={() => {
                          sfx.start();
                          setPhaseIndex(at);
                          setPhaseRun((run) => run + 1);
                          setJustCleared(null);
                          navigate("phase", belt.slug);
                        }}
                      >
                        {cleared.has(selectedPhase.category.id) ? "Jogar de novo ▶" : "Entrar na fase ▶"}
                      </button>
                    </>
                  ) : (
                    <>
                      {art ? (
                        <div className="w-[140px] max-sm:hidden">
                          <DuelScene art={art} />
                        </div>
                      ) : null}
                      <div>
                        <h2 className="px-title text-[13px] text-[var(--px-gold)]">CHEFE FINAL · O MESTRE</h2>
                        <span className="text-[16px] text-[var(--px-muted)]">
                          Simulado com todas as categorias e relógio.{" "}
                          {cleared.size >= phases.length
                            ? "Todas as fases concluídas: o dojang está aberto."
                            : `Recomendado depois das fases (${cleared.size}/${phases.length}).`}
                        </span>
                      </div>
                      <span className="flex-1" />
                      <Link href={simuladoHref} className="px-btn px-btn--gold">
                        Enfrentar ▶
                      </Link>
                    </>
                  )}
                </div>
              </>
            )}
          </>
        ) : null}

        {step === "phase" && belt && phases[phaseIndex] ? (
          <PhasePlayer
            key={`${phases[phaseIndex].category.id}:${phaseRun}`}
            art={art}
            onKi={addKi}
            phase={phases[phaseIndex]}
            phaseNumber={phaseIndex + 1}
            seed={phaseRun * 31 + phaseIndex}
            testHref={`${treinarHref}&categoria=${encodeURIComponent(phases[phaseIndex].category.id)}`}
            nextLabel={phases[phaseIndex + 1]?.category.name ?? null}
            onCleared={markCleared}
            onBackToMap={() => {
              setMapAt(phaseIndex);
              navigate("map", belt.slug);
            }}
            onNextPhase={() => {
              setMapAt(phaseIndex + 1);
              navigate("map", belt.slug);
            }}
          />
        ) : null}
      </div>

      <p className="mx-auto max-w-[1080px] px-4 pb-6 text-[13px] text-[var(--px-muted)]">
        Arte e música:{" "}
        <a className="underline" href="https://pixel-boy.itch.io/ninja-adventure-asset-pack" target="_blank" rel="noreferrer">
          Ninja Adventure
        </a>
        , de Pixel-boy e AAA (licença CC0).
      </p>

      <dialog
        ref={helpRef}
        className="pixel-ui m-auto w-[min(600px,calc(100%-32px))] bg-transparent p-0 backdrop:bg-black/70"
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        <div className={`${pixelFontClasses} px-box p-6 text-[17px]`}>
          <h2 className="px-title mb-4 text-[14px] text-[var(--px-gold)]">COMO FUNCIONA</h2>
          <ul className="grid list-disc gap-2 pl-5">
            <li>
              <b>Mundo:</b> cada faixa é um mundo com as fases que caem no exame.
            </li>
            <li>
              <b>Tudo do exame:</b> algumas categorias somam o que você aprendeu nas faixas anteriores. Ligue
              &ldquo;Só o que é novo&rdquo; para ver só o que entrou nesta faixa.
            </li>
            <li>
              <b>Fase:</b> um movimento por vez. A cada 3 movimentos aparece um desafio relâmpago. No modo revisão o
              nome fica escondido no bloco &ldquo;?&rdquo;.
            </li>
            <li>
              <b>Mapa:</b> as fases são as categorias cadastradas pela equipe. Entrou conteúdo novo, o mapa cresce sozinho.
            </li>
            <li>
              <b>Ritmo da fase:</b> aprender, desafio relâmpago com tempo e combo, e no fim os blocos &ldquo;?&rdquo; para lembrar
              o nome. Os acertos no relâmpago dão de 1 a 3 estrelas.
            </li>
            <li>Nada é salvo: Ki e estrelas valem enquanto a página estiver aberta.</li>
          </ul>
          <form method="dialog" className="mt-5">
            <button className="px-btn px-btn--gold">Entendi</button>
          </form>
        </div>
      </dialog>
    </section>
  );
}
