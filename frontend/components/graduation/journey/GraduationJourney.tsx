"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { BELT_PIXEL_COLORS, buildJourneyPhases } from "@/lib/graduation/journey";
import { loadStoredCurriculum, subscribeCurriculumChanges } from "@/lib/graduation/storage";
import type { GraduationBelt, GraduationCurriculum } from "@/lib/graduation/types";
import type { GraduationPersistenceMode } from "@/lib/graduation/db";
import { PhasePlayer } from "./PhasePlayer";
import { PixelMap, type MapStop } from "./PixelMap";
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

  const markCleared = useCallback(() => {
    const id = phases[phaseIndex]?.category.id;
    if (!id) return;
    setCleared((current) => (current.has(id) ? current : new Set(current).add(id)));
  }, [phases, phaseIndex]);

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
          <button type="button" className="px-chip" onClick={() => helpRef.current?.showModal()}>
            ? Como funciona
          </button>
        </div>
      </div>

      <div ref={mainRef} className="mx-auto max-w-[1080px] scroll-mt-24 px-4 pt-6 pb-16">
        {step === "world" ? (
          <>
            <h1 className="px-h1">ESCOLHA SEU MUNDO</h1>
            <p className="mt-1 mb-6 text-[18px] text-[var(--px-muted)]">Qual faixa você vai buscar no próximo exame?</p>
            <ul className="grid grid-cols-2 gap-4 p-1.5 sm:grid-cols-[repeat(auto-fill,minmax(220px,1fr))] sm:gap-5">
              {belts.map((entry, index) => (
                <li key={entry.slug}>
                  <button
                    type="button"
                    className="px-box flex h-full w-full flex-col items-start gap-2.5 p-3 text-left transition-transform hover:-translate-y-0.5 sm:flex-row sm:items-center sm:gap-3.5 sm:p-3.5 motion-reduce:transition-none"
                    onClick={() => {
                      setMapAt(0);
                      setCleared(new Set());
                      navigate("menu", entry.slug);
                    }}
                  >
                    <PixelBelt belt={entry} />
                    <span>
                      <span className="px-title block text-[10px] text-[var(--px-gold)]">MUNDO {index + 1}</span>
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
            <h1 className="px-h1">MAPA DA FAIXA {belt.name.toUpperCase()}</h1>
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
                <PixelMap stops={stops} current={at} narrow={narrow} belt={beltColors} onSelect={setMapAt} />
                <div className="px-box mt-6 flex flex-wrap items-center gap-4 p-4 sm:p-5">
                  {selectedPhase ? (
                    <>
                      <div className="min-w-0">
                        <h2 className="px-title text-[13px] text-[var(--px-gold)]">
                          FASE {at + 1} · {selectedPhase.category.name.toUpperCase()}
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
                          setPhaseIndex(at);
                          setPhaseRun((run) => run + 1);
                          navigate("phase", belt.slug);
                        }}
                      >
                        Entrar na fase ▶
                      </button>
                    </>
                  ) : (
                    <>
                      <div>
                        <h2 className="px-title text-[13px] text-[var(--px-gold)]">CHEFE FINAL · SIMULADO</h2>
                        <span className="text-[16px] text-[var(--px-muted)]">Todas as categorias, com relógio.</span>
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
            phase={phases[phaseIndex]}
            phaseNumber={phaseIndex + 1}
            belt={beltColors}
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
            <li>Nada é salvo: as estrelas do mapa valem enquanto a página estiver aberta.</li>
          </ul>
          <form method="dialog" className="mt-5">
            <button className="px-btn px-btn--gold">Entendi</button>
          </form>
        </div>
      </dialog>
    </section>
  );
}
