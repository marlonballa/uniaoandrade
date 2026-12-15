import {
  archiveItem,
  createCategory,
  createDanBelt,
  createItem,
  deleteCategory,
  deleteDanBelt,
  GraduationValidationError,
  moveCategoryToIndex,
  moveItemToIndex,
  permanentlyDeleteItem,
  reorderCategory,
  reorderItem,
  restoreItem,
  updateCategory,
  updateDanBelt,
  updateItem,
  validatePersistedImageUrl,
} from "./rules";
import { isCategoryAnswerStyle, isItemAnswerType } from "./answer-style";
import type { BeltSlug, CategoryAnswerStyle, GraduationCurriculum, ItemAnswerType } from "./types";

export type GraduationAdminAction =
  | {
      type: "create-category";
      name: string;
      description?: string;
      visible?: boolean;
      cumulative?: boolean;
      answerStyle?: CategoryAnswerStyle;
    }
  | {
      type: "update-category";
      categoryId: string;
      patch: {
        name?: string;
        description?: string;
        visible?: boolean;
        cumulative?: boolean;
        answerStyle?: CategoryAnswerStyle;
      };
    }
  | { type: "reorder-category"; categoryId: string; direction: -1 | 1 }
  | { type: "move-category"; categoryId: string; targetIndex: number }
  | { type: "delete-category"; categoryId: string }
  | { type: "create-dan"; name: string; grade: string }
  | { type: "update-dan"; beltSlug: BeltSlug; patch: { name?: string; grade?: string } }
  | { type: "delete-dan"; beltSlug: BeltSlug }
  | {
      type: "create-item";
      categoryId: string;
      beltSlug: BeltSlug;
      title: string;
      subtitle?: string;
      notes?: string;
      videoId?: string | null;
      videoTitle?: string | null;
      extraVideoIds?: string[];
      answerItems?: string[];
      answerType?: ItemAnswerType;
      imageUrl?: string | null;
      imageAlt?: string | null;
    }
  | {
      type: "update-item";
      itemId: string;
      /** editedAt do item quando a edição começou; diferente no banco = conflito. */
      expectedEditedAt?: string | null;
      /** Salvar mesmo assim, por cima da versão de outra pessoa. */
      force?: boolean;
      patch: {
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
    }
  | { type: "reorder-item"; itemId: string; direction: -1 | 1 }
  | { type: "move-item"; itemId: string; targetIndex: number }
  | { type: "archive-item"; itemId: string }
  | { type: "restore-item"; itemId: string }
  | { type: "delete-item"; itemId: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireRecord(value: unknown, message: string): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new GraduationValidationError(message);
  }
  return value;
}

function requireNonEmptyString(value: unknown, message: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new GraduationValidationError(message);
  }
  return value.trim();
}

function optionalString(value: unknown, message: string): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string") {
    throw new GraduationValidationError(message);
  }
  return value;
}

function optionalBoolean(value: unknown, message: string): boolean | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "boolean") {
    throw new GraduationValidationError(message);
  }
  return value;
}

function optionalAnswerStyle(value: unknown): CategoryAnswerStyle | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (!isCategoryAnswerStyle(value)) {
    throw new GraduationValidationError("Estilo de resposta da categoria inválido.");
  }
  return value;
}

function optionalItemAnswerType(value: unknown): ItemAnswerType | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (!isItemAnswerType(value)) {
    throw new GraduationValidationError("Tipo de resposta do item inválido.");
  }
  return value;
}

function optionalStringArray(value: unknown): string[] | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (!Array.isArray(value) || value.length > 50 || value.some((entry) => typeof entry !== "string")) {
    throw new GraduationValidationError("Lista de vídeos extras inválida.");
  }
  return value as string[];
}

function optionalNullableString(value: unknown, message: string): string | null | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (value === null) {
    return null;
  }
  if (typeof value !== "string") {
    throw new GraduationValidationError(message);
  }
  return value;
}

function parseOptionalPersistedImageUrl(value: unknown): string | null | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (value === null) {
    return null;
  }
  if (typeof value !== "string") {
    throw new GraduationValidationError("Endereço de imagem inválido.");
  }
  return validatePersistedImageUrl(value);
}

function requireDirection(value: unknown): -1 | 1 {
  if (value !== -1 && value !== 1) {
    throw new GraduationValidationError("Direção de ordenação inválida.");
  }
  return value;
}

function requireTargetIndex(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw new GraduationValidationError("Posição de ordenação inválida.");
  }
  return value;
}

