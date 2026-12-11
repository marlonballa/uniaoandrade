"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
} from "react";
import type { GraduationCategory, GraduationCurriculum } from "@/lib/graduation/types";

type CategoryManagerTabProps = {
  curriculum: GraduationCurriculum;
  disabled?: boolean;
  onCreateCategory: (input: {
    name: string;
    description: string;
    visible: boolean;
    cumulative: boolean;
  }) => boolean | Promise<boolean>;
  onUpdateCategory: (
    categoryId: string,
    patch: { name?: string; description?: string; visible?: boolean; cumulative?: boolean },
  ) => boolean | Promise<boolean>;
  onReorderCategory: (categoryId: string, direction: -1 | 1) => void;
  onMoveCategoryToIndex: (categoryId: string, targetIndex: number) => void;
  onDeleteCategory: (categoryId: string) => void;
};

const inputClass =
  "min-h-11 w-full rounded-xl border border-line bg-white px-3.5 py-2.5 font-sans text-sm text-ink outline-none transition focus:border-navy-light focus:ring-2 focus:ring-navy-light/15 disabled:cursor-not-allowed disabled:bg-surface/70 disabled:opacity-65";
const buttonPrimary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-navy-deep px-5 py-2.5 font-sans text-sm font-semibold text-paper transition-colors hover:bg-navy-light disabled:cursor-not-allowed disabled:opacity-50";
const buttonSecondary =
  "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-line bg-white px-3.5 py-2 font-sans text-xs font-semibold text-ink transition-colors hover:border-navy-light hover:bg-surface disabled:cursor-not-allowed disabled:opacity-45";
const buttonDangerOutline =
  "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-red/30 bg-white px-3.5 py-2 font-sans text-xs font-semibold text-red-deep transition-colors hover:border-red hover:bg-red/5 disabled:cursor-not-allowed disabled:opacity-45";

function GripIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <circle cx="9" cy="6" r="1.6" />
      <circle cx="15" cy="6" r="1.6" />
      <circle cx="9" cy="12" r="1.6" />
      <circle cx="15" cy="12" r="1.6" />
      <circle cx="9" cy="18" r="1.6" />
      <circle cx="15" cy="18" r="1.6" />
    </svg>
  );
}

function ArrowUpIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      aria-hidden="true"
    >
      <path d="m6 15 6-6 6 6" />
    </svg>
  );
}

function ArrowDownIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

function formatPosition(index: number): string {
  return String(index + 1).padStart(2, "0");
}

