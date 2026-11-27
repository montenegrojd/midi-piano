export function formatTimer(ms: number): string {
  const secs = Math.floor(ms / 1000);
  return `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;
}

/** Signed drift as text: positive = behind (dragging), negative = ahead (rushing). */
export function formatNetDrift(netDriftPct: number | undefined): string {
  if (netDriftPct === undefined) return "—";
  if (Math.abs(netDriftPct) < 0.05) return "even";
  return `${Math.abs(netDriftPct).toFixed(1)}% ${netDriftPct > 0 ? "behind" : "ahead"}`;
}

/** A tempo for display: whole numbers when it is one, else one decimal (120, 83.9). */
export function formatBpm(bpm: number): string {
  const rounded = Math.round(bpm * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}
