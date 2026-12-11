import { getCategoryRuleTheme } from "@/lib/graduation/category-theme";

export type CategoryRulePickerProps = {
  value: boolean;
  onChange: (nextCumulative: boolean) => void;
  disabled?: boolean;
  idPrefix: string;
};

const chipBase =
  "inline-flex items-center rounded-md border px-2 py-0.5 font-sans text-[11px] font-semibold";

export function CategoryRulePicker({
  value,
  onChange,
  disabled = false,
  idPrefix,
}: CategoryRulePickerProps) {
  const theme = getCategoryRuleTheme(value);
  const headingId = `${idPrefix}-rule-heading`;

  const selectedBase = "border-2 shadow-sm";
  const unselectedBase = "border opacity-75 hover:opacity-100";

  return (
    <div>
      <p
        id={headingId}
        className="font-sans text-xs font-semibold text-ink"
      >
        Regra de cobrança entre faixas
      </p>

      <div
        role="radiogroup"
        aria-labelledby={headingId}
        className="mt-2 grid gap-3 sm:grid-cols-2"
      >
        <button
          type="button"
          role="radio"
          aria-checked={value === true}
          disabled={disabled}
          onClick={() => onChange(true)}
          className={`graduation-card-cumulative flex flex-col gap-3 rounded-2xl p-4 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${
            value === true
              ? `${selectedBase} border-navy-deep ring-2 ring-navy-deep/20`
              : unselectedBase
          }`}
        >
          <span className="flex items-start justify-between gap-2">
            <span className="font-sans text-sm font-semibold text-navy-deep">
              Cumulativo (acumula faixas)
            </span>
            <span
              className={`shrink-0 rounded-full px-2.5 py-0.5 font-sans text-[11px] font-semibold ${
                value === true
                  ? "bg-navy-deep text-paper"
                  : "bg-white/70 text-navy-deep ring-1 ring-navy-deep/25"
              }`}
            >
              {value === true ? "Selecionado" : "Escolher"}
            </span>
          </span>
          <span className="font-sans text-xs leading-relaxed text-[#394368]">
            O aluno executa o conteúdo da faixa atual somado a todas as faixas
            anteriores. Usado em Kibon Donjak, Bal Ki Sul e Poomsae.
          </span>
          <span
            aria-hidden="true"
            className="mt-auto flex flex-wrap items-center gap-1.5"
          >
            <span className={`${chipBase} border-navy-deep/25 bg-white/80 text-navy-deep`}>
              Branca
            </span>
            <span className="font-sans text-xs font-semibold text-navy-deep">+</span>
            <span className={`${chipBase} border-navy-deep/25 bg-white/80 text-navy-deep`}>
              Amarela
            </span>
            <span className="font-sans text-xs font-semibold text-navy-deep">+</span>
            <span className={`${chipBase} border-navy-deep bg-navy-deep text-paper`}>
              Verde
            </span>
          </span>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={value === false}
          disabled={disabled}
          onClick={() => onChange(false)}
          className={`graduation-card-single flex flex-col gap-3 rounded-2xl p-4 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${
            value === false
              ? `${selectedBase} border-red-deep ring-2 ring-red/20`
              : unselectedBase
          }`}
        >
          <span className="flex items-start justify-between gap-2">
            <span className="font-sans text-sm font-semibold text-red-deep">
              Só a faixa atual
            </span>
            <span
              className={`shrink-0 rounded-full px-2.5 py-0.5 font-sans text-[11px] font-semibold ${
                value === false
                  ? "bg-red-deep text-paper"
                  : "bg-white/70 text-red-deep ring-1 ring-red-deep/25"
              }`}
            >
              {value === false ? "Selecionado" : "Escolher"}
            </span>
          </span>
          <span className="font-sans text-xs leading-relaxed text-[#6e2b29]">
            Cada faixa tem sua própria meta independente, sem puxar itens das
            faixas anteriores. Usado em Físico (ex.: metas específicas por faixa).
          </span>
          <span
            aria-hidden="true"
            className="mt-auto flex flex-wrap items-center gap-1.5"
          >
            <span
              className={`${chipBase} border-red-deep/20 bg-white/60 text-red-deep/60 line-through`}
            >
              Branca
            </span>
            <span
              className={`${chipBase} border-red-deep/20 bg-white/60 text-red-deep/60 line-through`}
            >
              Amarela
            </span>
            <span className={`${chipBase} border-red-deep bg-red-deep text-paper`}>
              Só Verde
            </span>
          </span>
        </button>
      </div>

      <div className="mt-3 rounded-xl border border-line bg-white/85 p-3.5">
        <p className={`font-sans text-xs font-semibold ${theme.accentNumberClass}`}>
          {theme.simulationTitle}
        </p>
        <p className={`mt-1 font-sans text-xs leading-relaxed ${theme.subtextClass}`}>
          {theme.simulationBody}
        </p>
      </div>
    </div>
  );
}

export default CategoryRulePicker;
