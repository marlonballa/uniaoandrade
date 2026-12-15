import {
  CATEGORY_ANSWER_STYLES,
  CATEGORY_ANSWER_STYLE_COPY,
} from "@/lib/graduation/answer-style";
import type { CategoryAnswerStyle } from "@/lib/graduation/types";

export type AnswerStylePickerProps = {
  value: CategoryAnswerStyle;
  onChange: (next: CategoryAnswerStyle) => void;
  /** Estilo que o modo automático escolheria hoje, pelos itens da categoria. */
  detected?: Exclude<CategoryAnswerStyle, "auto" | "study-only"> | null;
  disabled?: boolean;
  idPrefix: string;
};

export function AnswerStylePicker({
  value,
  onChange,
  detected = null,
  disabled = false,
  idPrefix,
}: AnswerStylePickerProps) {
  const headingId = `${idPrefix}-answer-style-heading`;

  return (
    <div>
      <p id={headingId} className="font-sans text-xs font-semibold text-ink">
        Estilo de resposta no treino
      </p>
      <p className="mt-0.5 font-sans text-[11px] leading-relaxed text-muted">
        Diz ao treino como ler o título e o subtítulo dos itens desta categoria para montar as perguntas.
      </p>

      <div role="radiogroup" aria-labelledby={headingId} className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {CATEGORY_ANSWER_STYLES.map((style) => {
          const copy = CATEGORY_ANSWER_STYLE_COPY[style];
          const selected = value === style;
          return (
            <button
              key={style}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={disabled}
              onClick={() => onChange(style)}
              className={`flex flex-col gap-1 rounded-xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${
                selected
                  ? "border-2 border-navy-deep bg-white shadow-sm ring-2 ring-navy-deep/15"
                  : "border-line bg-white/70 hover:border-navy-light hover:bg-white"
              }`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="font-sans text-sm font-semibold text-navy-deep">{copy.label}</span>
                {selected ? (
                  <span className="shrink-0 rounded-full bg-navy-deep px-2 py-0.5 font-sans text-[10px] font-semibold text-paper">
                    Selecionado
                  </span>
                ) : null}
              </span>
              <span className="font-sans text-xs leading-relaxed text-[#394368]">{copy.description}</span>
              <span className="font-sans text-[11px] italic leading-relaxed text-muted">{copy.example}</span>
              {style === "auto" && detected ? (
                <span className="font-sans text-[11px] font-semibold text-navy-deep">
                  Hoje detecta: {CATEGORY_ANSWER_STYLE_COPY[detected].label}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default AnswerStylePicker;
