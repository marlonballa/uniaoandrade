/** Nome que a pessoa escolheu neste aparelho para aparecer como "Editado por" e na lista de quem está online. */
const NAME_KEY = "graduation-admin-name";
const CLIENT_KEY = "graduation-admin-client-id";

export function readAdminName(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(NAME_KEY)?.trim() ?? "";
  } catch {
    return "";
  }
}

export function saveAdminName(name: string): string {
  const clean = name.replace(/\s+/g, " ").trim().slice(0, 40);
  try {
    window.localStorage.setItem(NAME_KEY, clean);
  } catch {
    // Sem armazenamento: o nome vale só nesta visita.
  }
  return clean;
}

/** Identifica esta aba (cada aba aberta conta como um lugar). */
export function readAdminClientId(): string {
  if (typeof window === "undefined") return "";
  try {
    const existing = window.sessionStorage.getItem(CLIENT_KEY);
    if (existing) return existing;
    const created =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    window.sessionStorage.setItem(CLIENT_KEY, created);
    return created;
  } catch {
    return `tmp-${Math.random().toString(36).slice(2)}`;
  }
}

/** "há 3 min", "há 2 h", "ontem", "em 12/12". */
export function formatEditedAgo(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "";
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return "";
  const seconds = Math.max(0, Math.round((now - at) / 1000));
  if (seconds < 45) return "agora há pouco";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.round(hours / 24);
  if (days === 1) return "ontem";
  if (days < 7) return `há ${days} dias`;
  return `em ${new Date(at).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}`;
}
