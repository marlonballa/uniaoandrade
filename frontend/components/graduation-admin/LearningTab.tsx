"use client";

import { useEffect, useId, useState } from "react";
import type { LearningSummary } from "@/lib/graduation/study-learning";
import type { StudyFormat } from "@/lib/graduation/study-types";
import type { GraduationBelt } from "@/lib/graduation/types";

type LearningTabProps = {
  belts: GraduationBelt[];
};

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; summary: LearningSummary };

const FORMAT_LABELS: Record<StudyFormat, string> = {
  choice: "Escolha",
  "media-to-name": "Vídeo ou imagem para nome",
  "name-to-media": "Nome para vídeo ou imagem",
  match: "Relação",
  memory: "Memória",
  order: "Ordene",
};

const PERIOD_OPTIONS = [
  { value: 7, label: "Últimos 7 dias" },
  { value: 30, label: "Últimos 30 dias" },
  { value: 90, label: "Últimos 90 dias" },
] as const;

const FALLBACK_ERROR = "Não foi possível carregar os dados de aprendizado. Tente novamente em instantes.";

const selectClass =
  "min-h-11 rounded-xl border border-line bg-white px-3 py-2 font-sans text-sm text-ink focus:border-navy-light focus:outline-none focus:ring-2 focus:ring-navy-light/30";

function percent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