function formatItemLabel(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export default function CategoryManagerTab({
  curriculum,
  disabled = false,
  onCreateCategory,
  onUpdateCategory,
  onReorderCategory,
  onMoveCategoryToIndex,
  onDeleteCategory,
}: CategoryManagerTabProps) {
  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newVisible, setNewVisible] = useState(true);
  const [newCumulative, setNewCumulative] = useState(true);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editCumulative, setEditCumulative] = useState(true);

  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const [pendingDelete, setPendingDelete] = useState<GraduationCategory | null>(null);
  const deleteDialogRef = useRef<HTMLDialogElement | null>(null);

  const sortedCategories = useMemo(
    () => [...curriculum.categories].sort((left, right) => left.order - right.order),
    [curriculum.categories],
  );

  const itemCountsByCategory = useMemo(() => {
    const counts = new Map<string, { active: number; archived: number }>();
    for (const item of curriculum.items) {
      const current = counts.get(item.categoryId) ?? { active: 0, archived: 0 };
      if (item.archivedAt === null) {
        current.active += 1;
      } else {
        current.archived += 1;
      }
      counts.set(item.categoryId, current);
    }
    return counts;
  }, [curriculum.items]);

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
    const ok = await onCreateCategory({
      name: newName,
      description: newDescription,
      visible: newVisible,
      cumulative: newCumulative,
    });
    if (ok) {
      setNewName("");
      setNewDescription("");
      setNewVisible(true);
      setNewCumulative(true);
    }
  }

  function startEditing(category: GraduationCategory) {
    if (disabled) {
      return;
    }
    setEditingId(category.id);
    setEditName(category.name);
    setEditDescription(category.description);
    setEditCumulative(category.cumulative);
    setDraggedId(null);
    setDragOverId(null);
  }

  function cancelEditing() {
    setEditingId(null);
    setEditName("");
    setEditDescription("");
    setEditCumulative(true);
  }

  async function handleEditSubmit(
    event: FormEvent<HTMLFormElement>,
    categoryId: string,
  ) {
    event.preventDefault();
    if (disabled) {
      return;
    }
    const ok = await onUpdateCategory(categoryId, {
      name: editName,
      description: editDescription,
      cumulative: editCumulative,
    });
    if (ok) {
      cancelEditing();
    }
  }

  function handleDragStart(event: DragEvent<HTMLLIElement>, categoryId: string) {
    if (disabled || editingId === categoryId) {
      event.preventDefault();
      return;
    }
    setDraggedId(categoryId);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", categoryId);
  }

  function handleDragOver(event: DragEvent<HTMLLIElement>, targetCategoryId: string) {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    if (draggedId && draggedId !== targetCategoryId) {
      setDragOverId(targetCategoryId);
    }
  }

  function handleDragLeave(event: DragEvent<HTMLLIElement>, targetCategoryId: string) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setDragOverId((current) => (current === targetCategoryId ? null : current));
    }
  }

  function handleDrop(
    event: DragEvent<HTMLLIElement>,
    targetCategoryId: string,
    targetIndex: number,
  ) {
    event.preventDefault();
    const sourceId = draggedId ?? event.dataTransfer.getData("text/plain");
    setDraggedId(null);
    setDragOverId(null);
    if (disabled || !sourceId || sourceId === targetCategoryId) {
      return;
    }
    if (!sortedCategories.some((category) => category.id === sourceId)) {
      return;
    }
    onMoveCategoryToIndex(sourceId, targetIndex);
  }

  function handleDragEnd() {
    setDraggedId(null);
    setDragOverId(null);
  }

  const pendingCounts = pendingDelete
    ? itemCountsByCategory.get(pendingDelete.id) ?? { active: 0, archived: 0 }
    : { active: 0, archived: 0 };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-line bg-white p-5 shadow-sm sm:p-6">
        <div className="max-w-2xl">
          <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.16em] text-red">
            Nova categoria
          </p>
          <h2 className="mt-1.5 font-display text-lg text-ink sm:text-xl">
            Criar categoria do exame
          </h2>
          <p className="mt-1.5 font-sans text-sm leading-relaxed text-muted">
            Organize as frentes técnicas e teóricas exibidas aos alunos. Arraste as
            categorias na lista abaixo ou use as setas para definir a ordem oficial.
          </p>
        </div>

        <form onSubmit={(event) => void handleCreateSubmit(event)} className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_auto] lg:items-end">
          <div>
            <label
              htmlFor="new-category-name"
              className="block font-sans text-xs font-semibold text-ink"
            >
              Nome da categoria
            </label>
            <input
              id="new-category-name"
              type="text"
              required
              disabled={disabled}
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              placeholder="Ex.: Quebramento, Defesa Pessoal"
              className={`${inputClass} mt-1.5`}
            />
          </div>

          <div>
            <label
              htmlFor="new-category-description"
              className="block font-sans text-xs font-semibold text-ink"
            >
              Descrição curta (opcional)
            </label>
            <input
              id="new-category-description"
              type="text"
              disabled={disabled}
              value={newDescription}
              onChange={(event) => setNewDescription(event.target.value)}
              placeholder="Orientação breve exibida junto ao título da categoria"
              className={`${inputClass} mt-1.5`}
            />
          </div>

          <div className="flex flex-wrap items-center gap-4 lg:col-span-3 lg:justify-between">
            <div className="flex flex-wrap items-center gap-5">
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 font-sans text-sm font-medium text-ink">
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={newVisible}
                  onChange={(event) => setNewVisible(event.target.checked)}
                  className="h-4 w-4 rounded border-line accent-navy-deep disabled:cursor-not-allowed disabled:opacity-50"
                />
                <span>Visível no público</span>
              </label>

              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 font-sans text-sm font-medium text-ink">
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={newCumulative}
                  onChange={(event) => setNewCumulative(event.target.checked)}
                  className="h-4 w-4 rounded border-line accent-navy-deep disabled:cursor-not-allowed disabled:opacity-50"
                />
                <span>Cumulativa entre faixas</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={disabled || !newName.trim()}
              className={buttonPrimary}
            >
              Criar categoria
            </button>
          </div>
          <p className="font-sans text-xs leading-relaxed text-muted lg:col-span-3">
            Quando <strong>Cumulativa entre faixas</strong> está desmarcada, o aluno vê
            apenas os itens cadastrados na faixa selecionada (ideal para categorias como
            Físico).
          </p>
        </form>
      </section>

      <section className="rounded-2xl border border-line bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-4">
          <div>
            <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.16em] text-red">
              Ordem de exibição
            </p>
            <h2 className="mt-1 font-display text-lg text-ink sm:text-xl">
              Categorias cadastradas ({sortedCategories.length})
            </h2>
          </div>
          <p className="font-sans text-xs text-muted">
            Arraste pelo marcador à esquerda ou use os botões de seta para reordenar.
          </p>
        </div>

        {sortedCategories.length === 0 ? (
          <p className="py-10 text-center font-sans text-sm text-muted">
            Nenhuma categoria cadastrada. Use o formulário acima para criar a primeira.
          </p>
        ) : (
          <ol className="mt-4 space-y-2.5">
            {sortedCategories.map((category, index) => {
              const counts = itemCountsByCategory.get(category.id) ?? {
                active: 0,
                archived: 0,
              };
              const isEditing = editingId === category.id;
              const isDragged = draggedId === category.id;
              const isDropTarget = dragOverId === category.id && draggedId !== category.id;

              return (
                <li
                  key={category.id}
                  draggable={!isEditing && !disabled}
                  onDragStart={(event) => handleDragStart(event, category.id)}
                  onDragOver={(event) => handleDragOver(event, category.id)}
                  onDragLeave={(event) => handleDragLeave(event, category.id)}
                  onDrop={(event) => handleDrop(event, category.id, index)}
                  onDragEnd={handleDragEnd}
                  className={`rounded-2xl border p-4 transition ${
                    isDropTarget
                      ? "border-navy-light bg-surface ring-2 ring-navy-light/20"
                      : "border-line bg-white hover:border-navy-light/45"
                  } ${isDragged ? "opacity-55" : ""}`}
                >
                  {isEditing ? (
                    <form
                      onSubmit={(event) => void handleEditSubmit(event, category.id)}
                      className="space-y-3"
                    >
                      <div className="grid gap-3 md:grid-cols-2">
                        <div>
                          <label
                            htmlFor={`edit-cat-name-${category.id}`}
                            className="block font-sans text-xs font-semibold text-ink"
                          >
                            Nome da categoria
                          </label>
                          <input
                            id={`edit-cat-name-${category.id}`}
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
                            htmlFor={`edit-cat-desc-${category.id}`}
                            className="block font-sans text-xs font-semibold text-ink"
                          >
                            Descrição curta (opcional)
                          </label>
                          <input
                            id={`edit-cat-desc-${category.id}`}
                            type="text"
                            disabled={disabled}
                            value={editDescription}
                            onChange={(event) => setEditDescription(event.target.value)}
                            className={`${inputClass} mt-1`}
                          />
                        </div>
                      </div>

                      <label className="inline-flex min-h-10 cursor-pointer items-center gap-2.5 font-sans text-sm font-medium text-ink">
                        <input
                          type="checkbox"
                          disabled={disabled}
                          checked={editCumulative}
                          onChange={(event) => setEditCumulative(event.target.checked)}
                          className="h-4 w-4 rounded border-line accent-navy-deep disabled:cursor-not-allowed disabled:opacity-50"
                        />
                        <span>Cumulativa entre faixas (soma faixas anteriores no exame)</span>
                      </label>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="submit"
                          disabled={disabled || !editName.trim()}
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
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                      <div className="flex min-w-0 items-start gap-3">
                        <span
                          aria-hidden="true"
                          title="Arrastar para reordenar"
                          className="mt-0.5 flex h-8 w-8 shrink-0 cursor-grab items-center justify-center rounded-lg border border-line bg-surface text-muted active:cursor-grabbing"
                        >
                          <GripIcon />
                        </span>

                        <span className="mt-1 inline-flex h-6 min-w-8 shrink-0 items-center justify-center rounded-md bg-surface px-1.5 font-sans text-xs font-semibold tabular-nums text-navy-deep">
                          {formatPosition(index)}
                        </span>

                        <div className="min-w-0">
                          <label className="inline-flex min-h-10 cursor-pointer items-center gap-2.5 font-sans text-sm font-medium text-ink">
                        <input
                          type="checkbox"
                          disabled={disabled}
                          checked={editCumulative}
                          onChange={(event) => setEditCumulative(event.target.checked)}
                          className="h-4 w-4 rounded border-line accent-navy-deep disabled:cursor-not-allowed disabled:opacity-50"
                        />
                        <span>Cumulativa entre faixas (soma faixas anteriores no exame)</span>
                      </label>

                      <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-sans text-sm font-semibold text-ink sm:text-base">
                              {category.name}
                            </h3>
                            <span
                              className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-sans text-[11px] font-semibold ${
                                category.visible
                                  ? "bg-navy-deep/10 text-navy-deep"
                                  : "bg-surface text-muted ring-1 ring-line"
                              }`}
                            >
                              {category.visible ? "Visível" : "Oculta"}
                            </span>
                            <span
                              className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-sans text-[11px] font-semibold ${
                                category.cumulative
                                  ? "bg-surface text-navy-light ring-1 ring-line"
                                  : "bg-red/10 text-red-deep ring-1 ring-red/20"
                              }`}
                            >
                              {category.cumulative ? "Cumulativa" : "Apenas da faixa"}
                            </span>
                          </div>

                          {category.description ? (
                            <p className="mt-1 font-sans text-xs leading-relaxed text-muted">
                              {category.description}
                            </p>
                          ) : null}

                          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-sans text-xs text-muted">
                            <span>
                              {formatItemLabel(counts.active, "item ativo", "itens ativos")}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {formatItemLabel(
                                counts.archived,
                                "item arquivado",
                                "itens arquivados",
                              )}
                            </span>
                          </div>

                          {counts.active > 0 ? (
                            <p className="mt-1.5 font-sans text-[11px] text-muted">
                              Oculte a categoria ou arquive os itens ativos antes de excluir.
                            </p>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onReorderCategory(category.id, -1)}
                            disabled={disabled || index === 0}
                            aria-label={`Subir categoria ${category.name}`}
                            title="Subir categoria"
                            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-white text-ink transition hover:border-navy-light hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <ArrowUpIcon />
                          </button>
                          <button
                            type="button"
                            onClick={() => onReorderCategory(category.id, 1)}
                            disabled={disabled || index === sortedCategories.length - 1}
                            aria-label={`Descer categoria ${category.name}`}
                            title="Descer categoria"
                            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-white text-ink transition hover:border-navy-light hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <ArrowDownIcon />
                          </button>
                        </div>

                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => startEditing(category)}
                          className={buttonSecondary}
                        >
                          Editar
                        </button>

                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() =>
                            void onUpdateCategory(category.id, {
                              cumulative: !category.cumulative,
                            })
                          }
                          className={buttonSecondary}
                        >
                          {category.cumulative ? "Tornar apenas da faixa" : "Tornar cumulativa"}
                        </button>

                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() =>
                            void onUpdateCategory(category.id, {
                              visible: !category.visible,
                            })
                          }
                          className={buttonSecondary}
                        >
                          {category.visible ? "Ocultar" : "Exibir no público"}
                        </button>

                        <button
                          type="button"
                          disabled={disabled || counts.active > 0}
                          onClick={() => setPendingDelete(category)}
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
          </ol>
        )}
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
              Excluir categoria?
            </h3>
            <p className="mt-2 font-sans text-sm leading-relaxed text-muted">
              A categoria <strong className="font-semibold text-ink">{pendingDelete.name}</strong>{" "}
              será removida da lista de categorias do exame.
            </p>
            {pendingCounts.archived > 0 ? (
              <p className="mt-3 rounded-xl border border-red/25 bg-red/5 px-3.5 py-2.5 font-sans text-xs leading-relaxed text-red-deep">
                Atenção: esta categoria possui{" "}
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
                  onDeleteCategory(pendingDelete.id);
                  setPendingDelete(null);
                }}
                className="inline-flex min-h-9 items-center justify-center rounded-xl bg-red-deep px-4 py-2 font-sans text-xs font-semibold text-paper transition-colors hover:bg-red disabled:cursor-not-allowed disabled:opacity-45"
              >
                Excluir categoria
              </button>
            </div>
          </div>
        ) : null}
      </dialog>
    </div>
  );
}
