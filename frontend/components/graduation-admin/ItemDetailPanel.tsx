"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { ImageLightboxModal, YouTubeEmbedModal } from "@/components/graduation/MediaModals";
import {
  GraduationApiError,
  uploadGraduationImage,
  validateUploadImageFile,
} from "@/lib/graduation/api-client";
import { MAX_LOCAL_IMAGE_BYTES } from "@/lib/graduation/constants";
import type { GraduationPersistenceMode } from "@/lib/graduation/db";
import {
  extractYouTubeVideoId,
  MAX_EXTRA_VIDEOS,
  GraduationValidationError,
  validatePersistedImageUrl,
} from "@/lib/graduation/rules";
import { validateLocalImageSize } from "@/lib/graduation/storage";
import {
  CATEGORY_ANSWER_STYLE_COPY,
  ITEM_ANSWER_TYPES,
  ITEM_ANSWER_TYPE_LABELS,
  isQuestionTitle,
} from "@/lib/graduation/answer-style";
import { AnswerChipsInput } from "./AnswerChipsInput";
import type {
  BeltSlug,
  CategoryAnswerStyle,
  GraduationBelt,
  GraduationItem,
  ItemAnswerType,
} from "@/lib/graduation/types";

export type ItemUpdatePatch = {
  beltSlug?: BeltSlug;
  title?: string;
  subtitle?: string;
  notes?: string;
  videoId?: string | null;
  videoTitle?: string | null;
  extraVideoIds?: string[];
  answerItems?: string[];
  answerType?: ItemAnswerType;
  imageUrl?: string | null;
  imageAlt?: string | null;
};

export type ItemSaveResult = { ok: true } | { ok: false; error: string };

type ItemDetailPanelProps = {
  item: GraduationItem | null;
  belts: readonly GraduationBelt[];
  categoryName: string;
  /** Estilo de resposta da categoria: muda o rótulo do subtítulo. */
  answerStyle?: CategoryAnswerStyle;
  persistenceMode: GraduationPersistenceMode;
  blobConfigured: boolean;
  isSaving?: boolean;
  syncRevision?: number;
  onSave: (itemId: string, patch: ItemUpdatePatch) => ItemSaveResult | Promise<ItemSaveResult>;
  onArchive: (itemId: string) => void | Promise<void>;
  onSessionExpired?: () => void;
};

const inputClass =
  "min-h-10 w-full rounded-xl border border-line bg-white px-3 py-2 font-sans text-sm text-ink outline-none transition focus:border-navy-light focus:ring-2 focus:ring-navy-light/15 disabled:cursor-not-allowed disabled:bg-surface/70 disabled:opacity-65";
const buttonPrimary =
  "inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-navy-deep px-4 py-2.5 font-sans text-sm font-semibold text-paper transition-colors hover:bg-navy-light disabled:cursor-not-allowed disabled:opacity-45";
const buttonSecondary =
  "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-line bg-white px-3 py-2 font-sans text-xs font-semibold text-ink transition-colors hover:border-navy-light hover:bg-surface disabled:cursor-not-allowed disabled:opacity-45";
const buttonDangerOutline =
  "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-red/30 bg-white px-3 py-2 font-sans text-xs font-semibold text-red-deep transition-colors hover:border-red hover:bg-red/5 disabled:cursor-not-allowed disabled:opacity-45";

function PlayIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M8 5.5v13l11-6.5-11-6.5Z" />
    </svg>
  );
}

function UploadIcon() {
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
      <path d="M12 16V4m0 0-4 4m4-4 4 4" />
      <path d="M4 17v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2" />
    </svg>
  );
}

function isPreviewableImageSource(value: string): boolean {
  const trimmed = value.trim();
  return (
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("/") ||
    trimmed.startsWith("data:image/")
  );
}

type ItemDetailFormProps = {
  item: GraduationItem;
  belts: readonly GraduationBelt[];
  categoryName: string;
  /** Estilo de resposta da categoria: muda o rótulo do subtítulo. */
  answerStyle?: CategoryAnswerStyle;
  persistenceMode: GraduationPersistenceMode;
  blobConfigured: boolean;
  isSaving: boolean;
  onSave: (itemId: string, patch: ItemUpdatePatch) => ItemSaveResult | Promise<ItemSaveResult>;
  onArchive: (itemId: string) => void | Promise<void>;
  onSessionExpired?: () => void;
};

/** Tipo salvo no item; itens antigos (sem tipo) são deduzidos pelo que já está preenchido. */
function initialAnswerType(
  item: { title?: string; subtitle: string; answerItems?: string[]; answerType?: ItemAnswerType },
  style: CategoryAnswerStyle,
): ItemAnswerType {
  if (item.answerType) return item.answerType;
  if ((item.answerItems ?? []).length > 0) return "list";
  const subtitle = item.subtitle.trim();
  if (subtitle === "") return "none";
  if (style === "exercise-goal" || (style === "auto" && /^\d/.test(subtitle))) return "goal";
  if (style === "question-answer" || isQuestionTitle(item.title ?? "")) return "answer";
  return "translation";
}