export default function LearningTab({ belts }: LearningTabProps) {
  const beltFieldId = useId();
  const periodFieldId = useId();
  const [belt, setBelt] = useState("todas");
  const [days, setDays] = useState(30);
  const [state, setState] = useState<LoadState>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ faixa: belt, dias: String(days) });

    fetch(`/api/admin/graduation/learning?${query.toString()}`, {
      credentials: "same-origin",
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const body = (await response.json().catch(() => null)) as
          | (Partial<LearningSummary> & { error?: string })
          | null;
        if (!response.ok || !body || typeof body.blocksCompleted !== "number") {
          setState({
            status: "error",
            message: (body && typeof body.error === "string" && body.error) || FALLBACK_ERROR,
          });
          return;
        }
        setState({ status: "ready", summary: body as LearningSummary });
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        setState({ status: "error", message: FALLBACK_ERROR });
      });

    return () => controller.abort();
  }, [belt, days]);

  function changeBelt(value: string) {
    setState({ status: "loading" });
    setBelt(value);
  }

  function changeDays(value: number) {
    setState({ status: "loading" });
    setDays(value);
  }

  const summary = state.status === "ready" ? state.summary : null;
  const isEmpty = summary !== null && summary.blocksCompleted + summary.testsTaken === 0;
  const maxGroupCount = summary ? Math.max(1, ...summary.groups.map((group) => group.count)) : 1;

  return (
    <section aria-labelledby="learning-title" className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-2xl bg-navy-deep p-5 text-paper sm:p-6">
        <div className="max-w-2xl">
          <h2 id="learning-title" className="font-display text-xl font-bold sm:text-2xl">
            Como os alunos estão aprendendo
          </h2>
          <p className="mt-2 font-sans text-sm leading-relaxed text-paper/80">
            Respostas anônimas dos blocos e testes da área Estudar para o exame. Nenhum dado
            identifica o aluno.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor={beltFieldId} className="font-sans text-xs font-semibold text-paper/80">
              Faixa
            </label>
            <select
              id={beltFieldId}
              value={belt}
              onChange={(event) => changeBelt(event.target.value)}
              className={`${selectClass} text-ink`}
            >
              <option value="todas">Todas as faixas</option>
              {belts.map((option) => (
                <option key={option.slug} value={option.slug}>
                  {option.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={periodFieldId} className="font-sans text-xs font-semibold text-paper/80">
              Período
            </label>
            <select
              id={periodFieldId}
              value={days}
              onChange={(event) => changeDays(Number(event.target.value))}
              className={`${selectClass} text-ink`}
            >
              {PERIOD_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {state.status === "loading" ? (
        <p role="status" aria-live="polite" className="font-sans text-sm text-muted">
          Carregando dados de aprendizado...
        </p>
      ) : null}

      {state.status === "error" ? (
        <p
          role="alert"
          className="rounded-2xl border border-red/30 bg-white p-4 font-sans text-sm text-red-deep"
        >
          {state.message}
        </p>
      ) : null}

      {summary && isEmpty ? (
        <p className="rounded-2xl border border-line bg-white p-6 font-sans text-sm text-muted">
          Ainda não há partidas registradas neste período.
        </p>
      ) : null}

      {summary && !isEmpty ? (
        <>
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Blocos concluídos", value: String(summary.blocksCompleted) },
              { label: "Testes feitos", value: String(summary.testsTaken) },
              { label: "Respostas registradas", value: String(summary.answersRecorded) },
              {
                label: "Acerto médio",
                value: summary.averageAccuracy === null ? "-" : percent(summary.averageAccuracy),
              },
            ].map((card) => (
              <div key={card.label} className="rounded-2xl border border-line bg-white p-4 shadow-xs">
                <dt className="font-sans text-xs font-semibold text-muted">{card.label}</dt>
                <dd className="mt-1 font-display text-2xl font-bold text-navy-deep">{card.value}</dd>
              </div>
            ))}
          </dl>

          <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <section
              aria-labelledby="learning-items-title"
              className="rounded-2xl border border-line bg-white p-4 shadow-xs sm:p-5"
            >
              <h3 id="learning-items-title" className="font-display text-base font-bold text-navy-deep">
                Itens mais errados
              </h3>
              {summary.items.length === 0 ? (
                <p className="mt-3 font-sans text-sm text-muted">
                  Ainda não há respostas por item neste período.
                </p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[34rem] border-collapse text-left font-sans text-sm">
                    <thead>
                      <tr className="border-b border-line text-xs text-muted">
                        <th scope="col" className="py-2 pr-3 font-semibold">Item</th>
                        <th scope="col" className="py-2 pr-3 font-semibold">Categoria</th>
                        <th scope="col" className="py-2 pr-3 font-semibold">Faixa</th>
                        <th scope="col" className="py-2 pr-3 font-semibold">Erro</th>
                        <th scope="col" className="py-2 font-semibold">Formato mais difícil</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.items.map((row) => (
                        <tr key={row.itemId} className="border-b border-line/60 align-top">
                          <th scope="row" className="py-2.5 pr-3 font-semibold text-ink">
                            {row.title}
                            {row.lowSample ? (
                              <span className="ml-2 inline-flex rounded-full border border-line bg-surface px-2 py-0.5 text-[11px] font-medium text-muted">
                                poucas respostas
                              </span>
                            ) : null}
                          </th>
                          <td className="py-2.5 pr-3 text-ink">{row.categoryName}</td>
                          <td className="py-2.5 pr-3 text-ink">{row.beltName}</td>
                          <td className="py-2.5 pr-3 text-ink">
                            {percent(row.errorRate)}
                            <span className="text-muted"> ({row.answers})</span>
                          </td>
                          <td className="py-2.5 text-ink">
                            {row.hardestFormat ? FORMAT_LABELS[row.hardestFormat] : "-"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section
              aria-labelledby="learning-groups-title"
              className="rounded-2xl border border-line bg-white p-4 shadow-xs sm:p-5"
            >
              <h3 id="learning-groups-title" className="font-display text-base font-bold text-navy-deep">
                Grupos no Teste
              </h3>
              <ul className="mt-3 space-y-3">
                {summary.groups.map((group) => (
                  <li key={group.group}>
                    <div className="flex items-baseline justify-between font-sans text-sm text-ink">
                      <span>Grupo {group.group}</span>
                      <span className="font-semibold">{group.count}</span>
                    </div>
                    <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-surface" aria-hidden="true">
                      <div
                        className="h-full rounded-full bg-navy-light"
                        style={{ width: `${(group.count / maxGroupCount) * 100}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </>
      ) : null}
    </section>
  );
}
