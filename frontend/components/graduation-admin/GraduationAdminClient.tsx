"use client";

import { categoryAnswerStyleOf } from "@/lib/graduation/answer-style";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
} from "react";
import Logo from "@/components/Logo";
import { BeltBadge } from "@/components/graduation/BeltBadge";
import { CategoryRuleLegend } from "@/components/graduation/CategoryRuleLegend";
import {
  getCategoryRuleTheme,
  getEditorEmptyStateCopy,
} from "@/lib/graduation/category-theme";
import type { GraduationAdminAction } from "@/lib/graduation/actions";
import {
  GraduationApiError,
  runAdminGraduationAction,
} from "@/lib/graduation/api-client";
import type { GraduationPersistenceMode } from "@/lib/graduation/db";
import {
  GraduationValidationError,
  archiveItem,
  createCategory,
  createDanBelt,
  createItem,
  deleteCategory,
  deleteDanBelt,
  getBeltIndex,
  moveCategoryToIndex,
  moveItemToIndex,
  permanentlyDeleteItem,
  reorderCategory,
  reorderItem,
  restoreItem,
  updateCategory,
  updateDanBelt,
  updateItem,
} from "@/lib/graduation/rules";
import {
  loadStoredCurriculum,
  resetStoredCurriculum,
  saveStoredCurriculum,
  subscribeCurriculumChanges,
} from "@/lib/graduation/storage";
import type {
  BeltSlug,
  CategoryAnswerStyle,
  GraduationCurriculum,
  GraduationItem,
} from "@/lib/graduation/types";
import ArchiveTab from "./ArchiveTab";
import CategoryManagerTab from "./CategoryManagerTab";
import DanManagerTab from "./DanManagerTab";
import LearningTab from "./LearningTab";
import { AdminNameDialog, PresenceBadge } from "./AdminPresence";
import { useAdminSync } from "./useAdminSync";
import { formatEditedAgo, readAdminName, saveAdminName } from "@/lib/graduation/admin-identity";
import ItemDetailPanel, {
  type ItemSaveResult,
  type ItemUpdatePatch,
} from "./ItemDetailPanel";

type AdminTab = "editor" | "categories" | "belts" | "archive" | "learning";

type GraduationAdminClientProps = {
  initialCurriculum: GraduationCurriculum;
  persistenceMode: GraduationPersistenceMode;
  blobConfigured: boolean;
};

type DatabaseActionResult =
  | { ok: true; curriculum: GraduationCurriculum }
  | { ok: false; error: string; unauthorized?: boolean; conflict?: boolean; current?: GraduationItem | null };

const inputClass =
  "min-h-11 w-full rounded-xl border border-line bg-white px-3.5 py-2.5 font-sans text-sm text-ink outline-none transition focus:border-navy-light focus:ring-2 focus:ring-navy-light/15 disabled:cursor-not-allowed disabled:bg-surface/70 disabled:opacity-65";
const buttonPrimary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-navy-deep px-4 py-2.5 font-sans text-sm font-semibold text-paper transition-colors hover:bg-navy-light disabled:cursor-not-allowed disabled:opacity-50";
const buttonSecondary =
  "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-line bg-white px-3.5 py-2 font-sans text-xs font-semibold text-ink transition-colors hover:border-navy-light hover:bg-surface";

function GripIcon() {
  return (
    <svg
      width="15"
      height="15"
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
      width="14"
      height="14"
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
      width="14"
      height="14"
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

function VideoBadgeIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M8 5.5v13l11-6.5-11-6.5Z" />
    </svg>
  );
}

function ImageBadgeIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <circle cx="8.5" cy="10" r="1.5" />
      <path d="m21 15-5-5-6 6-2-2-5 5" />
    </svg>
  );
}

function NotesBadgeIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M5 6h14M5 12h14M5 18h9" />
    </svg>
  );
}

function ExternalLinkIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M14 5h5v5" />
      <path d="M10 14 19 5" />
      <path d="M19 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h4" />
    </svg>
  );
}

function pickInitialCategoryId(curriculum: GraduationCurriculum): string {
  const sorted = [...curriculum.categories].sort((left, right) => left.order - right.order);
  const kibon = sorted.find((category) => category.slug === "kibon-donjak");
  if (kibon) {
    return kibon.id;
  }
  const firstWithItems = sorted.find((category) =>
    curriculum.items.some(
      (item) => item.archivedAt === null && item.categoryId === category.id,
    ),
  );
  return firstWithItems?.id ?? sorted[0]?.id ?? "";
}

function formatPosition(index: number): string {
  return String(index + 1).padStart(2, "0");
}

function formatCountLabel(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof GraduationApiError) {
    return error.message;
  }
  if (error instanceof GraduationValidationError) {
    return error.message;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return "Não foi possível concluir a alteração. Confira os dados informados.";
}