export function parseGraduationAdminAction(raw: unknown): GraduationAdminAction {
  const payload = requireRecord(raw, "Solicitação administrativa inválida.");
  const actionType = payload.type;

  if (typeof actionType !== "string" || actionType.trim().length === 0) {
    throw new GraduationValidationError("Tipo de ação administrativa inválido.");
  }

  switch (actionType) {
    case "create-category": {
      return {
        type: "create-category",
        name: requireNonEmptyString(payload.name, "Informe o nome da categoria."),
        description: optionalString(payload.description, "Descrição da categoria inválida."),
        visible: optionalBoolean(payload.visible, "Visibilidade da categoria inválida."),
        cumulative: optionalBoolean(
          payload.cumulative,
          "Configuração cumulativa da categoria inválida.",
        ),
        answerStyle: optionalAnswerStyle(payload.answerStyle),
      };
    }

    case "update-category": {
      const patchRaw = requireRecord(
        payload.patch,
        "Dados de atualização da categoria inválidos.",
      );
      const patch: {
        name?: string;
        description?: string;
        visible?: boolean;
        cumulative?: boolean;
        answerStyle?: CategoryAnswerStyle;
      } = {};
      if (patchRaw.name !== undefined) {
        patch.name = requireNonEmptyString(patchRaw.name, "Informe o nome da categoria.");
      }
      if (patchRaw.description !== undefined) {
        patch.description = optionalString(
          patchRaw.description,
          "Descrição da categoria inválida.",
        );
      }
      if (patchRaw.visible !== undefined) {
        patch.visible = optionalBoolean(
          patchRaw.visible,
          "Visibilidade da categoria inválida.",
        );
      }
      if (patchRaw.cumulative !== undefined) {
        patch.cumulative = optionalBoolean(
          patchRaw.cumulative,
          "Configuração cumulativa da categoria inválida.",
        );
      }
      if (patchRaw.answerStyle !== undefined) {
        patch.answerStyle = optionalAnswerStyle(patchRaw.answerStyle);
      }
      return {
        type: "update-category",
        categoryId: requireNonEmptyString(payload.categoryId, "Identificador da categoria inválido."),
        patch,
      };
    }

    case "reorder-category": {
      return {
        type: "reorder-category",
        categoryId: requireNonEmptyString(payload.categoryId, "Identificador da categoria inválido."),
        direction: requireDirection(payload.direction),
      };
    }

    case "move-category": {
      return {
        type: "move-category",
        categoryId: requireNonEmptyString(payload.categoryId, "Identificador da categoria inválido."),
        targetIndex: requireTargetIndex(payload.targetIndex),
      };
    }

    case "delete-category": {
      return {
        type: "delete-category",
        categoryId: requireNonEmptyString(payload.categoryId, "Identificador da categoria inválido."),
      };
    }

    case "create-dan": {
      return {
        type: "create-dan",
        name: requireNonEmptyString(payload.name, "Informe o nome do Dan."),
        grade: requireNonEmptyString(payload.grade, "Informe o grau do Dan."),
      };
    }

    case "update-dan": {
      const patchRaw = requireRecord(payload.patch, "Dados de atualização do Dan inválidos.");
      const patch: { name?: string; grade?: string } = {};
      if (patchRaw.name !== undefined) {
        patch.name = requireNonEmptyString(patchRaw.name, "Informe o nome do Dan.");
      }
      if (patchRaw.grade !== undefined) {
        patch.grade = requireNonEmptyString(patchRaw.grade, "Informe o grau do Dan.");
      }
      return {
        type: "update-dan",
        beltSlug: requireNonEmptyString(payload.beltSlug, "Identificador da graduação inválido."),
        patch,
      };
    }

    case "delete-dan": {
      return {
        type: "delete-dan",
        beltSlug: requireNonEmptyString(payload.beltSlug, "Identificador da graduação inválido."),
      };
    }

    case "create-item": {
      return {
        type: "create-item",
        categoryId: requireNonEmptyString(payload.categoryId, "Identificador da categoria inválido."),
        beltSlug: requireNonEmptyString(payload.beltSlug, "Identificador da graduação inválido."),
        title: requireNonEmptyString(payload.title, "Informe o título do movimento ou tópico."),
        subtitle: optionalString(payload.subtitle, "Subtítulo inválido."),
        notes: optionalString(payload.notes, "Observações inválidas."),
        videoId: optionalNullableString(payload.videoId, "Identificador do vídeo inválido."),
        videoTitle: optionalNullableString(payload.videoTitle, "Título do vídeo inválido."),
        extraVideoIds: optionalStringArray(payload.extraVideoIds),
        answerItems: optionalStringArray(payload.answerItems),
        answerType: optionalItemAnswerType(payload.answerType),
        imageUrl: parseOptionalPersistedImageUrl(payload.imageUrl),
        imageAlt: optionalNullableString(payload.imageAlt, "Texto alternativo da imagem inválido."),
      };
    }

    case "update-item": {
      const patchRaw = requireRecord(
        payload.patch,
        "Dados de atualização do movimento inválidos.",
      );
      const patch: {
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
      } = {};

      if (patchRaw.beltSlug !== undefined) {
        patch.beltSlug = requireNonEmptyString(
          patchRaw.beltSlug,
          "Identificador da graduação inválido.",
        );
      }
      if (patchRaw.title !== undefined) {
        patch.title = requireNonEmptyString(
          patchRaw.title,
          "Informe o título do movimento ou tópico.",
        );
      }
      if (patchRaw.subtitle !== undefined) {
        patch.subtitle = optionalString(patchRaw.subtitle, "Subtítulo inválido.");
      }
      if (patchRaw.notes !== undefined) {
        patch.notes = optionalString(patchRaw.notes, "Observações inválidas.");
      }
      if (patchRaw.videoId !== undefined) {
        patch.videoId = optionalNullableString(
          patchRaw.videoId,
          "Identificador do vídeo inválido.",
        );
      }
      if (patchRaw.videoTitle !== undefined) {
        patch.videoTitle = optionalNullableString(
          patchRaw.videoTitle,
          "Título do vídeo inválido.",
        );
      }
      if (patchRaw.extraVideoIds !== undefined) {
        patch.extraVideoIds = optionalStringArray(patchRaw.extraVideoIds);
      }
      if (patchRaw.answerItems !== undefined) {
        patch.answerItems = optionalStringArray(patchRaw.answerItems);
      }
      if (patchRaw.answerType !== undefined) {
        patch.answerType = optionalItemAnswerType(patchRaw.answerType);
      }
      if (patchRaw.imageUrl !== undefined) {
        patch.imageUrl = parseOptionalPersistedImageUrl(patchRaw.imageUrl);
      }
      if (patchRaw.imageAlt !== undefined) {
        patch.imageAlt = optionalNullableString(
          patchRaw.imageAlt,
          "Texto alternativo da imagem inválido.",
        );
      }

      return {
        type: "update-item",
        itemId: requireNonEmptyString(payload.itemId, "Identificador do movimento inválido."),
        patch,
        ...(payload.expectedEditedAt === null || typeof payload.expectedEditedAt === "string"
          ? { expectedEditedAt: payload.expectedEditedAt }
          : {}),
        ...(payload.force === true ? { force: true } : {}),
      };
    }

    case "reorder-item": {
      return {
        type: "reorder-item",
        itemId: requireNonEmptyString(payload.itemId, "Identificador do movimento inválido."),
        direction: requireDirection(payload.direction),
      };
    }

    case "move-item": {
      return {
        type: "move-item",
        itemId: requireNonEmptyString(payload.itemId, "Identificador do movimento inválido."),
        targetIndex: requireTargetIndex(payload.targetIndex),
      };
    }

    case "archive-item": {
      return {
        type: "archive-item",
        itemId: requireNonEmptyString(payload.itemId, "Identificador do movimento inválido."),
      };
    }

    case "restore-item": {
      return {
        type: "restore-item",
        itemId: requireNonEmptyString(payload.itemId, "Identificador do movimento inválido."),
      };
    }

    case "delete-item": {
      return {
        type: "delete-item",
        itemId: requireNonEmptyString(payload.itemId, "Identificador do movimento inválido."),
      };
    }

    default: {
      throw new GraduationValidationError("Tipo de ação administrativa inválido.");
    }
  }
}

