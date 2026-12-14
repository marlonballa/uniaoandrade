/** Vibração curta de retorno; sem efeito onde o aparelho ou o navegador não suporta. */
export function vibrate(kind: "correct" | "wrong"): void {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  navigator.vibrate(kind === "correct" ? 30 : [40, 60, 40]);
}