export default function GraduationAdminClient({
  initialCurriculum,
  persistenceMode,
  blobConfigured,
}: GraduationAdminClientProps) {
  const [curriculum, setCurriculum] = useState<GraduationCurriculum>(initialCurriculum);
  const [isBlobConfigured, setIsBlobConfigured] = useState(blobConfigured);
  const [syncRevision, setSyncRevision] = useState(0);
  const [activeTab, setActiveTab] = useState<AdminTab>("editor");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(() =>
    pickInitialCategoryId(initialCurriculum),
  );
  const [selectedBeltSlug, setSelectedBeltSlug] = useState<BeltSlug>(
    initialCurriculum.belts[0]?.slug ?? "branca",
  );
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [quickAddTitle, setQuickAddTitle] = useState("");
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);
  const [dragOverItemId, setDragOverItemId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [noticeMessage, setNoticeMessage] = useState("");
  const [resetDialogOpen, setResetDialogOpen] = useState(false);

  const resetDialogRef = useRef<HTMLDialogElement | null>(null);
  const isLocalWriteRef = useRef(false);
  const isSavingRef = useRef(false);
  const setKnownRevisionRef = useRef<(revision: number | undefined) => void>(() => {});
  const [adminName, setAdminName] = useState("");
  const [nameDialogOpen, setNameDialogOpen] = useState(false);
  const [itemEditing, setItemEditing] = useState(false);
  const sessionExpiredRef = useRef(false);

  useEffect(() => {
    if (persistenceMode !== "local") {
      return;
    }

    let active = true;

    const hydrate = () => {
      if (!active) {
        return;
      }
      setCurriculum(loadStoredCurriculum(initialCurriculum));
      setSyncRevision((revision) => revision + 1);
    };

    queueMicrotask(hydrate);

    const unsubscribe = subscribeCurriculumChanges(initialCurriculum, (next) => {
      if (active && !isLocalWriteRef.current) {
        setCurriculum(next);
        setSyncRevision((revision) => revision + 1);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [initialCurriculum, persistenceMode]);

  useEffect(() => {
    const dialog = resetDialogRef.current;
    if (!dialog) {
      return;
    }
    if (resetDialogOpen && !dialog.open) {
      dialog.showModal();
    } else if (!resetDialogOpen && dialog.open) {
      dialog.close();
    }
  }, [resetDialogOpen]);

  const sortedCategories = useMemo(
    () => [...curriculum.categories].sort((left, right) => left.order - right.order),
    [curriculum.categories],
  );

  const sortedBelts = useMemo(
    () => [...curriculum.belts].sort((left, right) => left.order - right.order),
    [curriculum.belts],
  );

  const effectiveCategory = useMemo(() => {
    if (sortedCategories.length === 0) {
      return null;
    }
    return (
      sortedCategories.find((category) => category.id === selectedCategoryId) ??
      sortedCategories[0]
    );
  }, [sortedCategories, selectedCategoryId]);

  const effectiveBelt = useMemo(() => {
    if (sortedBelts.length === 0) {
      return null;
    }
    return (
      sortedBelts.find((belt) => belt.slug === selectedBeltSlug) ?? sortedBelts[0]
    );
  }, [sortedBelts, selectedBeltSlug]);

  const archivedCount = useMemo(
    () => curriculum.items.filter((item) => item.archivedAt !== null).length,
    [curriculum.items],
  );

  const beltCountsForSelectedCategory = useMemo(() => {
    const newCounts = new Map<BeltSlug, number>();
    if (effectiveCategory) {
      for (const item of curriculum.items) {
        if (item.archivedAt === null && item.categoryId === effectiveCategory.id) {
          newCounts.set(item.beltSlug, (newCounts.get(item.beltSlug) ?? 0) + 1);
        }
      }
    }

    const cumulative = new Map<BeltSlug, { newCount: number; cumulativeCount: number }>();
    let runningTotal = 0;
    for (const belt of sortedBelts) {
      const beltIndex = getBeltIndex(sortedBelts, belt.slug);
      const added = beltIndex >= 0 ? (newCounts.get(belt.slug) ?? 0) : 0;
      runningTotal += added;
      cumulative.set(belt.slug, {
        newCount: added,
        cumulativeCount: runningTotal,
      });
    }
    return cumulative;
  }, [curriculum.items, effectiveCategory, sortedBelts]);

  const bucketItems = useMemo<GraduationItem[]>(() => {
    if (!effectiveCategory || !effectiveBelt) {
      return [];
    }
    return curriculum.items
      .filter(
        (item) =>
          item.archivedAt === null &&
          item.categoryId === effectiveCategory.id &&
          item.beltSlug === effectiveBelt.slug,
      )
      .sort((left, right) => left.order - right.order);
  }, [curriculum.items, effectiveCategory, effectiveBelt]);

  const emptyCopy = getEditorEmptyStateCopy(effectiveCategory?.cumulative ?? true);

  const effectiveSelectedItem = useMemo(() => {
    if (bucketItems.length === 0) {
      return null;
    }
    if (selectedItemId) {
      const matched = bucketItems.find((item) => item.id === selectedItemId);
      if (matched) {
        return matched;
      }
    }
    return bucketItems[0];
  }, [bucketItems, selectedItemId]);

  // Vários lugares com o Construtor aberto: quem está online e conteúdo sempre atualizado.
  const syncEnabled = persistenceMode === "database" && !sessionExpired;
  const adminSync = useAdminSync({
    enabled: syncEnabled,
    name: adminName,
    itemId: activeTab === "editor" ? (effectiveSelectedItem?.id ?? null) : null,
    editing: activeTab === "editor" && itemEditing,
    isBusy: () => isSavingRef.current,
    onRemoteCurriculum: (next, nextBlobConfigured) => {
      setCurriculum(next);
      if (typeof nextBlobConfigured === "boolean") setIsBlobConfigured(nextBlobConfigured);
    },
  });
  useEffect(() => {
    setKnownRevisionRef.current = adminSync.setKnownRevision;
  }, [adminSync.setKnownRevision]);

  // Nome salvo no aparelho; pergunta uma vez quando ainda não há.
  useEffect(() => {
    if (persistenceMode !== "database") return;
    queueMicrotask(() => {
      const stored = readAdminName();
      setAdminName(stored);
      if (!stored) setNameDialogOpen(true);
    });
  }, [persistenceMode]);

  const othersOnSelectedItem = useMemo(
    () =>
      adminSync.others
        .filter((entry) => effectiveSelectedItem && entry.itemId === effectiveSelectedItem.id)
        .map((entry) => entry.name.trim() || "Outra pessoa"),
    [adminSync.others, effectiveSelectedItem],
  );

  const commitCurriculum = useCallback(
    (
      next: GraduationCurriculum,
      notice: string,
      options?: { showTopError?: boolean },
    ): ItemSaveResult => {
      isLocalWriteRef.current = true;
      let result: ItemSaveResult;
      try {
        result = saveStoredCurriculum(next);
      } finally {
        isLocalWriteRef.current = false;
      }

      if (!result.ok) {
        setErrorMessage(options?.showTopError === false ? "" : result.error);
        setNoticeMessage("");
        return result;
      }

      setCurriculum(next);
      setErrorMessage("");
      setNoticeMessage(notice);
      return result;
    },
    [],
  );

  const executeDatabaseAction = useCallback(
    async (
      action: GraduationAdminAction,
      notice: string | ((nextCurriculum: GraduationCurriculum) => string),
      options?: { showTopError?: boolean },
    ): Promise<DatabaseActionResult> => {
      if (sessionExpiredRef.current) {
        return {
          ok: false,
          error: "Sua sessão administrativa expirou. Entre novamente para continuar salvando.",
          unauthorized: true,
        };
      }

      if (isSavingRef.current) {
        return {
          ok: false,
          error: "Aguarde a alteração anterior terminar de salvar.",
        };
      }

      isSavingRef.current = true;
      setIsSaving(true);
      setErrorMessage("");

      try {
        const payload = await runAdminGraduationAction(action);
        setKnownRevisionRef.current(payload.revision);
        setCurriculum(payload.curriculum);
        setIsBlobConfigured(payload.blobConfigured);
        sessionExpiredRef.current = false;
        setSessionExpired(false);
        setErrorMessage("");
        setNoticeMessage(
          typeof notice === "function" ? notice(payload.curriculum) : notice,
        );
        return { ok: true, curriculum: payload.curriculum };
      } catch (error) {
        const message = getErrorMessage(error);
        setNoticeMessage("");
        if (error instanceof GraduationApiError && error.unauthorized) {
          sessionExpiredRef.current = true;
          setSessionExpired(true);
          setErrorMessage("");
          return { ok: false, error: message, unauthorized: true };
        }
        if (error instanceof GraduationApiError && error.conflict) {
          return { ok: false, error: message, conflict: true, current: error.current };
        }
        if (options?.showTopError !== false) {
          setErrorMessage(message);
        }
        return { ok: false, error: message };
      } finally {
        isSavingRef.current = false;
        setIsSaving(false);
      }
    },
    [],
  );

  function switchTab(nextTab: AdminTab) {
    setActiveTab(nextTab);
    setDraggedItemId(null);
    setDragOverItemId(null);
    setErrorMessage("");
  }

  function handleSelectCategory(categoryId: string) {
    setSelectedCategoryId(categoryId);
    setSelectedItemId(null);
    setDraggedItemId(null);
    setDragOverItemId(null);
    setErrorMessage("");
  }

  function handleSelectBelt(beltSlug: BeltSlug) {
    setSelectedBeltSlug(beltSlug);
    setSelectedItemId(null);
    setDraggedItemId(null);
    setDragOverItemId(null);
    setErrorMessage("");
  }

  async function handleQuickAddSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!effectiveCategory || !effectiveBelt) {
      setErrorMessage("Crie uma categoria antes de adicionar movimentos.");
      return;
    }

    if (persistenceMode === "database") {
      if (sessionExpiredRef.current || isSavingRef.current) {
        return;
      }

      const previousIds = new Set(curriculum.items.map((item) => item.id));
      const trimmedTitle = quickAddTitle.trim();
      const targetCategoryId = effectiveCategory.id;
      const targetBeltSlug = effectiveBelt.slug;
      const targetBeltName = effectiveBelt.name;

      const result = await executeDatabaseAction(
        {
          type: "create-item",
          categoryId: targetCategoryId,
          beltSlug: targetBeltSlug,
          title: quickAddTitle,
        },
        (nextCurriculum) => {
          const created =
            nextCurriculum.items.find(
              (item) =>
                !previousIds.has(item.id) &&
                item.categoryId === targetCategoryId &&
                item.beltSlug === targetBeltSlug,
            ) ?? nextCurriculum.items.find((item) => !previousIds.has(item.id));
          return `Movimento "${created?.title ?? trimmedTitle}" adicionado em ${targetBeltName}.`;
        },
      );

      if (result.ok) {
        const created =
          result.curriculum.items.find(
            (item) =>
              !previousIds.has(item.id) &&
              item.categoryId === targetCategoryId &&
              item.beltSlug === targetBeltSlug,
          ) ?? result.curriculum.items.find((item) => !previousIds.has(item.id));
        if (created) {
          setSelectedItemId(created.id);
        }
        setQuickAddTitle("");
      }
      return;
    }

    try {
      const result = createItem(curriculum, {
        categoryId: effectiveCategory.id,
        beltSlug: effectiveBelt.slug,
        title: quickAddTitle,
      });
      const saved = commitCurriculum(
        result.curriculum,
        `Movimento "${result.item.title}" adicionado em ${effectiveBelt.name}.`,
      );
      if (saved.ok) {
        setSelectedItemId(result.item.id);
        setQuickAddTitle("");
      }
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
      setNoticeMessage("");
    }
  }

  async function handleSaveItem(
    itemId: string,
    patch: ItemUpdatePatch,
    options?: { expectedEditedAt?: string | null; force?: boolean },
  ): Promise<ItemSaveResult> {
    const previousItem = curriculum.items.find((entry) => entry.id === itemId);
    const movedBelt = Boolean(
      patch.beltSlug && previousItem && patch.beltSlug !== previousItem.beltSlug,
    );

    if (persistenceMode === "database") {
      const destinationBelt = patch.beltSlug
        ? curriculum.belts.find((belt) => belt.slug === patch.beltSlug)
        : undefined;
      const notice =
        movedBelt && patch.beltSlug
          ? `Movimento atualizado e movido para ${destinationBelt?.name ?? patch.beltSlug}.`
          : ""; // O próprio painel do item mostra "Salvando..." e "Salvo".

      const result = await executeDatabaseAction(
        {
          type: "update-item",
          itemId,
          patch,
          ...(options && options.expectedEditedAt !== undefined
            ? { expectedEditedAt: options.expectedEditedAt }
            : {}),
          ...(options?.force ? { force: true } : {}),
        },
        notice,
        { showTopError: false },
      );

      if (result.ok) {
        if (movedBelt && patch.beltSlug) {
          setSelectedBeltSlug(patch.beltSlug);
          setSelectedItemId(itemId);
        }
        return { ok: true, item: result.curriculum.items.find((entry) => entry.id === itemId) };
      }

      return { ok: false, error: result.error, conflict: result.conflict, current: result.current };
    }

    try {
      const next = updateItem(curriculum, itemId, patch);
      if (movedBelt && patch.beltSlug) {
        const destinationBelt = next.belts.find((belt) => belt.slug === patch.beltSlug);
        const saved = commitCurriculum(
          next,
          `Movimento atualizado e movido para ${destinationBelt?.name ?? patch.beltSlug}.`,
          { showTopError: false },
        );
        if (saved.ok) {
          setSelectedBeltSlug(patch.beltSlug);
          setSelectedItemId(itemId);
        }
        return saved;
      }

      return commitCurriculum(next, "", {
        showTopError: false,
      });
    } catch (error) {
      const message = getErrorMessage(error);
      setErrorMessage("");
      setNoticeMessage("");
      return { ok: false, error: message };
    }
  }

  function handleReorderItem(itemId: string, direction: -1 | 1) {
    if (persistenceMode === "database") {
      void executeDatabaseAction(
        { type: "reorder-item", itemId, direction },
        "Ordem dos movimentos atualizada.",
      );
      return;
    }

    try {
      const next = reorderItem(curriculum, itemId, direction);
      commitCurriculum(next, "Ordem dos movimentos atualizada.");
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
      setNoticeMessage("");
    }
  }

  function handleMoveItemToIndex(itemId: string, targetIndex: number) {
    if (persistenceMode === "database") {
      void executeDatabaseAction(
        { type: "move-item", itemId, targetIndex },
        "Ordem dos movimentos atualizada.",
      );
      return;
    }

    try {
      const next = moveItemToIndex(curriculum, itemId, targetIndex);
      commitCurriculum(next, "Ordem dos movimentos atualizada.");
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
      setNoticeMessage("");
    }
  }

  function handleArchiveItem(itemId: string) {
    const targetItem = curriculum.items.find((entry) => entry.id === itemId);

    if (persistenceMode === "database") {
      void executeDatabaseAction(
        { type: "archive-item", itemId },
        `Movimento "${targetItem?.title ?? ""}" movido para a aba Arquivo.`,
      ).then((result) => {
        if (result.ok) {
          setSelectedItemId(null);
          setDraggedItemId(null);
          setDragOverItemId(null);
        }
      });
      return;
    }

    try {
      const next = archiveItem(curriculum, itemId);
      const saved = commitCurriculum(
        next,
        `Movimento "${targetItem?.title ?? ""}" movido para a aba Arquivo.`,
      );
      if (saved.ok) {
        setSelectedItemId(null);
        setDraggedItemId(null);
        setDragOverItemId(null);
      }
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
      setNoticeMessage("");
    }
  }

  function handleRestoreItem(itemId: string) {
    const targetItem = curriculum.items.find((entry) => entry.id === itemId);

    if (persistenceMode === "database") {
      void executeDatabaseAction(
        { type: "restore-item", itemId },
        `Movimento "${targetItem?.title ?? ""}" restaurado para a lista ativa.`,
      ).then((result) => {
        if (result.ok && targetItem) {
          setSelectedCategoryId(targetItem.categoryId);
          setSelectedBeltSlug(targetItem.beltSlug);
          setSelectedItemId(targetItem.id);
        }
      });
      return;
    }

    try {
      const next = restoreItem(curriculum, itemId);
      const saved = commitCurriculum(
        next,
        `Movimento "${targetItem?.title ?? ""}" restaurado para a lista ativa.`,
      );
      if (saved.ok && targetItem) {
        setSelectedCategoryId(targetItem.categoryId);
        setSelectedBeltSlug(targetItem.beltSlug);
        setSelectedItemId(targetItem.id);
      }
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
      setNoticeMessage("");
    }
  }

  function handlePermanentlyDeleteItem(itemId: string) {
    const targetItem = curriculum.items.find((entry) => entry.id === itemId);

    if (persistenceMode === "database") {
      void executeDatabaseAction(
        { type: "delete-item", itemId },
        `Movimento "${targetItem?.title ?? ""}" excluído definitivamente.`,
      );
      return;
    }

    try {
      const next = permanentlyDeleteItem(curriculum, itemId);
      commitCurriculum(
        next,
        `Movimento "${targetItem?.title ?? ""}" excluído definitivamente.`,
      );
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
      setNoticeMessage("");
    }
  }

  async function handleCreateCategory(input: {
    name: string;
    description: string;
    visible: boolean;
    cumulative: boolean;
    answerStyle: CategoryAnswerStyle;
  }): Promise<boolean> {
    if (persistenceMode === "database") {
      if (sessionExpiredRef.current || isSavingRef.current) {
        return false;
      }
      try {
        const preview = createCategory(curriculum, input);
        const result = await executeDatabaseAction(
          {
            type: "create-category",
            name: input.name,
            description: input.description,
            visible: input.visible,
            cumulative: input.cumulative,
            answerStyle: input.answerStyle,
          },
          `Categoria "${preview.category.name}" criada.`,
        );
        return result.ok;
      } catch (error) {
        setErrorMessage(getErrorMessage(error));
        setNoticeMessage("");
        return false;
      }
    }

    try {
      const result = createCategory(curriculum, input);
      return commitCurriculum(
        result.curriculum,
        `Categoria "${result.category.name}" criada.`,
      ).ok;
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
      setNoticeMessage("");
      return false;
    }
  }

  async function handleUpdateCategory(
    categoryId: string,
    patch: {
      name?: string;
      description?: string;
      visible?: boolean;
      cumulative?: boolean;
      answerStyle?: CategoryAnswerStyle;
    },
  ): Promise<boolean> {
    if (persistenceMode === "database") {
      if (sessionExpiredRef.current || isSavingRef.current) {
        return false;
      }
      try {
        const next = updateCategory(curriculum, categoryId, patch);
        const updated = next.categories.find((category) => category.id === categoryId);
        let notice = "Categoria atualizada.";
        if (
          patch.visible !== undefined &&
          patch.name === undefined &&
          patch.description === undefined &&
          patch.cumulative === undefined
        ) {
          notice = patch.visible
            ? `Categoria "${updated?.name ?? ""}" exibida no público.`
            : `Categoria "${updated?.name ?? ""}" ocultada do público.`;
        } else if (
          patch.cumulative !== undefined &&
          patch.name === undefined &&
          patch.description === undefined &&
          patch.visible === undefined
        ) {
          notice = patch.cumulative
            ? `Categoria "${updated?.name ?? ""}" definida como cumulativa entre faixas.`
            : `Categoria "${updated?.name ?? ""}" definida como apenas da faixa atual.`;
        }
        const result = await executeDatabaseAction(
          { type: "update-category", categoryId, patch },
          notice,
        );
        return result.ok;
      } catch (error) {
        setErrorMessage(getErrorMessage(error));
        setNoticeMessage("");
        return false;
      }
    }

    try {
      const next = updateCategory(curriculum, categoryId, patch);
      const updated = next.categories.find((category) => category.id === categoryId);
      let notice = "Categoria atualizada.";
      if (
        patch.visible !== undefined &&
        patch.name === undefined &&
        patch.description === undefined &&
        patch.cumulative === undefined
      ) {
        notice = patch.visible
          ? `Categoria "${updated?.name ?? ""}" exibida no público.`
          : `Categoria "${updated?.name ?? ""}" ocultada do público.`;
      } else if (
        patch.cumulative !== undefined &&
        patch.name === undefined &&
        patch.description === undefined &&
        patch.visible === undefined
      ) {
        notice = patch.cumulative
          ? `Categoria "${updated?.name ?? ""}" definida como cumulativa entre faixas.`
          : `Categoria "${updated?.name ?? ""}" definida como apenas da faixa atual.`;
      }
      return commitCurriculum(next, notice).ok;
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
      setNoticeMessage("");
      return false;
    }
  }

  function handleReorderCategory(categoryId: string, direction: -1 | 1) {
    if (persistenceMode === "database") {
      void executeDatabaseAction(
        { type: "reorder-category", categoryId, direction },
        "Ordem das categorias atualizada.",
      );
      return;
    }

    try {
      const next = reorderCategory(curriculum, categoryId, direction);
      commitCurriculum(next, "Ordem das categorias atualizada.");
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
      setNoticeMessage("");
    }
  }

  function handleMoveCategoryToIndex(categoryId: string, targetIndex: number) {
    if (persistenceMode === "database") {
      void executeDatabaseAction(
        { type: "move-category", categoryId, targetIndex },
        "Ordem das categorias atualizada.",
      );
      return;
    }

    try {
      const next = moveCategoryToIndex(curriculum, categoryId, targetIndex);
      commitCurriculum(next, "Ordem das categorias atualizada.");
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
      setNoticeMessage("");
    }
  }

  function handleDeleteCategory(categoryId: string) {
    const target = curriculum.categories.find((category) => category.id === categoryId);

    if (persistenceMode === "database") {
      void executeDatabaseAction(
        { type: "delete-category", categoryId },
        `Categoria "${target?.name ?? ""}" excluída.`,
      );
      return;
    }

    try {
      const next = deleteCategory(curriculum, categoryId);
      commitCurriculum(
        next,
        `Categoria "${target?.name ?? ""}" excluída.`,
      );
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
      setNoticeMessage("");
    }
  }

  async function handleCreateDan(input: {
    name: string;
    grade: string;
  }): Promise<boolean> {
    if (persistenceMode === "database") {
      if (sessionExpiredRef.current || isSavingRef.current) {
        return false;
      }
      try {
        const preview = createDanBelt(curriculum, input);
        const result = await executeDatabaseAction(
          { type: "create-dan", name: input.name, grade: input.grade },
          `Graduação "${preview.belt.name}" criada e pronta para receber movimentos.`,
        );
        return result.ok;
      } catch (error) {
        setErrorMessage(getErrorMessage(error));
        setNoticeMessage("");
        return false;
      }
    }

    try {
      const result = createDanBelt(curriculum, input);
      return commitCurriculum(
        result.curriculum,
        `Graduação "${result.belt.name}" criada e pronta para receber movimentos.`,
      ).ok;
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
      setNoticeMessage("");
      return false;
    }
  }

  async function handleUpdateDan(
    beltSlug: BeltSlug,
    patch: { name?: string; grade?: string },
  ): Promise<boolean> {
    if (persistenceMode === "database") {
      if (sessionExpiredRef.current || isSavingRef.current) {
        return false;
      }
      try {
        updateDanBelt(curriculum, beltSlug, patch);
        const result = await executeDatabaseAction(
          { type: "update-dan", beltSlug, patch },
          "Informações do Dan atualizadas.",
        );
        return result.ok;
      } catch (error) {
        setErrorMessage(getErrorMessage(error));
        setNoticeMessage("");
        return false;
      }
    }

    try {
      const next = updateDanBelt(curriculum, beltSlug, patch);
      return commitCurriculum(next, "Informações do Dan atualizadas.").ok;
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
      setNoticeMessage("");
      return false;
    }
  }

  function handleDeleteDan(beltSlug: BeltSlug) {
    const target = curriculum.belts.find((belt) => belt.slug === beltSlug);

    if (persistenceMode === "database") {
      void executeDatabaseAction(
        { type: "delete-dan", beltSlug },
        `Graduação "${target?.name ?? ""}" excluída.`,
      );
      return;
    }

    try {
      const next = deleteDanBelt(curriculum, beltSlug);
      commitCurriculum(next, `Graduação "${target?.name ?? ""}" excluída.`);
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
      setNoticeMessage("");
    }
  }

  function handleConfirmReset() {
    if (persistenceMode !== "local") {
      setResetDialogOpen(false);
      return;
    }

    isLocalWriteRef.current = true;
    let restored: GraduationCurriculum;
    try {
      restored = resetStoredCurriculum(initialCurriculum);
    } finally {
      isLocalWriteRef.current = false;
    }
    setCurriculum(restored);
    setSyncRevision((revision) => revision + 1);
    setSelectedCategoryId(pickInitialCategoryId(restored));
    setSelectedBeltSlug(restored.belts[0]?.slug ?? "branca");
    setSelectedItemId(null);
    setDraggedItemId(null);
    setDragOverItemId(null);
    setResetDialogOpen(false);
    setErrorMessage("");
    setNoticeMessage("Dados iniciais restaurados neste navegador.");
  }

  function handleItemDragStart(event: DragEvent<HTMLLIElement>, itemId: string) {
    if (isSavingRef.current || sessionExpiredRef.current) {
      event.preventDefault();
      return;
    }
    setDraggedItemId(itemId);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", itemId);
  }

  function handleItemDragOver(event: DragEvent<HTMLLIElement>, targetItemId: string) {
    event.preventDefault();
    if (isSavingRef.current || sessionExpiredRef.current) {
      return;
    }
    event.dataTransfer.dropEffect = "move";
    if (draggedItemId && draggedItemId !== targetItemId) {
      setDragOverItemId(targetItemId);
    }
  }

  function handleItemDragLeave(event: DragEvent<HTMLLIElement>, targetItemId: string) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setDragOverItemId((current) => (current === targetItemId ? null : current));
    }
  }

  function handleItemDrop(
    event: DragEvent<HTMLLIElement>,
    targetItemId: string,
    targetIndex: number,
  ) {
    event.preventDefault();
    const sourceId = draggedItemId ?? event.dataTransfer.getData("text/plain");
    setDraggedItemId(null);
    setDragOverItemId(null);
    if (
      isSavingRef.current ||
      sessionExpiredRef.current ||
      !sourceId ||
      sourceId === targetItemId
    ) {
      return;
    }
    if (!bucketItems.some((item) => item.id === sourceId)) {
      return;
    }
    handleMoveItemToIndex(sourceId, targetIndex);
  }

  function handleItemDragEnd() {
    setDraggedItemId(null);
    setDragOverItemId(null);
  }

  const tabs: ReadonlyArray<{ id: AdminTab; label: string }> = [
    { id: "editor", label: "Editor" },
    { id: "categories", label: `Categorias (${curriculum.categories.length})` },
    { id: "belts", label: `Faixas e Dans (${curriculum.belts.length})` },
    { id: "archive", label: `Arquivo (${archivedCount})` },
    { id: "learning", label: "Aprendizado" },
  ];

  return (
    <div className="min-h-screen bg-surface text-ink">
      {persistenceMode === "local" ? (
        <div className="border-b border-amber-300 bg-amber-50 px-4 py-2.5 text-amber-950 sm:px-8">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
            <p className="font-sans text-xs font-medium leading-relaxed sm:text-sm">
              Modo local (DATABASE_URL não configurada): alterações salvas apenas neste
              navegador.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/graduacao"
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-amber-400/80 bg-white px-3 py-1 font-sans text-xs font-semibold text-amber-950 transition hover:bg-amber-100/70"
              >
                <span>Abrir /graduacao</span>
                <ExternalLinkIcon />
              </Link>
              <button
                type="button"
                onClick={() => setResetDialogOpen(true)}
                className="inline-flex min-h-8 items-center rounded-lg border border-amber-400/80 bg-amber-100/70 px-3 py-1 font-sans text-xs font-semibold text-amber-950 transition hover:bg-amber-200/70"
              >
                Restaurar dados iniciais
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <header className="border-b border-white/10 bg-navy-deep px-4 py-4 text-paper sm:px-8">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Logo className="h-9 w-9" />
            <div>
              <span className="block font-brand text-sm tracking-wide text-paper">
                UNIÃO ANDRADE
              </span>
              <span className="block font-sans text-[10px] tracking-[0.2em] text-red">
                ÁREA DA EQUIPE
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            {syncEnabled ? (
              <PresenceBadge
                presence={adminSync.presence}
                clientId={adminSync.clientId}
                myName={adminName}
                lastSyncAt={adminSync.lastSyncAt}
                onChangeName={() => setNameDialogOpen(true)}
              />
            ) : null}
            <Link
              href="/admin"
              className="font-sans text-xs font-semibold text-white/80 underline decoration-white/25 underline-offset-4 transition hover:text-paper sm:text-sm"
            >
              Voltar ao painel
            </Link>
          </div>
        </div>
      </header>

      <AdminNameDialog
        open={nameDialogOpen}
        initialName={adminName}
        onSave={(name) => {
          setAdminName(saveAdminName(name));
          setNameDialogOpen(false);
        }}
        onClose={() => setNameDialogOpen(false)}
      />

      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-8 sm:py-8">
        <div className="flex flex-col gap-5 border-b border-line pb-5">
          <div>
            <p className="font-sans text-xs font-semibold uppercase tracking-[0.17em] text-red">
              Central de Graduação
            </p>
            <h1 className="mt-1.5 font-display text-2xl text-ink sm:text-3xl">
              Gestão de categorias, faixas e movimentos
            </h1>
          </div>

          <div
            role="tablist"
            aria-label="Seções do painel de graduação"
            className="flex max-w-full flex-nowrap gap-1.5 self-start overflow-x-auto rounded-2xl border border-line bg-white p-1.5 shadow-xs"
          >
            {tabs.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => switchTab(tab.id)}
                  className={`min-h-9 shrink-0 whitespace-nowrap rounded-xl px-3.5 py-2 font-sans text-xs font-semibold transition sm:text-sm ${
                    selected
                      ? "bg-navy-deep text-paper shadow-xs"
                      : "text-muted hover:bg-surface hover:text-ink"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {sessionExpired ? (
          <div
            role="alert"
            className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red/40 bg-red/5 px-4 py-3.5 text-red-deep shadow-xs"
          >
            <p className="font-sans text-sm font-medium">
              Sua sessão administrativa expirou. Entre novamente para continuar salvando.
            </p>
            <Link
              href="/admin/login"
              className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-xl bg-navy-deep px-4 py-2 font-sans text-xs font-semibold text-paper transition-colors hover:bg-navy-light"
            >
              Entrar novamente
            </Link>
          </div>
        ) : null}

        {errorMessage ? (
          <div
            role="alert"
            className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red/30 bg-white px-4 py-3.5 text-red-deep shadow-xs"
          >
            <p className="font-sans text-sm font-medium">{errorMessage}</p>
            <button
              type="button"
              onClick={() => setErrorMessage("")}
              className="font-sans text-xs font-semibold underline underline-offset-4 hover:text-red"
            >
              Fechar
            </button>
          </div>
        ) : null}

        {noticeMessage ? (
          <div
            role="status"
            className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-navy-light/30 bg-white px-4 py-3.5 text-navy-deep shadow-xs"
          >
            <p className="font-sans text-sm font-medium">{noticeMessage}</p>
            <button
              type="button"
              onClick={() => setNoticeMessage("")}
              className="font-sans text-xs font-semibold text-muted underline underline-offset-4 hover:text-ink"
            >
              Fechar
            </button>
          </div>
        ) : null}

        <div className="mt-6">
          {activeTab === "editor" ? (
            <div className="grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)_minmax(340px,400px)] lg:items-start">
              <section className="rounded-2xl border border-line bg-white p-4 shadow-sm">
                <div>
                  <label
                    htmlFor="editor-category-select"
                    className="block font-sans text-[11px] font-semibold uppercase tracking-[0.15em] text-red"
                  >
                    Categoria
                  </label>

                  <div
                    className={
                      effectiveCategory
                        ? `${getCategoryRuleTheme(effectiveCategory.cumulative).softCardClass} mt-2 rounded-xl border p-3 transition-colors`
                        : "mt-2"
                    }
                  >
                  <select
                    id="editor-category-select"
                    value={effectiveCategory?.id ?? ""}
                    onChange={(event) => handleSelectCategory(event.target.value)}
                    disabled={sortedCategories.length === 0}
                    className={inputClass}
                  >
                    {sortedCategories.map((category, index) => (
                      <option key={category.id} value={category.id}>
                        {formatPosition(index)} {category.name}
                        {category.visible ? "" : " (oculta)"}
                      </option>
                    ))}
                  </select>
                  </div>

                  <CategoryRuleLegend compact className="mt-3" />
                </div>

                <div className="mt-5 border-t border-line pt-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.15em] text-red">
                      Faixas e Dans
                    </p>
                    <button
                      type="button"
                      onClick={() => switchTab("belts")}
                      className="font-sans text-xs font-semibold text-navy-light underline decoration-line underline-offset-4 hover:text-navy-deep"
                    >
                      + Adicionar Dan
                    </button>
                  </div>

                  <ul className="mt-3 space-y-1.5">
                    {sortedBelts.map((belt) => {
                      const isSelected = effectiveBelt?.slug === belt.slug;
                      const counts = beltCountsForSelectedCategory.get(belt.slug) ?? {
                        newCount: 0,
                        cumulativeCount: 0,
                      };

                      return (
                        <li key={belt.slug}>
                          <button
                            type="button"
                            onClick={() => handleSelectBelt(belt.slug)}
                            aria-current={isSelected ? "true" : undefined}
                            className={`w-full rounded-xl border px-3 py-2.5 text-left transition ${
                              isSelected
                                ? "border-navy-deep bg-navy-deep text-paper shadow-xs"
                                : "border-line bg-surface/50 text-ink hover:border-navy-light hover:bg-surface"
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <BeltBadge beltColor={belt.beltColor} compact />
                              <span className="truncate font-sans text-xs font-semibold sm:text-sm">
                                {belt.name}
                              </span>
                            </div>
                            <p
                              className={`mt-1 font-sans text-[11px] ${
                                isSelected ? "text-white/70" : "text-muted"
                              }`}
                            >
                              {belt.grade}
                            </p>
                            <p
                              className={`mt-1 font-sans text-[11px] font-medium tabular-nums ${
                                isSelected ? "text-white/90" : "text-navy-light"
                              }`}
                            >
                              {effectiveCategory?.cumulative === false ? (
                                formatCountLabel(
                                  counts.newCount,
                                  "item nesta faixa",
                                  "itens nesta faixa",
                                )
                              ) : (
                                <>
                                  {formatCountLabel(counts.newCount, "novo", "novos")} ·{" "}
                                  {counts.cumulativeCount} no exame
                                </>
                              )}
                            </p>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </section>

              <section className="min-w-0 rounded-2xl border border-line bg-white p-5 shadow-sm">
                <div
                  className={`flex flex-wrap items-start justify-between gap-3 ${
                    effectiveCategory
                      ? `${getCategoryRuleTheme(effectiveCategory.cumulative).cardClass} rounded-2xl border-2 p-4 transition-colors`
                      : "rounded-2xl border border-line bg-surface p-4"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.16em] text-red">
                      {effectiveCategory?.name ?? "Sem categoria"}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
                      {effectiveBelt ? (
                        <BeltBadge beltColor={effectiveBelt.beltColor} />
                      ) : null}
                      <h2 className="font-display text-lg text-ink sm:text-xl">
                        {effectiveBelt?.name ?? "Selecione uma faixa"}
                      </h2>
                    </div>
                  </div>

                  <span className="shrink-0 rounded-full border border-line bg-surface px-3 py-1 font-sans text-xs font-semibold tabular-nums text-navy-deep">
                    {formatCountLabel(bucketItems.length, "movimento ativo", "movimentos ativos")}
                  </span>
                </div>

                <form
                  onSubmit={(event) => void handleQuickAddSubmit(event)}
                  className="mt-4 flex flex-col gap-2.5 sm:flex-row"
                >
                  <label htmlFor="quick-add-movement" className="sr-only">
                    Novo movimento
                  </label>
                  <input
                    id="quick-add-movement"
                    type="text"
                    value={quickAddTitle}
                    onChange={(event) => setQuickAddTitle(event.target.value)}
                    placeholder="Novo movimento nesta faixa e categoria"
                    disabled={
                      isSaving || sessionExpired || !effectiveCategory || !effectiveBelt
                    }
                    className={inputClass}
                  />
                  <button
                    type="submit"
                    disabled={
                      isSaving ||
                      sessionExpired ||
                      !quickAddTitle.trim() ||
                      !effectiveCategory ||
                      !effectiveBelt
                    }
                    className={`${buttonPrimary} shrink-0`}
                  >
                    {isSaving ? "Salvando..." : "Adicionar"}
                  </button>
                </form>

                <div className="mt-4">
                  {bucketItems.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-line bg-surface/45 px-5 py-10 text-center">
                      <p className="font-sans text-sm font-medium text-ink">
                        {emptyCopy.title}
                      </p>
                      <p className="mt-1 font-sans text-xs leading-relaxed text-muted">
                        {emptyCopy.description}
                      </p>
                    </div>
                  ) : (
                    <>
                      <p className="mb-2.5 font-sans text-xs text-muted">
                        Arraste um movimento para mudar a ordem de execução ou use as setas.
                      </p>
                      <ol className="space-y-2">
                        {bucketItems.map((item, index) => {
                          const isSelected = effectiveSelectedItem?.id === item.id;
                          const isDragged = draggedItemId === item.id;
                          const isDropTarget =
                            dragOverItemId === item.id && draggedItemId !== item.id;

                          return (
                            <li
                              key={item.id}
                              draggable={!isSaving && !sessionExpired}
                              onDragStart={(event) => handleItemDragStart(event, item.id)}
                              onDragOver={(event) => handleItemDragOver(event, item.id)}
                              onDragLeave={(event) => handleItemDragLeave(event, item.id)}
                              onDrop={(event) => handleItemDrop(event, item.id, index)}
                              onDragEnd={handleItemDragEnd}
                              className={`flex items-center gap-2 rounded-2xl border p-2.5 transition ${
                                isDropTarget
                                  ? "border-navy-light bg-surface ring-2 ring-navy-light/20"
                                  : isSelected
                                    ? "border-navy-deep bg-surface ring-1 ring-navy-deep/15"
                                    : "border-line bg-white hover:border-navy-light/55"
                              } ${isDragged ? "opacity-55" : ""}`}
                            >
                              <span
                                aria-hidden="true"
                                title="Arrastar para reordenar"
                                className="flex h-8 w-7 shrink-0 cursor-grab items-center justify-center rounded-lg text-muted hover:bg-surface active:cursor-grabbing"
                              >
                                <GripIcon />
                              </span>

                              <button
                                type="button"
                                onClick={() => setSelectedItemId(item.id)}
                                aria-current={isSelected ? "true" : undefined}
                                className="flex min-w-0 flex-1 items-start gap-2.5 rounded-xl px-1.5 py-1 text-left"
                              >
                                <span
                                  className={`mt-0.5 inline-flex h-6 min-w-7 shrink-0 items-center justify-center rounded-md px-1.5 font-sans text-xs font-semibold tabular-nums ${
                                    isSelected
                                      ? "bg-navy-deep text-paper"
                                      : "bg-surface text-navy-deep"
                                  }`}
                                >
                                  {formatPosition(index)}
                                </span>

                                <span className="min-w-0 flex-1">
                                  <span className="block break-words font-sans text-sm font-semibold text-ink">
                                    {item.title}
                                  </span>
                                  {item.subtitle ? (
                                    <span className="mt-0.5 block truncate font-sans text-xs text-muted">
                                      {item.subtitle}
                                    </span>
                                  ) : null}
                                  {item.editedAt ? (
                                    <span
                                      className="mt-0.5 block font-sans text-[10px] text-muted/80"
                                      title={item.editedBy ? `Editado por ${item.editedBy}` : undefined}
                                    >
                                      Editado {formatEditedAgo(item.editedAt)}
                                    </span>
                                  ) : null}

                                  {item.videoId || item.imageUrl || item.notes.trim() ? (
                                    <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                      {item.videoId ? (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-red/10 px-2 py-0.5 font-sans text-[10px] font-semibold text-red-deep">
                                          <VideoBadgeIcon />
                                          Vídeo
                                        </span>
                                      ) : null}
                                      {item.imageUrl ? (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-navy-deep/10 px-2 py-0.5 font-sans text-[10px] font-semibold text-navy-deep">
                                          <ImageBadgeIcon />
                                          Imagem
                                        </span>
                                      ) : null}
                                      {item.notes.trim() ? (
                                        <span className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-2 py-0.5 font-sans text-[10px] font-semibold text-muted">
                                          <NotesBadgeIcon />
                                          Notas
                                        </span>
                                      ) : null}
                                    </span>
                                  ) : null}
                                </span>
                              </button>

                              <div className="flex shrink-0 items-center gap-1">
                                <button
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    handleReorderItem(item.id, -1);
                                  }}
                                  disabled={isSaving || sessionExpired || index === 0}
                                  aria-label={`Subir movimento ${item.title}`}
                                  title="Subir movimento"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-white text-ink transition hover:border-navy-light hover:bg-surface disabled:cursor-not-allowed disabled:opacity-35"
                                >
                                  <ArrowUpIcon />
                                </button>
                                <button
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    handleReorderItem(item.id, 1);
                                  }}
                                  disabled={
                                    isSaving ||
                                    sessionExpired ||
                                    index === bucketItems.length - 1
                                  }
                                  aria-label={`Descer movimento ${item.title}`}
                                  title="Descer movimento"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-white text-ink transition hover:border-navy-light hover:bg-surface disabled:cursor-not-allowed disabled:opacity-35"
                                >
                                  <ArrowDownIcon />
                                </button>
                              </div>
                            </li>
                          );
                        })}
                      </ol>
                    </>
                  )}
                </div>
              </section>

              <ItemDetailPanel
                item={effectiveSelectedItem}
                belts={sortedBelts}
                categoryName={effectiveCategory?.name ?? "Categoria"}
                answerStyle={effectiveCategory ? categoryAnswerStyleOf(effectiveCategory) : "auto"}
                persistenceMode={persistenceMode}
                blobConfigured={isBlobConfigured}
                isSaving={isSaving || sessionExpired}
                syncRevision={syncRevision}
                trackRemoteChanges={persistenceMode === "database"}
                othersEditing={othersOnSelectedItem}
                onEditingChange={setItemEditing}
                onSave={handleSaveItem}
                onArchive={handleArchiveItem}
                onSessionExpired={() => {
                  sessionExpiredRef.current = true;
                  setSessionExpired(true);
                }}
              />
            </div>
          ) : null}

          {activeTab === "categories" ? (
            <CategoryManagerTab
              curriculum={curriculum}
              disabled={isSaving || sessionExpired}
              onCreateCategory={handleCreateCategory}
              onUpdateCategory={handleUpdateCategory}
              onReorderCategory={handleReorderCategory}
              onMoveCategoryToIndex={handleMoveCategoryToIndex}
              onDeleteCategory={handleDeleteCategory}
            />
          ) : null}

          {activeTab === "belts" ? (
            <DanManagerTab
              curriculum={curriculum}
              disabled={isSaving || sessionExpired}
              onCreateDan={handleCreateDan}
              onUpdateDan={handleUpdateDan}
              onDeleteDan={handleDeleteDan}
            />
          ) : null}

          {activeTab === "archive" ? (
            <ArchiveTab
              curriculum={curriculum}
              disabled={isSaving || sessionExpired}
              onRestoreItem={handleRestoreItem}
              onPermanentlyDeleteItem={handlePermanentlyDeleteItem}
            />
          ) : null}

          {activeTab === "learning" ? <LearningTab belts={curriculum.belts} /> : null}
        </div>
      </main>

      {persistenceMode === "local" ? (
        <dialog
          ref={resetDialogRef}
          onCancel={(event) => {
            event.preventDefault();
            setResetDialogOpen(false);
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setResetDialogOpen(false);
            }
          }}
          className="m-auto w-full max-w-md rounded-2xl border border-line bg-white p-0 text-ink shadow-xl backdrop:bg-navy-deep/70 backdrop:backdrop-blur-xs"
        >
          {resetDialogOpen ? (
            <div className="p-6">
              <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.16em] text-red">
                Modo local
              </p>
              <h2 className="mt-1.5 font-display text-lg text-ink">
                Restaurar dados iniciais?
              </h2>
              <p className="mt-2 font-sans text-sm leading-relaxed text-muted">
                Todas as alterações salvas neste navegador serão substituídas pelo conteúdo
                inicial do currículo de graduação.
              </p>

              <div className="mt-6 flex flex-wrap justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setResetDialogOpen(false)}
                  className={buttonSecondary}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmReset}
                  className="inline-flex min-h-9 items-center justify-center rounded-xl bg-red-deep px-4 py-2 font-sans text-xs font-semibold text-paper transition-colors hover:bg-red"
                >
                  Restaurar dados iniciais
                </button>
              </div>
            </div>
          ) : null}
        </dialog>
      ) : null}
    </div>
  );
}