/** Estilo de categoria que lê cada tipo de item do jeito certo. */
const STYLE_FOR_TYPE: Partial<Record<ItemAnswerType, CategoryAnswerStyle>> = {
  translation: "name-meaning",
  answer: "question-answer",
  list: "question-answer",
  set: "question-answer",
  goal: "exercise-goal",
};

const GOAL_UNITS = ["repetições", "segundos", "minutos", "metros", "voltas", "séries"];

/** "10 repetições" → { amount: "10", unit: "repetições" }; texto sem número vira só unidade. */
function parseGoal(value: string): { amount: string; unit: string } {
  const match = value.trim().match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/);
  if (!match) return { amount: "", unit: value.trim() };
  return { amount: match[1].replace(",", "."), unit: match[2] };
}

function composeGoal(amount: string, unit: string): string {
  const number = amount.trim();
  const text = unit.replace(/^\s+/, "");
  if (number === "") return text;
  return text === "" ? number : `${number} ${text}`;
}

function ItemDetailForm({
  item,
  belts,
  categoryName,
  answerStyle = "auto",
  persistenceMode,
  blobConfigured,
  isSaving,
  onSave,
  onArchive,
  onSessionExpired,
}: ItemDetailFormProps) {
  const [title, setTitle] = useState(item.title);
  const [subtitle, setSubtitle] = useState(item.subtitle);
  const [beltSlug, setBeltSlug] = useState<BeltSlug>(item.beltSlug);
  const [notes, setNotes] = useState(item.notes);
  const [answerItems, setAnswerItems] = useState<string[]>(() => item.answerItems ?? []);
  const [answerType, setAnswerType] = useState<ItemAnswerType>(() => initialAnswerType(item, answerStyle));
  const [videoInput, setVideoInput] = useState(item.videoId ?? "");
  const [videoTitle, setVideoTitle] = useState(item.videoTitle ?? "");
  const [extraVideoInputs, setExtraVideoInputs] = useState<string[]>(
    () => item.extraVideoIds ?? [],
  );
  const [previewVideo, setPreviewVideo] = useState<{ videoId: string; title: string } | null>(
    null,
  );
  const [imageUrl, setImageUrl] = useState(item.imageUrl ?? "");
  const [imageAlt, setImageAlt] = useState(item.imageAlt ?? "");
  const [imageError, setImageError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  /** Instante do último salvamento bem-sucedido: mostra "Salvo" junto do botão por alguns segundos. */
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [videoPreviewOpen, setVideoPreviewOpen] = useState(false);
  const [imagePreviewOpen, setImagePreviewOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const formBusy = isSaving || isSubmitting || isUploadingImage;
  const justSaved = savedAt !== null;

  useEffect(() => {
    if (savedAt === null) return;
    const timer = setTimeout(() => setSavedAt(null), 2200);
    return () => clearTimeout(timer);
  }, [savedAt]);

  const sortedBelts = useMemo(
    () => [...belts].sort((left, right) => left.order - right.order),
    [belts],
  );

  const trimmedVideoInput = videoInput.trim();
  const parsedVideoId = useMemo(
    () => (trimmedVideoInput ? extractYouTubeVideoId(trimmedVideoInput) : null),
    [trimmedVideoInput],
  );
  const videoValidationError =
    trimmedVideoInput.length > 0 && parsedVideoId === null
      ? "Link ou código do YouTube inválido. Cole um endereço válido do YouTube ou o código de 11 caracteres."
      : "";

  const parsedExtraVideos = useMemo(
    () =>
      extraVideoInputs.map((raw) => {
        const trimmed = raw.trim();
        return { trimmed, videoId: trimmed ? extractYouTubeVideoId(trimmed) : null };
      }),
    [extraVideoInputs],
  );
  const extraVideosInvalid = parsedExtraVideos.some(
    (entry) => entry.trimmed.length > 0 && entry.videoId === null,
  );
  const normalizedDraftExtraVideoIds = useMemo(() => {
    const ids: string[] = [];
    for (const entry of parsedExtraVideos) {
      if (entry.videoId && entry.videoId !== parsedVideoId && !ids.includes(entry.videoId)) {
        ids.push(entry.videoId);
      }
    }
    return ids;
  }, [parsedExtraVideos, parsedVideoId]);
  const canAddExtraVideo = extraVideoInputs.length < MAX_EXTRA_VIDEOS;

  const isLocalDataImage =
    persistenceMode === "local" && imageUrl.startsWith("data:image/");
  const canPreviewImage =
    isPreviewableImageSource(imageUrl) &&
    !(persistenceMode === "database" && imageUrl.trim().toLowerCase().startsWith("data:"));
  const maxImageKb = Math.round(MAX_LOCAL_IMAGE_BYTES / 1024);

  const normalizedDraftVideoId = parsedVideoId;
  const normalizedDraftVideoTitle =
    normalizedDraftVideoId && videoTitle.trim() ? videoTitle.trim() : null;
  const normalizedDraftImageUrl = imageUrl.trim() || null;
  const normalizedDraftImageAlt =
    normalizedDraftImageUrl && imageAlt.trim() ? imageAlt.trim() : null;

  const goal = parseGoal(subtitle);
  // Só o campo do tipo escolhido é salvo; o outro vai vazio. Meta só vale com número.
  const draftSubtitle =
    answerType === "goal"
      ? goal.amount.trim() === ""
        ? ""
        : composeGoal(goal.amount, goal.unit).trim()
      : answerType === "translation" || answerType === "answer"
        ? subtitle.trim()
        : "";
  const draftAnswerItems = answerType === "list" || answerType === "set" ? answerItems : [];
  // Categoria com estilo fixo diferente do tipo do item: o treino segue a categoria.
  const styleConflict =
    answerStyle !== "auto" &&
    answerStyle !== "study-only" &&
    answerType !== "none" &&
    STYLE_FOR_TYPE[answerType] !== answerStyle;

  const isDirty =
    answerType !== item.answerType ||
    draftAnswerItems.join("\n") !== (item.answerItems ?? []).join("\n") ||
    title.trim() !== item.title ||
    draftSubtitle !== item.subtitle ||
    beltSlug !== item.beltSlug ||
    notes.trim() !== item.notes ||
    (trimmedVideoInput.length > 0 && parsedVideoId === null) ||
    normalizedDraftVideoId !== item.videoId ||
    normalizedDraftVideoTitle !== item.videoTitle ||
    extraVideosInvalid ||
    normalizedDraftExtraVideoIds.join(",") !== (item.extraVideoIds ?? []).join(",") ||
    normalizedDraftImageUrl !== item.imageUrl ||
    normalizedDraftImageAlt !== item.imageAlt;

  const handleCloseVideoModal = useCallback(() => {
    setVideoPreviewOpen(false);
    setPreviewVideo(null);
  }, []);

  const handleCloseImageModal = useCallback(() => {
    setImagePreviewOpen(false);
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (formBusy || !title.trim() || videoValidationError || extraVideosInvalid) {
      return;
    }

    let validatedImageUrl = normalizedDraftImageUrl;
    if (persistenceMode === "database") {
      try {
        validatedImageUrl = validatePersistedImageUrl(normalizedDraftImageUrl);
      } catch (error) {
        const message =
          error instanceof GraduationValidationError
            ? error.message
            : "Endereço de imagem inválido. Use um link começando com https://, http:// ou /.";
        setSaveError(message);
        return;
      }
    }

    const validatedImageAlt =
      validatedImageUrl && imageAlt.trim() ? imageAlt.trim() : null;

    setIsSubmitting(true);
    try {
      const result = await onSave(item.id, {
        title: title.trim(),
        subtitle: draftSubtitle,
        beltSlug,
        notes: notes.trim(),
        videoId: normalizedDraftVideoId,
        videoTitle: normalizedDraftVideoTitle,
        extraVideoIds: normalizedDraftExtraVideoIds,
        answerItems: draftAnswerItems,
        answerType,
        imageUrl: validatedImageUrl,
        imageAlt: validatedImageAlt,
      });

      if (result.ok) {
        setTitle(title.trim());
        setSubtitle(draftSubtitle);
        setNotes(notes.trim());
        setAnswerItems(draftAnswerItems);
        setVideoInput(normalizedDraftVideoId ?? "");
        setVideoTitle(normalizedDraftVideoTitle ?? "");
        // Sem vídeo principal, o primeiro extra vira o principal ao salvar.
        if (!normalizedDraftVideoId && normalizedDraftExtraVideoIds.length > 0) {
          setVideoInput(normalizedDraftExtraVideoIds[0]);
          setVideoTitle("");
          setExtraVideoInputs(normalizedDraftExtraVideoIds.slice(1));
        } else {
          setExtraVideoInputs(normalizedDraftExtraVideoIds);
        }
        setImageUrl(validatedImageUrl ?? "");
        setImageAlt(validatedImageAlt ?? "");
        setImageError("");
        setSaveError("");
        setSavedAt(Date.now());
      } else {
        setSavedAt(null);
        setSaveError(result.error);
      }
    } catch (error) {
      setSaveError(
        error instanceof Error && error.message
          ? error.message
          : "Não foi possível salvar as alterações do item.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRemoveVideo() {
    if (formBusy) {
      return;
    }
    setSaveError("");
    setVideoPreviewOpen(false);
    if (item.videoId !== null || item.videoTitle !== null) {
      setIsSubmitting(true);
      try {
        const result = await onSave(item.id, { videoId: null, videoTitle: null });
        if (result.ok) {
          const persistedExtras = item.extraVideoIds ?? [];
          setVideoInput(persistedExtras[0] ?? "");
          setVideoTitle("");
          setExtraVideoInputs(persistedExtras.slice(1));
        } else {
          setSaveError(result.error);
        }
      } catch (error) {
        setSaveError(
          error instanceof Error && error.message
            ? error.message
            : "Não foi possível remover o vídeo.",
        );
      } finally {
        setIsSubmitting(false);
      }
      return;
    }
    setVideoInput("");
    setVideoTitle("");
  }

  async function handleRemoveImage() {
    if (formBusy) {
      return;
    }
    setSaveError("");
    setImageError("");
    setImagePreviewOpen(false);
    if (item.imageUrl !== null || item.imageAlt !== null) {
      setIsSubmitting(true);
      try {
        const result = await onSave(item.id, { imageUrl: null, imageAlt: null });
        if (result.ok) {
          setImageUrl("");
          setImageAlt("");
          if (fileInputRef.current) {
            fileInputRef.current.value = "";
          }
        } else {
          setSaveError(result.error);
        }
      } catch (error) {
        setSaveError(
          error instanceof Error && error.message
            ? error.message
            : "Não foi possível remover a imagem.",
        );
      } finally {
        setIsSubmitting(false);
      }
      return;
    }
    setImageUrl("");
    setImageAlt("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  async function handleImageFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    if (formBusy) {
      event.target.value = "";
      return;
    }

    setSaveError("");

    if (persistenceMode === "database") {
      if (!blobConfigured) {
        event.target.value = "";
        return;
      }

      const validation = validateUploadImageFile(file);
      if (!validation.ok) {
        setImageError(validation.error);
        event.target.value = "";
        return;
      }

      setIsUploadingImage(true);
      setImageError("");
      try {
        const uploadedUrl = await uploadGraduationImage(file);
        setImageUrl(uploadedUrl);
        if (!imageAlt.trim()) {
          setImageAlt(title.trim() || item.title);
        }
      } catch (error) {
        if (error instanceof GraduationApiError && error.unauthorized) {
          onSessionExpired?.();
        }
        const message =
          error instanceof GraduationApiError
            ? error.message
            : error instanceof Error && error.message
              ? error.message
              : "Não foi possível enviar a imagem. Tente novamente ou cole um link externo.";
        setImageError(message);
      } finally {
        setIsUploadingImage(false);
        if (fileInputRef.current) {
          fileInputRef.current.value = "";
        }
      }
      return;
    }

    if (!file.type.startsWith("image/")) {
      setImageError("Selecione um arquivo de imagem válido (JPG, PNG ou WebP).");
      event.target.value = "";
      return;
    }

    const sizeCheck = validateLocalImageSize(file.size);
    if (!sizeCheck.ok) {
      setImageError(sizeCheck.error);
      event.target.value = "";
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setImageUrl(reader.result);
        setImageError("");
        if (!imageAlt.trim()) {
          setImageAlt(title.trim() || item.title);
        }
      } else {
        setImageError("Não foi possível ler a imagem selecionada.");
      }
    };
    reader.onerror = () => {
      setImageError("Não foi possível ler a imagem selecionada.");
    };
    reader.readAsDataURL(file);
  }

  const videoModalTitle = videoTitle.trim() || title.trim() || item.title;
  const imageModalAlt = imageAlt.trim() || title.trim() || item.title;

  return (
    <aside className="rounded-2xl border border-line bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line pb-4">
        <div className="min-w-0">
          <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.16em] text-red">
            Detalhes do movimento
          </p>
          <h3 className="mt-1 truncate font-display text-base text-ink">
            {categoryName}
          </h3>
        </div>
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 font-sans text-[11px] font-semibold ${
            isDirty
              ? "bg-amber-100 text-amber-900"
              : "bg-surface text-muted ring-1 ring-line"
          }`}
        >
          {isDirty ? "Alterações não salvas" : "Salvo"}
        </span>
      </div>

      <form
        onSubmit={handleSubmit}
        aria-busy={formBusy}
        className={`-mx-2 mt-2 space-y-4 rounded-2xl px-2 py-2 transition-[background-color,box-shadow] duration-500 ${
          isSubmitting || isSaving
            ? "bg-navy-light/5 shadow-[0_0_0_2px_var(--navy-light)]"
            : justSaved
              ? "bg-emerald-50 shadow-[0_0_0_2px_#10b981]"
              : "shadow-[0_0_0_0_transparent]"
        }`}
      >
        <div>
          <label
            htmlFor="item-detail-title"
            className="block font-sans text-xs font-semibold text-ink"
          >
            Nome ou título (obrigatório)
          </label>
          <input
            id="item-detail-title"
            type="text"
            required
            disabled={formBusy}
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              setSaveError("");
            }}
            placeholder="Ex.: Ap Kubi Are Maki"
            className={`${inputClass} mt-1.5`}
          />
          {!title.trim() ? (
            <p className="mt-1 font-sans text-xs text-red-deep">
              Informe o título do movimento ou tópico.
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="item-detail-answer-type" className="block font-sans text-xs font-semibold text-ink">
            Tipo de resposta
          </label>
          <select
            id="item-detail-answer-type"
            disabled={formBusy}
            value={answerType}
            onChange={(event) => {
              setAnswerType(event.target.value as ItemAnswerType);
              setSaveError("");
            }}
            className={`${inputClass} mt-1.5`}
          >
            {ITEM_ANSWER_TYPES.map((type) => (
              <option key={type} value={type}>
                {ITEM_ANSWER_TYPE_LABELS[type]}
              </option>
            ))}
          </select>
          {styleConflict ? (
            <p className="mt-1 font-sans text-[11px] text-red-deep">
              A categoria está com o estilo &quot;{CATEGORY_ANSWER_STYLE_COPY[answerStyle].label}&quot;, e o treino segue a
              categoria. Para valer o tipo do item, deixe a categoria em Automático.
            </p>
          ) : null}

          {answerType === "translation" || answerType === "answer" ? (
            <div className="mt-3">
              <label
                htmlFor="item-detail-subtitle"
                className="block font-sans text-xs font-semibold text-ink"
              >
                {answerType === "translation" ? "Tradução ou significado" : "Resposta"}
              </label>
              <input
                id="item-detail-subtitle"
                type="text"
                disabled={formBusy}
                value={subtitle}
                onChange={(event) => {
                  setSubtitle(event.target.value);
                  setSaveError("");
                }}
                placeholder={answerType === "translation" ? "Ex.: Chute frontal" : "Ex.: Kukkiwon"}
                className={`${inputClass} mt-1.5`}
              />
            </div>
          ) : null}

          {answerType === "goal" ? (
            <div className="mt-3">
              <label
                htmlFor="item-detail-subtitle"
                className="block font-sans text-xs font-semibold text-ink"
              >
                Meta da faixa
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  id="item-detail-subtitle"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  disabled={formBusy}
                  value={goal.amount}
                  onChange={(event) => {
                    setSubtitle(composeGoal(event.target.value, goal.unit));
                    setSaveError("");
                  }}
                  placeholder="Ex.: 10"
                  className={`${inputClass} w-28 shrink-0 tabular-nums`}
                />
                <input
                  aria-label="Unidade da meta"
                  type="text"
                  list="item-detail-goal-units"
                  disabled={formBusy}
                  value={goal.unit}
                  onChange={(event) => {
                    setSubtitle(composeGoal(goal.amount, event.target.value));
                    setSaveError("");
                  }}
                  placeholder="repetições"
                  className={`${inputClass} min-w-0 flex-1`}
                />
                <datalist id="item-detail-goal-units">
                  {GOAL_UNITS.map((unit) => (
                    <option key={unit} value={unit} />
                  ))}
                </datalist>
              </div>
            </div>
          ) : null}

          {answerType === "list" || answerType === "set" ? (
            <div className="mt-3">
              <label
                htmlFor="item-detail-answer-items"
                className="block font-sans text-xs font-semibold text-ink"
              >
                {answerType === "list" ? "Itens da sequência, na ordem certa" : "Itens da lista (a ordem não importa)"}
              </label>
              <div className="mt-1.5">
                <AnswerChipsInput
                  id="item-detail-answer-items"
                  value={answerItems}
                  onChange={(next) => {
                    setAnswerItems(next);
                    setSaveError("");
                  }}
                  disabled={formBusy}
                  inputClassName={inputClass}
                  ordered={answerType === "list"}
                />
              </div>
              <p className="mt-1 font-sans text-[11px] text-muted">
                {answerType === "list"
                  ? "Para o juramento e o que tem ordem certa. No treino viram perguntas de \"o que vem depois\", \"qual não faz parte\" e \"coloque na ordem\"."
                  : "Para itens sem ordem certa, como as partes do pé usadas nos chutes. No treino viram perguntas de \"qual faz parte\" e \"qual não faz parte\"."}
              </p>
            </div>
          ) : null}

          {answerType === "none" ? (
            <p className="mt-1.5 font-sans text-[11px] text-muted">
              Sem resposta, o item aparece no Estudar e o treino usa só o nome e a mídia.
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="item-detail-belt"
            className="block font-sans text-xs font-semibold text-ink"
          >
            Graduação de entrada
          </label>
          <select
            id="item-detail-belt"
            disabled={formBusy}
            value={beltSlug}
            onChange={(event) => {
              setBeltSlug(event.target.value);
              setSaveError("");
            }}
            className={`${inputClass} mt-1.5`}
          >
            {sortedBelts.map((belt) => (
              <option key={belt.slug} value={belt.slug}>
                {belt.name} ({belt.grade})
              </option>
            ))}
          </select>
          <p className="mt-1 font-sans text-[11px] text-muted">
            Alterar a faixa move o movimento para a graduação escolhida ao salvar.
          </p>
        </div>

        <div>
          <label
            htmlFor="item-detail-notes"
            className="block font-sans text-xs font-semibold text-ink"
          >
            Explicação ou observações (opcional)
          </label>
          <textarea
            id="item-detail-notes"
            rows={3}
            disabled={formBusy}
            value={notes}
            onChange={(event) => {
              setNotes(event.target.value);
              setSaveError("");
            }}
            placeholder="Pontos de postura, respiração ou lembretes para o exame"
            className={`${inputClass} mt-1.5 resize-y leading-relaxed`}
          />
        </div>

        <fieldset className="space-y-3 rounded-2xl border border-line bg-surface/65 p-3.5">
          <legend className="px-1 font-sans text-xs font-semibold text-ink">
            Vídeo do YouTube
          </legend>

          <div>
            <label
              htmlFor="item-detail-video"
              className="block font-sans text-[11px] font-semibold text-muted"
            >
              Link do YouTube ou código de 11 caracteres
            </label>
            <input
              id="item-detail-video"
              type="text"
              disabled={formBusy}
              value={videoInput}
              onChange={(event) => {
                setVideoInput(event.target.value);
                setSaveError("");
              }}
              placeholder="https://www.youtube.com/watch?v=..."
              className={`${inputClass} mt-1`}
            />
            {videoValidationError ? (
              <p role="alert" className="mt-1 font-sans text-xs text-red-deep">
                {videoValidationError}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="item-detail-video-title"
              className="block font-sans text-[11px] font-semibold text-muted"
            >
              Título do vídeo (opcional)
            </label>
            <input
              id="item-detail-video-title"
              type="text"
              disabled={formBusy}
              value={videoTitle}
              onChange={(event) => {
                setVideoTitle(event.target.value);
                setSaveError("");
              }}
              placeholder="Ex.: Execução completa com contagem"
              className={`${inputClass} mt-1`}
            />
          </div>

          {parsedVideoId ? (
            <div className="space-y-2.5 rounded-xl border border-line bg-white p-2.5">
              <div className="overflow-hidden rounded-lg border border-line bg-navy-deep">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`https://img.youtube.com/vi/${encodeURIComponent(parsedVideoId)}/hqdefault.jpg`}
                  alt={`Prévia do vídeo: ${videoModalTitle}`}
                  className="aspect-video w-full object-cover"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setVideoPreviewOpen(true)}
                  className={buttonSecondary}
                >
                  <PlayIcon />
                  <span>Assistir prévia</span>
                </button>
                <button
                  type="button"
                  disabled={formBusy}
                  onClick={() => void handleRemoveVideo()}
                  className={buttonDangerOutline}
                >
                  Remover vídeo
                </button>
              </div>
            </div>
          ) : null}

          <div className="space-y-2 border-t border-line pt-3">
            <p className="font-sans text-[11px] font-semibold text-muted">
              Outros vídeos (opcional)
            </p>
            {extraVideoInputs.map((value, index) => {
              const parsed = parsedExtraVideos[index];
              const invalid = parsed.trimmed.length > 0 && parsed.videoId === null;
              const inputId = `item-detail-extra-video-${index}`;
              return (
                <div key={index} className="rounded-xl border border-line bg-white p-2.5">
                  <label htmlFor={inputId} className="sr-only">
                    {`Vídeo extra ${index + 1}`}
                  </label>
                  <div className="flex items-center gap-2">
                    {parsed.videoId ? (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewVideo({
                            videoId: parsed.videoId as string,
                            title: `${title.trim() || item.title} · vídeo ${index + 2}`,
                          })
                        }
                        aria-label={`Assistir vídeo extra ${index + 1}`}
                        className="h-10 w-16 shrink-0 overflow-hidden rounded-md border border-line bg-navy-deep"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={`https://img.youtube.com/vi/${encodeURIComponent(parsed.videoId)}/default.jpg`}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ) : null}
                    <input
                      id={inputId}
                      type="text"
                      disabled={formBusy}
                      value={value}
                      onChange={(event) => {
                        const next = event.target.value;
                        setExtraVideoInputs((current) =>
                          current.map((entry, entryIndex) => (entryIndex === index ? next : entry)),
                        );
                        setSaveError("");
                      }}
                      placeholder="https://www.youtube.com/watch?v=..."
                      className={`${inputClass} min-w-0 flex-1`}
                    />
                    <button
                      type="button"
                      disabled={formBusy}
                      onClick={() =>
                        setExtraVideoInputs((current) =>
                          current.filter((_, entryIndex) => entryIndex !== index),
                        )
                      }
                      aria-label={`Remover vídeo extra ${index + 1}`}
                      className="shrink-0 rounded-lg border border-line px-2.5 py-1.5 font-sans text-xs font-semibold text-red-deep transition hover:border-red hover:bg-red/5 disabled:opacity-50"
                    >
                      Remover
                    </button>
                  </div>
                  {invalid ? (
                    <p role="alert" className="mt-1 font-sans text-xs text-red-deep">
                      Link ou código do YouTube inválido.
                    </p>
                  ) : null}
                </div>
              );
            })}
            {canAddExtraVideo ? (
              <button
                type="button"
                disabled={formBusy}
                onClick={() => setExtraVideoInputs((current) => [...current, ""])}
                className={buttonSecondary}
              >
                + Adicionar outro vídeo
              </button>
            ) : null}
            <p className="font-sans text-[11px] leading-relaxed text-muted">
              No treino, cada pergunta de vídeo sorteia um dos vídeos do item.
            </p>
          </div>
        </fieldset>

        <fieldset className="space-y-3 rounded-2xl border border-line bg-surface/65 p-3.5">
          <legend className="px-1 font-sans text-xs font-semibold text-ink">
            Imagem de referência (opcional)
          </legend>

          <div>
            <label
              htmlFor="item-detail-image-url"
              className="block font-sans text-[11px] font-semibold text-muted"
            >
              Endereço da imagem (https://... ou /...)
            </label>
            {isLocalDataImage ? (
              <div className="mt-1 flex items-center justify-between gap-2 rounded-xl border border-line bg-white px-3 py-2 font-sans text-xs text-ink">
                <span className="truncate">Imagem local carregada para prévia</span>
                <button
                  type="button"
                  disabled={formBusy}
                  onClick={() => {
                    setImageUrl("");
                    setImageError("");
                    setSaveError("");
                    if (fileInputRef.current) {
                      fileInputRef.current.value = "";
                    }
                  }}
                  className="shrink-0 font-semibold text-navy-light underline underline-offset-2 hover:text-navy-deep disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Trocar por URL
                </button>
              </div>
            ) : (
              <input
                id="item-detail-image-url"
                type="text"
                inputMode="url"
                disabled={formBusy}
                value={imageUrl}
                onChange={(event) => {
                  setImageUrl(event.target.value);
                  setImageError("");
                  setSaveError("");
                }}
                placeholder="https://exemplo.com/imagem-postura.jpg"
                className={`${inputClass} mt-1`}
              />
            )}
          </div>

          <div>
            {persistenceMode === "database" && !blobConfigured ? (
              <p className="font-sans text-xs leading-relaxed text-muted">
                Cole acima o link público da imagem (https://... ou /...). O envio direto de
                arquivos é ativado ao configurar o Vercel Blob.
              </p>
            ) : (
              <>
                <input
                  ref={fileInputRef}
                  id="item-detail-image-file"
                  type="file"
                  accept={
                    persistenceMode === "database"
                      ? "image/jpeg,image/png,image/webp,image/avif"
                      : "image/*"
                  }
                  disabled={formBusy}
                  onChange={(event) => void handleImageFileChange(event)}
                  className="sr-only"
                />
                <label
                  htmlFor="item-detail-image-file"
                  aria-disabled={formBusy || undefined}
                  className={`inline-flex min-h-9 items-center gap-2 rounded-xl border border-dashed border-navy-light/50 bg-white px-3.5 py-2 font-sans text-xs font-semibold text-navy-deep transition ${
                    formBusy
                      ? "pointer-events-none cursor-not-allowed opacity-50"
                      : "cursor-pointer hover:border-navy-deep hover:bg-surface"
                  }`}
                >
                  <UploadIcon />
                  <span>
                    {isUploadingImage
                      ? "Enviando imagem..."
                      : persistenceMode === "database"
                        ? "Enviar imagem (até 5 MB)"
                        : `Enviar arquivo local (até ${maxImageKb} KB)`}
                  </span>
                </label>
              </>
            )}
            {imageError ? (
              <p role="alert" className="mt-1.5 font-sans text-xs text-red-deep">
                {imageError}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="item-detail-image-alt"
              className="block font-sans text-[11px] font-semibold text-muted"
            >
              Descrição da imagem
            </label>
            <input
              id="item-detail-image-alt"
              type="text"
              disabled={formBusy}
              value={imageAlt}
              onChange={(event) => {
                setImageAlt(event.target.value);
                setSaveError("");
              }}
              placeholder="Descreva a postura ou detalhe mostrado"
              className={`${inputClass} mt-1`}
            />
          </div>

          {canPreviewImage ? (
            <div className="space-y-2 rounded-xl border border-line bg-white p-2.5">
              <button
                type="button"
                onClick={() => setImagePreviewOpen(true)}
                className="group block w-full overflow-hidden rounded-lg border border-line bg-surface text-left"
                aria-label="Ampliar imagem de referência"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imageUrl.trim()}
                  alt={imageModalAlt}
                  className="max-h-40 w-full object-contain transition group-hover:scale-[1.01]"
                />
              </button>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setImagePreviewOpen(true)}
                  className={buttonSecondary}
                >
                  Ampliar imagem
                </button>
                <button
                  type="button"
                  disabled={formBusy}
                  onClick={() => void handleRemoveImage()}
                  className={buttonDangerOutline}
                >
                  Remover imagem
                </button>
              </div>
            </div>
          ) : null}
        </fieldset>

        {saveError ? (
          <div
            role="alert"
            className="rounded-xl border border-red/30 bg-red/5 px-3.5 py-2.5 font-sans text-xs font-medium leading-relaxed text-red-deep"
          >
            {saveError}
          </div>
        ) : null}

        <button
          type="submit"
          disabled={
            formBusy ||
            !isDirty ||
            !title.trim() ||
            Boolean(videoValidationError) ||
            extraVideosInvalid
          }
          className={`${buttonPrimary} ${justSaved && !isDirty ? "bg-emerald-600! disabled:opacity-100!" : ""}`}
        >
          {isSubmitting || isSaving ? (
            <>
              <span
                aria-hidden="true"
                className="size-4 animate-spin rounded-full border-2 border-paper/40 border-t-paper"
              />
              Salvando...
            </>
          ) : justSaved && !isDirty ? (
            <>
              <span aria-hidden="true">✓</span> Salvo
            </>
          ) : (
            "Salvar alterações do item"
          )}
        </button>
        <p role="status" aria-live="polite" className="sr-only">
          {isSubmitting || isSaving ? "Salvando alterações do item" : justSaved ? "Alterações do item salvas" : ""}
        </p>
      </form>

      <div className="mt-5 border-t border-line pt-4">
        <p className="font-sans text-xs leading-relaxed text-muted">
          Arquivar remove o movimento do exame ativo e o guarda na aba Arquivo para
          restauração futura.
        </p>
        <button
          type="button"
          disabled={formBusy}
          onClick={() => {
            if (!formBusy) {
              void onArchive(item.id);
            }
          }}
          className={`${buttonDangerOutline} mt-2.5 w-full`}
        >
          Arquivar movimento
        </button>
      </div>

      {previewVideo ? (
        <YouTubeEmbedModal
          videoId={previewVideo.videoId}
          title={previewVideo.title}
          onClose={handleCloseVideoModal}
        />
      ) : null}

      {videoPreviewOpen && parsedVideoId ? (
        <YouTubeEmbedModal
          videoId={parsedVideoId}
          title={videoModalTitle}
          onClose={handleCloseVideoModal}
        />
      ) : null}

      {imagePreviewOpen && canPreviewImage ? (
        <ImageLightboxModal
          src={imageUrl.trim()}
          alt={imageModalAlt}
          onClose={handleCloseImageModal}
        />
      ) : null}
    </aside>
  );
}

export default function ItemDetailPanel({
  item,
  belts,
  categoryName,
  answerStyle = "auto",
  persistenceMode,
  blobConfigured,
  isSaving = false,
  syncRevision = 0,
  onSave,
  onArchive,
  onSessionExpired,
}: ItemDetailPanelProps) {
  if (!item) {
    return (
      <aside className="rounded-2xl border border-line bg-white p-6 shadow-sm">
        <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.16em] text-red">
          Detalhes do movimento
        </p>
        <p className="mt-3 font-sans text-sm leading-relaxed text-muted">
          Selecione um movimento na lista ou crie um novo para editar os detalhes.
        </p>
      </aside>
    );
  }

  return (
    <ItemDetailForm
      key={`${item.id}-${syncRevision}`}
      item={item}
      belts={belts}
      categoryName={categoryName}
      answerStyle={answerStyle}
      persistenceMode={persistenceMode}
      blobConfigured={blobConfigured}
      isSaving={isSaving}
      onSave={onSave}
      onArchive={onArchive}
      onSessionExpired={onSessionExpired}
    />
  );
}
