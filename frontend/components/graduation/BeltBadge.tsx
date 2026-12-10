import type { GraduationBeltColor } from "@/lib/graduation/types";

export type BeltBadgeProps = {
  beltColor: GraduationBeltColor;
  label?: string;
  compact?: boolean;
  className?: string;
};

export function BeltBadge({
  beltColor,
  label,
  compact = false,
  className = "",
}: BeltBadgeProps) {
  const stripClass = `belt-guide-belt belt-guide-belt--${beltColor}${
    compact ? " belt-guide-belt--compact" : ""
  }`;

  const strip = (
    <span aria-hidden="true" className={stripClass}>
      <span className="belt-guide-belt__main" />
      <span className="belt-guide-belt__tip" />
    </span>
  );

  if (!label) {
    return className ? (
      <span className={`inline-flex items-center ${className}`.trim()}>{strip}</span>
    ) : (
      strip
    );
  }

  return (
    <span className={`inline-flex items-center gap-2 ${className}`.trim()}>
      {strip}
      <span>{label}</span>
    </span>
  );
}

export default BeltBadge;