export function applyGraduationAction(
  curriculum: GraduationCurriculum,
  action: GraduationAdminAction,
): GraduationCurriculum {
  switch (action.type) {
    case "create-category":
      return createCategory(curriculum, {
        name: action.name,
        description: action.description,
        visible: action.visible,
        cumulative: action.cumulative,
        answerStyle: action.answerStyle,
      }).curriculum;

    case "update-category":
      return updateCategory(curriculum, action.categoryId, action.patch);

    case "reorder-category":
      return reorderCategory(curriculum, action.categoryId, action.direction);

    case "move-category":
      return moveCategoryToIndex(curriculum, action.categoryId, action.targetIndex);

    case "delete-category":
      return deleteCategory(curriculum, action.categoryId);

    case "create-dan":
      return createDanBelt(curriculum, {
        name: action.name,
        grade: action.grade,
      }).curriculum;

    case "update-dan":
      return updateDanBelt(curriculum, action.beltSlug, action.patch);

    case "delete-dan":
      return deleteDanBelt(curriculum, action.beltSlug);

    case "create-item":
      return createItem(curriculum, {
        categoryId: action.categoryId,
        beltSlug: action.beltSlug,
        title: action.title,
        subtitle: action.subtitle,
        notes: action.notes,
        videoId: action.videoId,
        videoTitle: action.videoTitle,
        extraVideoIds: action.extraVideoIds,
        answerItems: action.answerItems,
        answerType: action.answerType,
        imageUrl: action.imageUrl,
        imageAlt: action.imageAlt,
      }).curriculum;

    case "update-item":
      return updateItem(curriculum, action.itemId, action.patch);

    case "reorder-item":
      return reorderItem(curriculum, action.itemId, action.direction);

    case "move-item":
      return moveItemToIndex(curriculum, action.itemId, action.targetIndex);

    case "archive-item":
      return archiveItem(curriculum, action.itemId);

    case "restore-item":
      return restoreItem(curriculum, action.itemId);

    case "delete-item":
      return permanentlyDeleteItem(curriculum, action.itemId);

    default: {
      const exhaustiveCheck: never = action;
      throw new GraduationValidationError(
        `Ação administrativa desconhecida: ${String((exhaustiveCheck as { type?: unknown })?.type ?? "")}`,
      );
    }
  }
}
