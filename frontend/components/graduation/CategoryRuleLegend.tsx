import { CATEGORY_RULE_LEGEND_ITEMS } from "@/lib/graduation/category-theme";

export type CategoryRuleLegendProps = {
  compact?: boolean;
  className?: string;
};

export function CategoryRuleLegend({
  compact = false,
  className = "",
}: CategoryRuleLegendProps) {
  const containerClass = compact
    ? "flex flex-col items-start gap-1.5 rounded-xl border border-line bg-surface/70 px-3 py-2 font-sans text-[11px] text-muted"
    : "flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line bg-surface/70 px-3.5 py-2.5 font-sans text-xs text-muted";

  return (
    <div
      role="note"
      aria-label="Legenda das cores das categorias"
      className={`${containerClass} ${className}`.trim()}
    >
      <span className="font-semibold uppercase tracking-[0.12em] text-[11px] text-navy-deep">
        Legenda:
      </span>
      {CATEGORY_RULE_LEGEND_ITEMS.map((item) => (
        <span
          key={item.kind}
          className={`inline-flex gap-2 leading-snug ${
            compact ? "items-start" : "items-center"
          }`}
        >
          <span
            aria-hidden="true"
            className={`shrink-0 rounded-[4px] border ${
              compact ? "mt-0.5 h-3 w-3" : "h-3.5 w-3.5"
            } ${item.swatchClass}`}
          />
          <span>
            <strong className="font-semibold text-ink">{item.label}:</strong>{" "}
            {item.description}
          </span>
        </span>
      ))}
    </div>
  );
}

export default CategoryRuleLegend;
