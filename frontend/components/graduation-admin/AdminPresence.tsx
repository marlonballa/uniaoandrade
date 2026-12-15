"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { AdminPresenceEntry } from "@/lib/graduation/api-client";

const AVATAR_COLORS = ["bg-red", "bg-navy-light", "bg-gold-deep", "bg-emerald-600", "bg-sky-600"];

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}`;
}

function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

type PresenceBadgeProps = {
  presence: AdminPresenceEntry[];
  clientId: string;
  myName: string;
  lastSyncAt: number | null;
  onChangeName: () => void;
};

/** Selo no topo: quantos lugares estão com o Construtor aberto e quando o conteúdo foi conferido. */
export function PresenceBadge({ presence, clientId, myName, lastSyncAt, onChangeName }: PresenceBadgeProps) {
  const now = useNow(5_000);
  const everyone = presence.some((entry) => entry.clientId === clientId)
    ? presence
    : [{ clientId, name: myName, itemId: null, editing: false }, ...presence];
  const count = everyone.length;
  const names = [...new Set(everyone.map((entry) => entry.name.trim()).filter(Boolean))];
  const allNamed = everyone.every((entry) => entry.name.trim() !== "");
  const label =
    count <= 1
      ? "Só você aqui"
      : allNamed && names.length === count
        ? `${joinNames(names)} online`
        : `Aberto em ${count} lugares`;
  const seconds = lastSyncAt === null ? null : Math.max(0, Math.round((now - lastSyncAt) / 1000));

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={onChangeName}
        title={myName ? `Você aparece como ${myName}. Clique para trocar.` : "Clique para dizer quem você é"}
        className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 py-1 pl-1.5 pr-3 font-sans text-xs font-semibold text-paper transition hover:bg-white/15"
      >
        {count > 1 && names.length > 0 ? (
          <span className="flex">
            {names.slice(0, 4).map((name, index) => (
              <span
                key={name}
                className={`-ml-1.5 grid size-6 place-items-center rounded-full border-2 border-navy-deep font-sans text-[9px] font-bold text-white first:ml-0 ${AVATAR_COLORS[index % AVATAR_COLORS.length]}`}
              >
                {initialsOf(name)}
              </span>
            ))}
          </span>
        ) : (
          <span
            aria-hidden="true"
            className={`ml-1 size-2 rounded-full ${count > 1 ? "bg-emerald-400 shadow-[0_0_0_3px_rgba(52,211,153,0.25)]" : "bg-white/40"}`}
          />
        )}
        <span aria-live="polite">{label}</span>
      </button>
      {seconds !== null ? (
        <span className="font-sans text-[10px] text-white/55">
          Conteúdo atualizado {seconds < 5 ? "agora" : seconds < 60 ? `há ${seconds} s` : `há ${Math.round(seconds / 60)} min`}
        </span>
      ) : null}
    </div>
  );
}

type NameDialogProps = {
  open: boolean;
  initialName: string;
  onSave: (name: string) => void;
  onClose: () => void;
};

/** "Como você quer ser identificado?": o nome fica salvo neste aparelho. Não é login. */
export function AdminNameDialog({ open, initialName, onSave, onClose }: NameDialogProps) {
  const ref = useRef<HTMLDialogElement | null>(null);
  const [name, setName] = useState(initialName);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setName(initialName);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, initialName]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (name.trim() === "") return;
    onSave(name);
  }

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="admin-name-title"
      className="m-auto w-[min(92vw,420px)] rounded-2xl border border-line bg-white p-0 text-ink shadow-xl backdrop:bg-navy-deep/50"
    >
      <form onSubmit={handleSubmit} className="p-5">
        <h2 id="admin-name-title" className="font-display text-lg text-navy-deep">
          Como você quer ser identificado?
        </h2>
        <p className="mt-1 font-sans text-xs leading-relaxed text-muted">
          O nome aparece para quem estiver com o Construtor aberto e em &quot;Editado por&quot;. Fica salvo só neste
          aparelho.
        </p>
        <label htmlFor="admin-name-input" className="mt-4 block font-sans text-xs font-semibold text-ink">
          Seu nome
        </label>
        <input
          id="admin-name-input"
          type="text"
          autoFocus
          maxLength={40}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Ex.: Marlon"
          className="mt-1.5 min-h-10 w-full rounded-xl border border-line bg-white px-3 py-2 font-sans text-sm text-ink outline-none focus:border-navy-light focus:ring-2 focus:ring-navy-light/15"
        />
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-10 rounded-xl border border-line bg-white px-4 font-sans text-sm font-semibold text-ink hover:bg-surface"
          >
            Agora não
          </button>
          <button
            type="submit"
            disabled={name.trim() === ""}
            className="min-h-10 rounded-xl bg-navy-deep px-4 font-sans text-sm font-semibold text-paper hover:bg-navy-light disabled:opacity-45"
          >
            Salvar
          </button>
        </div>
      </form>
    </dialog>
  );
}
