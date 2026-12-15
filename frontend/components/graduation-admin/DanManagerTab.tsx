"use client";

import { formatEditedAgo } from "@/lib/graduation/admin-identity";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { BeltBadge } from "@/components/graduation/BeltBadge";
import type { BeltSlug, GraduationBelt, GraduationCurriculum } from "@/lib/graduation/types";

type DanManagerTabProps = {
  curriculum: GraduationCurriculum;
  disabled?: boolean;
  onCreateDan: (input: { name: string; grade: string }) => boolean | Promise<boolean>;
  onUpdateDan: (
    beltSlug: BeltSlug,
    patch: { name?: string; grade?: string },
  ) => boolean | Promise<boolean>;
  onDeleteDan: (beltSlug: BeltSlug) => void;
};

const inputClass =
  "min-h-11 w-full rounded-xl border border-line bg-white px-3.5 py-2.5 font-sans text-sm text-ink outline-none transition focus:border-navy-light focus:ring-2 focus:ring-navy-light/15 disabled:cursor-not-allowed disabled:bg-surface/70 disabled:opacity-65";
const buttonPrimary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-navy-deep px-5 py-2.5 font-sans text-sm font-semibold text-paper transition-colors hover:bg-navy-light disabled:cursor-not-allowed disabled:opacity-50";
const buttonSecondary =
  "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-line bg-white px-3.5 py-2 font-sans text-xs font-semibold text-ink transition-colors hover:border-navy-light hover:bg-surface disabled:cursor-not-allowed disabled:opacity-45";
const buttonDangerOutline =
  "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-red/30 bg-white px-3.5 py-2 font-sans text-xs font-semibold text-red-deep transition-colors hover:border-red hover:bg-red/5 disabled:cursor-not-allowed disabled:opacity-45";

