"use client";

import { formatEditedAgo } from "@/lib/graduation/admin-identity";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
} from "react";
import type {
  CategoryAnswerStyle,
  GraduationCategory,
  GraduationCurriculum,
} from "@/lib/graduation/types";
import {
  CATEGORY_ANSWER_STYLE_COPY,
  categoryAnswerStyleOf,
  categoryContentKind,
} from "@/lib/graduation/answer-style";
import AnswerStylePicker from "./AnswerStylePicker";
import CategoryRuleLegend from "@/components/graduation/CategoryRuleLegend";
import {
  getCategoryRuleTheme,
  resolveCategoryRowCumulative,
} from "@/lib/graduation/category-theme";
import CategoryRulePicker from "./CategoryRulePicker";

type CategoryManagerTabProps = {
  curriculum: GraduationCurriculum;
  disabled?: boolean;
  onCreateCategory: (input: {
    name: string;
    description: string;
    visible: boolean;
    cumulative: boolean;
    answerStyle: CategoryAnswerStyle;
  }) => boolean | Promise<boolean>;
  onUpdateCategory: (
    categoryId: string,
    patch: {
      name?: string;
      description?: string;
      visible?: boolean;
      cumulative?: boolean;
      answerStyle?: CategoryAnswerStyle;
    },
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
  const [newAnswerStyle, setNewAnswerStyle] = useState<CategoryAnswerStyle>("auto");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editCumulative, setEditCumulative] = useState(true);
  const [editAnswerStyle, setEditAnswerStyle] = useState<CategoryAnswerStyle>("auto");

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

  // O que o modo automático escolhe hoje para cada categoria, pelos itens ativos.
  const detectedStyles = useMemo(() => {
    const byCategory = new Map<string, { title: string; subtitle: string }[]>();
    for (const item of curriculum.items) {
      if (item.archivedAt !== null) continue;
      const list = byCategory.get(item.categoryId) ?? [];
      list.push(item);
      byCategory.set(item.categoryId, list);
    }
    const result = new Map<string, ReturnType<typeof categoryContentKind>>();
    for (const [categoryId, items] of byCategory) result.set(categoryId, categoryContentKind(items));
    return result;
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
      answerStyle: newAnswerStyle,
    });
    if (ok) {
      setNewName("");
      setNewDescription("");
      setNewVisible(true);
      setNewCumulative(true);
      setNewAnswerStyle("auto");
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
    setEditAnswerStyle(categoryAnswerStyleOf(category));
    setDraggedId(null);
    setDragOverId(null);
  }

  function cancelEditing() {
    setEditingId(null);
    setEditName("");
    setEditDescription("");
    setEditCumulative(true);
    setEditAnswerStyle("auto");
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
      answerStyle: editAnswerStyle,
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
      <section
        className={`${getCategoryRuleTheme(newCumulative).softCardClass} rounded-2xl border-2 p-5 shadow-sm transition-colors sm:p-6`}
      >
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

        <form onSubmit={(event) => void handleCreateSubmit(event)} className="mt-5 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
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
          </div>

          <CategoryRulePicker
            idPrefix="create-category"
            value={newCumulative}
            onChange={setNewCumulative}
            disabled={disabled}
          />

          <AnswerStylePicker
            idPrefix="create-category"
            value={newAnswerStyle}
            onChange={setNewAnswerStyle}
            disabled={disabled}
          />

          <div className="flex flex-wrap items-center justify-between gap-4">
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

            <button
              type="submit"
              disabled={disabled || !newName.trim()}
              className={buttonPrimary}
            >
              Criar categoria
            </button>
          </div>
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
        <CategoryRuleLegend className="mt-3" />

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
              const effectiveRowCumulative = resolveCategoryRowCumulative({
                categoryId: category.id,
                categoryCumulative: category.cumulative,
                editingId,
                editCumulative,
              });
              const rowTheme = getCategoryRuleTheme(effectiveRowCumulative);

              return (
                <li
                  key={category.id}
                  draggable={!isEditing && !disabled}
                  onDragStart={(event) => handleDragStart(event, category.id)}
                  onDragOver={(event) => handleDragOver(event, category.id)}
                  onDragLeave={(event) => handleDragLeave(event, category.id)}
                  onDrop={(event) => handleDrop(event, category.id, index)}
                  onDragEnd={handleDragEnd}
                  className={`${rowTheme.cardClass} rounded-2xl border-2 p-4 transition ${
                    isDropTarget ? "ring-2 ring-navy-light/30" : ""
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

                      <CategoryRulePicker
                        idPrefix={`edit-category-${category.id}`}
                        value={editCumulative}
                        onChange={setEditCumulative}
                        disabled={disabled}
                      />

                      <AnswerStylePicker
                        idPrefix={`edit-category-${category.id}`}
                        value={editAnswerStyle}
                        onChange={setEditAnswerStyle}
                        detected={detectedStyles.get(category.id) ?? null}
                        disabled={disabled}
                      />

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

                        <span className={`mt-1 inline-flex h-6 min-w-8 shrink-0 items-center justify-center rounded-md px-1.5 font-sans text-xs font-semibold tabular-nums ${rowTheme.positionBadgeClass}`}>
                          {formatPosition(index)}
                        </span>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-sans text-sm font-semibold text-ink sm:text-base">
                              {category.name}
                            </h3>
                            {!category.visible ? (
                              <span className="inline-flex items-center rounded-full bg-white/80 px-2.5 py-0.5 font-sans text-[11px] font-semibold text-muted ring-1 ring-line">
                                Oculta
                              </span>
                            ) : null}
                          </div>

                          {category.description ? (
                            <p className={`mt-1 font-sans text-xs leading-relaxed ${rowTheme.subtextClass}`}>
                              {category.description}
                            </p>
                          ) : null}

                          <div className={`mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-sans text-xs ${rowTheme.subtextClass}`}>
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
                            <span aria-hidden="true">·</span>
                            <span>
                              Treino: {CATEGORY_ANSWER_STYLE_COPY[categoryAnswerStyleOf(category)].label}
                              {categoryAnswerStyleOf(category) === "auto" && detectedStyles.get(category.id)
                                ? ` (${CATEGORY_ANSWER_STYLE_COPY[detectedStyles.get(category.id)!].label.toLowerCase()})`
                                : ""}
                            </span>
                            {category.editedAt ? (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>
                                  Editado{category.editedBy ? ` por ${category.editedBy}` : ""}{" "}
                                  {formatEditedAgo(category.editedAt)}
                                </span>
                              </>
                            ) : null}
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
