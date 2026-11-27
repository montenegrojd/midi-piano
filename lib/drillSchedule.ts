import type { DrillPattern, DrillSubdivision } from "./types";

const MULTIPLIER: Record<DrillSubdivision, number> = { quarter: 1, eighth: 2, triplet: 3, sixteenth: 4 };

export function subdivisionMultiplier(sub: DrillSubdivision): number {
  return MULTIPLIER[sub];
}

/** ms per beat (a denominator-note, e.g. a quarter note in 4/4) at this pattern's tempo. */
export function beatIntervalMs(pattern: Pick<DrillPattern, "bpm">): number {
  return 60000 / pattern.bpm;
}

export function totalDurationMs(pattern: Pick<DrillPattern, "bpm" | "bars" | "timeSignature">): number {
  return pattern.bars * pattern.timeSignature.numerator * beatIntervalMs(pattern);
}

export interface Tick {
  ms: number; // from the start of the pattern (after any count-in)
  beatIndex: number; // 0-based beat this tick falls in
  bar: number; // 1-based
  beatInBar: number; // 1-based
  tickInBeat: number; // 0 = on the beat
  sub: DrillSubdivision;
  intervalMs: number; // spacing of the subdivision this tick belongs to
}

/** Which subdivision a beat uses: the list cycles per beat or per bar. A one-item list is "the same throughout". */
export function subdivisionFor(pattern: DrillPattern, beatIndex: number): DrillSubdivision {
  const { subdivisions, subdivisionCycle, timeSignature } = pattern;
  const k = subdivisionCycle === "perBar" ? Math.floor(beatIndex / timeSignature.numerator) : beatIndex;
  return subdivisions[k % subdivisions.length];
}

/**
 * Every tap time in the drill — the single source of truth for timing. Times come from integer
 * fractions of a beat rather than a running sum, so mixed subdivisions don't accumulate float drift.
 */
export function buildTickSchedule(pattern: DrillPattern): Tick[] {
  const beatMs = beatIntervalMs(pattern);
  const totalBeats = pattern.bars * pattern.timeSignature.numerator;
  const ticks: Tick[] = [];
  for (let b = 0; b < totalBeats; b++) {
    const sub = subdivisionFor(pattern, b);
    const m = MULTIPLIER[sub];
    const bar = Math.floor(b / pattern.timeSignature.numerator) + 1;
    const beatInBar = (b % pattern.timeSignature.numerator) + 1;
    for (let k = 0; k < m; k++) ticks.push({ ms: (b + k / m) * beatMs, beatIndex: b, bar, beatInBar, tickInBeat: k, sub, intervalMs: beatMs / m });
  }
  return ticks;
}
