"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BeltBadge } from "@/components/graduation/BeltBadge";
import type {
  BeltSlug,
  GraduationBelt,
  GraduationCategory,
  GraduationCurriculum,
  GraduationItem,
} from "@/lib/graduation/types";

type ArchiveTabProps = {
  curriculum: GraduationCurriculum;
  disabled?: boolean;
  onRestoreItem: (itemId: string) => void;
  onPermanentlyDeleteItem: (itemId: string) => void;
};

const buttonSecondary =
  "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-line bg-white px-3.5 py-2 font-sans text-xs font-semibold text-ink transition-colors hover:border-navy-light hover:bg-surface disabled:cursor-not-allowed disabled:opacity-45";
const buttonDangerOutline =
  "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-red/30 bg-white px-3.5 py-2 font-sans text-xs font-semibold text-red-deep transition-colors hover:border-red hover:bg-red/5 disabled:cursor-not-allowed disabled:opacity-45";

function formatArchivedDate(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  }).format(parsed);
}

export default function ArchiveTab({
  curriculum,
  disabled = false,
  onRestoreItem,
  onPermanentlyDeleteItem,
}: ArchiveTabProps) {
  const [pendingDelete, setPendingDelete] = useState<GraduationItem | null>(null);
  const deleteDialogRef = useRef<HTMLDialogElement | null>(null);

  const categoryById = useMemo(() => {
    const map = new Map<string, GraduationCategory>();
    for (const category of curriculum.categories) {
      map.set(category.id, category);
    }
    return map;
  }, [curriculum.categories]);

  const beltBySlug = useMemo(() => {
    const map = new Map<BeltSlug, GraduationBelt>();
    for (const belt of curriculum.belts) {
      map.set(belt.slug, belt);
    }
    return map;
  }, [curriculum.belts]);

  const archivedItems = useMemo(
    () =>
      curriculum.items
        .filter((item) => item.archivedAt !== null)
        .sort((left, right) => {
          const leftTime = left.archivedAt ? Date.parse(left.archivedAt) : 0;
          const rightTime = right.archivedAt ? Date.parse(right.archivedAt) : 0;
          return rightTime - leftTime;
        }),
    [curriculum.items],
  );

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

  return (
    <section className="rounded-2xl border border-line bg-white p-5 shadow-sm sm:p-6">
      <div className="border-b border-line pb-4">
        <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.16em] text-red">
          Arquivo de movimentos
        </p>
        <h2 className="mt-1 font-display text-lg text-ink sm:text-xl">
          Itens arquivados ({archivedItems.length})
        </h2>
        <p className="mt-1.5 max-w-3xl font-sans text-sm leading-relaxed text-muted">
          Movimentos arquivados saem da visualização pública e do editor ativo, mas podem
          ser restaurados para a posição original ou excluídos definitivamente.
        </p>
      </div>

      {archivedItems.length === 0 ? (
        <div className="py-12 text-center">
          <p className="font-sans text-sm font-medium text-ink">
            Nenhum movimento no arquivo.
          </p>
          <p className="mt-1 font-sans text-xs text-muted">
            Quando você arquivar um item na aba Editor, ele ficará guardado aqui.
          </p>
        </div>
      ) : (
        <ul className="mt-4 space-y-3">
          {archivedItems.map((item) => {
            const category = categoryById.get(item.categoryId);
            const belt = beltBySlug.get(item.beltSlug);

            return (
              <li
                key={item.id}
                className="flex flex-col gap-3 rounded-2xl border border-line bg-surface/55 p-4 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-line bg-white px-2.5 py-0.5 font-sans text-[11px] font-semibold text-navy-deep">
                      {category?.name ?? "Categoria removida"}
                    </span>
                    {belt ? (
                      <BeltBadge
                        beltColor={belt.beltColor}
                        label={belt.name}
                        compact
                        className="font-sans text-xs font-medium text-ink"
                      />
                    ) : (
                      <span className="font-sans text-xs text-muted">
                        Graduação removida
                      </span>
                    )}
                  </div>

                  <h3 className="mt-2 font-sans text-sm font-semibold text-ink sm:text-base">
                    {item.title}
                  </h3>
                  {item.subtitle ? (
                    <p className="mt-0.5 font-sans text-xs text-muted">{item.subtitle}</p>
                  ) : null}

                  <p className="mt-2 font-sans text-xs text-muted">
                    Arquivado em{" "}
                    <span className="font-medium tabular-nums text-ink">
                      {item.archivedAt ? formatArchivedDate(item.archivedAt) : ""}
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onRestoreItem(item.id)}
                    className={buttonSecondary}
                  >
                    Restaurar
                  </button>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => setPendingDelete(item)}
                    className={buttonDangerOutline}
                  >
                    Excluir definitivamente
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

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
              Exclusão definitiva
            </p>
            <h3 className="mt-1.5 font-display text-lg text-ink">
              Excluir movimento definitivamente?
            </h3>
            <p className="mt-2 font-sans text-sm leading-relaxed text-muted">
              O item{" "}
              <strong className="font-semibold text-ink">{pendingDelete.title}</strong>{" "}
              será removido permanentemente do arquivo. Esta ação não pode ser desfeita.
            </p>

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
                  onPermanentlyDeleteItem(pendingDelete.id);
                  setPendingDelete(null);
                }}
                className="inline-flex min-h-9 items-center justify-center rounded-xl bg-red-deep px-4 py-2 font-sans text-xs font-semibold text-paper transition-colors hover:bg-red disabled:cursor-not-allowed disabled:opacity-45"
              >
                Excluir definitivamente
              </button>
            </div>
          </div>
        ) : null}
      </dialog>
    </section>
  );
}
