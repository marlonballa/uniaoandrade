"use client";

import { useState, type ClipboardEvent, type KeyboardEvent } from "react";

export const MAX_ANSWER_CHIPS = 20;
export const MAX_ANSWER_CHIP_LENGTH = 300;

type AnswerChipsInputProps = {
  id: string;
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
  inputClassName: string;
  /** Sequência: numera e permite reordenar. Lista sem ordem: só adicionar e remover. */
  ordered?: boolean;
};

/** Digita uma opção, Enter (ou "Adicionar") e ela vira uma caixinha. A ordem das caixinhas é a ordem da resposta. */
export function AnswerChipsInput({
  id,
  value,
  onChange,
  disabled = false,
  inputClassName,
  ordered = true,
}: AnswerChipsInputProps) {
  const [draft, setDraft] = useState("");
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const full = value.length >= MAX_ANSWER_CHIPS;

  /** Na sequência o número já aparece na caixinha; tira "1." ou "1)" digitado/colado no começo. */
  function clean(entry: string): string {
    const text = ordered ? entry.trim().replace(/^\d{1,2}\s*[.)º°-]\s*/, "") : entry;
    return text.trim().slice(0, MAX_ANSWER_CHIP_LENGTH);
  }

  function add(raw: string[]) {
    const next = [...value];
    for (const entry of raw) {
      const text = clean(entry);
      if (text === "" || next.length >= MAX_ANSWER_CHIPS) continue;
      next.push(text);
    }
    if (next.length !== value.length) onChange(next);
  }

  function commitDraft() {
    if (draft.trim() === "") return;
    add([draft]);
    setDraft("");
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      // Enter adiciona a caixinha em vez de enviar o formulário.
      event.preventDefault();
      commitDraft();
    } else if (event.key === "Backspace" && draft === "" && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    const text = event.clipboardData.getData("text");
    if (!text.includes("\n")) return;
    // Colar uma lista (uma por linha) cria várias caixinhas de uma vez.
    event.preventDefault();
    add(text.split(/\r?\n/));
  }

  function startEdit(index: number) {
    setEditingIndex(index);
    setEditDraft(value[index] ?? "");
  }

  function commitEdit() {
    if (editingIndex === null) return;
    const text = clean(editDraft);
    if (text !== "" && text !== value[editingIndex]) {
      onChange(value.map((entry, i) => (i === editingIndex ? text : entry)));
    }
    setEditingIndex(null);
  }

  function handleEditKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      commitEdit();
    } else if (event.key === "Escape") {
      event.preventDefault();
      setEditingIndex(null);
    }
  }

  function move(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= value.length) return;
    const next = [...value];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  }

  const chipButton =
    "grid size-6 place-items-center rounded-md text-navy-deep/70 transition hover:bg-navy-deep/10 hover:text-navy-deep disabled:opacity-30 disabled:hover:bg-transparent";

  return (
    <div>
      {value.length > 0 ? (
        <ol
          className="mb-2 flex flex-wrap gap-1.5"
          aria-label="Itens da resposta"
        >
          {value.map((entry, index) => (
            <li
              key={`${index}-${entry}`}
              className="inline-flex max-w-full items-center gap-1 rounded-lg border border-navy-deep/20 bg-white py-1 pl-2 pr-1 font-sans text-sm text-navy-deep shadow-sm"
            >
              {ordered ? (
                <span className="font-semibold tabular-nums text-muted">
                  {index + 1}.
                </span>
              ) : null}
              {editingIndex === index ? (
                <input
                  type="text"
                  autoFocus
                  value={editDraft}
                  maxLength={MAX_ANSWER_CHIP_LENGTH}
                  onChange={(event) => setEditDraft(event.target.value)}
                  onKeyDown={handleEditKeyDown}
                  onBlur={commitEdit}
                  aria-label={`Editar item ${index + 1}`}
                  className="min-w-[12rem] rounded-md border border-navy-deep/30 bg-white px-1.5 py-0.5 font-sans text-sm text-navy-deep outline-none focus:border-navy-deep"
                  style={{ width: `${Math.min(Math.max(editDraft.length, 12), 60)}ch` }}
                />
              ) : (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => startEdit(index)}
                  title="Clique para editar"
                  className="min-w-0 break-words rounded-md px-0.5 text-left hover:bg-navy-deep/5 disabled:hover:bg-transparent"
                >
                  {entry}
                </button>
              )}
              <span className="ml-0.5 flex items-center">
                {editingIndex !== index ? (
                  <button
                    type="button"
                    className={chipButton}
                    disabled={disabled}
                    onClick={() => startEdit(index)}
                    aria-label={`Editar "${entry}"`}
                  >
                    ✎
                  </button>
                ) : null}
                {ordered ? (
                  <>
                    <button
                      type="button"
                      className={chipButton}
                      disabled={disabled || index === 0}
                      onClick={() => move(index, -1)}
                      aria-label={`Mover "${entry}" para antes`}
                    >
                      ‹
                    </button>
                    <button
                      type="button"
                      className={chipButton}
                      disabled={disabled || index === value.length - 1}
                      onClick={() => move(index, 1)}
                      aria-label={`Mover "${entry}" para depois`}
                    >
                      ›
                    </button>
                  </>
                ) : null}
                <button
                  type="button"
                  className={`${chipButton} hover:bg-red/10 hover:text-red-deep`}
                  disabled={disabled}
                  onClick={() => onChange(value.filter((_, i) => i !== index))}
                  aria-label={`Remover "${entry}"`}
                >
                  ×
                </button>
              </span>
            </li>
          ))}
        </ol>
      ) : null}
      <div className="flex gap-2">
        <input
          id={id}
          type="text"
          disabled={disabled || full}
          value={draft}
          maxLength={MAX_ANSWER_CHIP_LENGTH}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          placeholder={
            full
              ? `Limite de ${MAX_ANSWER_CHIPS} opções`
              : "Digite uma opção e tecle Enter"
          }
          className={`${inputClassName} min-w-0 flex-1`}
        />
        <button
          type="button"
          disabled={disabled || full || draft.trim() === ""}
          onClick={commitDraft}
          className="shrink-0 rounded-xl border border-navy-deep bg-navy-deep px-3 font-sans text-sm font-semibold text-paper transition hover:bg-navy disabled:cursor-not-allowed disabled:opacity-40"
        >
          Adicionar
        </button>
      </div>
    </div>
  );
}