function formatItemLabel(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export default function DanManagerTab({
  curriculum,
  disabled = false,
  onCreateDan,
  onUpdateDan,
  onDeleteDan,
}: DanManagerTabProps) {
  const [draftName, setDraftName] = useState<string | null>(null);
  const [draftGrade, setDraftGrade] = useState<string | null>(null);

  const [editingSlug, setEditingSlug] = useState<BeltSlug | null>(null);
  const [editName, setEditName] = useState("");
  const [editGrade, setEditGrade] = useState("");

  const [pendingDelete, setPendingDelete] = useState<GraduationBelt | null>(null);
  const deleteDialogRef = useRef<HTMLDialogElement | null>(null);

  const { coloredBelts, customDans } = useMemo(() => {
    const sorted = [...curriculum.belts].sort((left, right) => left.order - right.order);
    return {
      coloredBelts: sorted.filter((belt) => !belt.isCustomDan),
      customDans: sorted.filter((belt) => belt.isCustomDan),
    };
  }, [curriculum.belts]);

  const itemCountsByBelt = useMemo(() => {
    const counts = new Map<BeltSlug, { active: number; archived: number }>();
    for (const item of curriculum.items) {
      const current = counts.get(item.beltSlug) ?? { active: 0, archived: 0 };
      if (item.archivedAt === null) {
        current.active += 1;
      } else {
        current.archived += 1;
      }
      counts.set(item.beltSlug, current);
    }
    return counts;
  }, [curriculum.items]);

  const nextDanNumber = customDans.length + 1;
  const suggestedName = `Preta ${nextDanNumber}º Dan`;
  const suggestedGrade = `${nextDanNumber}º Dan`;

  const formName = draftName ?? suggestedName;
  const formGrade = draftGrade ?? suggestedGrade;

  useEffect(() => {
    const dialog = deleteDialogRef.current;
    if (!dialog) {
      return;
    }
    if (pendingDelete && !dialog.open) {
      dialog.showModal();
    } else if (!pendingDelete && dialog.open) {
      dialog.close();
    }
  }, [pendingDelete]);

  async function handleCreateSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) {
      return;
    }
    const ok = await onCreateDan({ name: formName, grade: formGrade });
    if (ok) {
      setDraftName(null);
      setDraftGrade(null);
    }
  }

  function startEditing(belt: GraduationBelt) {
    if (disabled) {
      return;
    }
    setEditingSlug(belt.slug);
    setEditName(belt.name);
    setEditGrade(belt.grade);
  }

  function cancelEditing() {
    setEditingSlug(null);
    setEditName("");
    setEditGrade("");
  }

  async function handleEditSubmit(
    event: FormEvent<HTMLFormElement>,
    beltSlug: BeltSlug,
  ) {
    event.preventDefault();
    if (disabled) {
      return;
    }
    const ok = await onUpdateDan(beltSlug, { name: editName, grade: editGrade });
    if (ok) {
      cancelEditing();
    }
  }

  const pendingCounts = pendingDelete
    ? itemCountsByBelt.get(pendingDelete.slug) ?? { active: 0, archived: 0 }
    : { active: 0, archived: 0 };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-line bg-white p-5 shadow-sm sm:p-6">
        <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.16em] text-red">
          Base das faixas coloridas
        </p>
        <h2 className="mt-1.5 font-display text-lg text-ink sm:text-xl">
          Faixas de Branca até Vermelha ponta preta
        </h2>
        <p className="mt-1.5 max-w-3xl font-sans text-sm leading-relaxed text-muted">
          As 9 graduações coloridas formam a base fixa da progressão de exames da União
          Andrade. Os movimentos de cada faixa podem ser editados livremente na aba Editor.
        </p>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {coloredBelts.map((belt) => {
            const counts = itemCountsByBelt.get(belt.slug) ?? { active: 0, archived: 0 };
            return (
              <div
                key={belt.slug}
                className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface/65 px-4 py-3.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5">
                    <BeltBadge beltColor={belt.beltColor} compact />
                    <span className="truncate font-sans text-sm font-semibold text-ink">
                      {belt.name}
                    </span>
                  </div>
                  <p className="mt-1 font-sans text-xs text-muted">{belt.grade}</p>
                  {belt.editedAt ? (
                    <p className="mt-0.5 font-sans text-[11px] text-muted">
                      Editado{belt.editedBy ? ` por ${belt.editedBy}` : ""} {formatEditedAgo(belt.editedAt)}
                    </p>
                  ) : null}
                </div>
                <span className="shrink-0 rounded-full border border-line bg-white px-2.5 py-1 font-sans text-xs font-medium tabular-nums text-ink">
                  {formatItemLabel(counts.active, "ativo", "ativos")}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-white p-5 shadow-sm sm:p-6">
        <div className="max-w-3xl">
          <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.16em] text-red">
            Faixas pretas e Dans
          </p>
          <h2 className="mt-1.5 font-display text-lg text-ink sm:text-xl">
            Criar e gerenciar Dans
          </h2>
          <p className="mt-1.5 font-sans text-sm leading-relaxed text-muted">
            Pela regra acumulativa do exame, cada novo Dan herda automaticamente todos os
            movimentos das faixas coloridas e dos Dans anteriores. Cadastre aqui os graus de
            faixa preta conforme a necessidade da escola.
          </p>
        </div>

        <form
          onSubmit={(event) => void handleCreateSubmit(event)}
          className="mt-5 grid gap-4 rounded-2xl border border-line bg-surface/70 p-4 sm:p-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)_auto] lg:items-end"
        >
          <div>
            <label
              htmlFor="new-dan-name"
              className="block font-sans text-xs font-semibold text-ink"
            >
              Nome do Dan
            </label>
            <input
              id="new-dan-name"
              type="text"
              required
              disabled={disabled}
              value={formName}
              onChange={(event) => setDraftName(event.target.value)}
              placeholder={`Ex.: ${suggestedName}`}
              className={`${inputClass} mt-1.5`}
            />
          </div>

          <div>
            <label
              htmlFor="new-dan-grade"
              className="block font-sans text-xs font-semibold text-ink"
            >
              Grau exibido
            </label>
            <input
              id="new-dan-grade"
              type="text"
              required
              disabled={disabled}
              value={formGrade}
              onChange={(event) => setDraftGrade(event.target.value)}
              placeholder={`Ex.: ${suggestedGrade}`}
              className={`${inputClass} mt-1.5`}
            />
          </div>

          <button
            type="submit"
            disabled={disabled || !formName.trim() || !formGrade.trim()}
            className={buttonPrimary}
          >
            Criar novo Dan
          </button>
        </form>

        <div className="mt-5">
          {customDans.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-surface/40 px-5 py-8 text-center">
              <p className="font-sans text-sm font-medium text-ink">
                Nenhum Dan cadastrado ainda.
              </p>
              <p className="mt-1 font-sans text-xs text-muted">
                Use o formulário acima para criar o 1º Dan e os próximos graus da faixa preta.
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {customDans.map((dan) => {
                const counts = itemCountsByBelt.get(dan.slug) ?? {
                  active: 0,
                  archived: 0,
                };
                const isEditing = editingSlug === dan.slug;

                return (
                  <li
                    key={dan.slug}
                    className="rounded-2xl border border-line bg-white p-4 transition hover:border-navy-light/45"
                  >
                    {isEditing ? (
                      <form
                        onSubmit={(event) => void handleEditSubmit(event, dan.slug)}
                        className="space-y-3"
                      >
                        <div className="grid gap-3 md:grid-cols-2">
                          <div>
                            <label
                              htmlFor={`edit-dan-name-${dan.slug}`}
                              className="block font-sans text-xs font-semibold text-ink"
                            >
                              Nome do Dan
                            </label>
                            <input
                              id={`edit-dan-name-${dan.slug}`}
                              type="text"
                              required
                              disabled={disabled}
                              value={editName}
                              onChange={(event) => setEditName(event.target.value)}
                              className={`${inputClass} mt-1`}
                            />
                          </div>
                          <div>
                            <label
                              htmlFor={`edit-dan-grade-${dan.slug}`}
                              className="block font-sans text-xs font-semibold text-ink"
                            >
                              Grau exibido
                            </label>
                            <input
                              id={`edit-dan-grade-${dan.slug}`}
                              type="text"
                              required
                              disabled={disabled}
                              value={editGrade}
                              onChange={(event) => setEditGrade(event.target.value)}
                              className={`${inputClass} mt-1`}
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="submit"
                            disabled={disabled || !editName.trim() || !editGrade.trim()}
                            className={buttonPrimary}
                          >
                            Salvar
                          </button>
                          <button
                            type="button"
                            disabled={disabled}
                            onClick={cancelEditing}
                            className={buttonSecondary}
                          >
                            Cancelar
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <BeltBadge beltColor={dan.beltColor} />
                            <h3 className="font-sans text-sm font-semibold text-ink sm:text-base">
                              {dan.name}
                            </h3>
                            <span className="rounded-full bg-navy-deep px-2.5 py-0.5 font-sans text-[11px] font-semibold text-paper">
                              {dan.grade}
                            </span>
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-sans text-xs text-muted">
                            <span>
                              {formatItemLabel(
                                counts.active,
                                "movimento ativo próprio",
                                "movimentos ativos próprios",
                              )}
                            </span>
                            {counts.archived > 0 ? (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {formatItemLabel(
                                    counts.archived,
                                    "item arquivado",
                                    "itens arquivados",
                                  )}
                                </span>
                              </>
                            ) : null}
                          </div>
                          {counts.active > 0 ? (
                            <p className="mt-1.5 font-sans text-[11px] text-muted">
                              Mova ou arquive os itens ativos deste Dan antes de excluir.
                            </p>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                          <button
                            type="button"
                            disabled={disabled}
                            onClick={() => startEditing(dan)}
                            className={buttonSecondary}
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            disabled={disabled || counts.active > 0}
                            onClick={() => setPendingDelete(dan)}
                            className={buttonDangerOutline}
                          >
                            Excluir
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      <dialog
        ref={deleteDialogRef}
        onCancel={(event) => {
          event.preventDefault();
          setPendingDelete(null);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            setPendingDelete(null);
          }
        }}
        className="m-auto w-full max-w-md rounded-2xl border border-line bg-white p-0 text-ink shadow-xl backdrop:bg-navy-deep/70 backdrop:backdrop-blur-xs"
      >
        {pendingDelete ? (
          <div className="p-6">
            <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.16em] text-red">
              Confirmação
            </p>
            <h3 className="mt-1.5 font-display text-lg text-ink">
              Excluir Dan?
            </h3>
            <p className="mt-2 font-sans text-sm leading-relaxed text-muted">
              A graduação <strong className="font-semibold text-ink">{pendingDelete.name}</strong>{" "}
              será removida da lista de faixas e Dans.
            </p>
            {pendingCounts.archived > 0 ? (
              <p className="mt-3 rounded-xl border border-red/25 bg-red/5 px-3.5 py-2.5 font-sans text-xs leading-relaxed text-red-deep">
                Atenção: este Dan possui{" "}
                <strong>
                  {formatItemLabel(
                    pendingCounts.archived,
                    "item arquivado",
                    "itens arquivados",
                  )}
                </strong>{" "}
                que também {pendingCounts.archived === 1 ? "será removido" : "serão removidos"}{" "}
                definitivamente.
              </p>
            ) : null}

            <div className="mt-6 flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className={buttonSecondary}
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={() => {
                  if (disabled) {
                    return;
                  }
                  onDeleteDan(pendingDelete.slug);
                  setPendingDelete(null);
                }}
                className="inline-flex min-h-9 items-center justify-center rounded-xl bg-red-deep px-4 py-2 font-sans text-xs font-semibold text-paper transition-colors hover:bg-red disabled:cursor-not-allowed disabled:opacity-45"
              >
                Excluir Dan
              </button>
            </div>
          </div>
        ) : null}
      </dialog>
    </div>
  );
}
