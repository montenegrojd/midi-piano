/** Settings for the standalone metronome. Pure, so the panel, the scheduler and scratch scripts agree. */

export const BPM_MIN = 20;
export const BPM_MAX = 300;
export const BEAT_OPTIONS = [1, 2, 3, 4] as const;

export interface MetronomeSettings {
  bpm: number;
  beats: number; // clicks per bar: beat 1 is accented, the rest are plain. 1 means every click is the same
}

export const DEFAULT_METRONOME: MetronomeSettings = { bpm: 90, beats: 4 };

export const clampBpm = (bpm: number) => Math.min(BPM_MAX, Math.max(BPM_MIN, Math.round(bpm)));

export function parseMetronome(raw: unknown): MetronomeSettings {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const bpm = typeof o.bpm === "number" && Number.isFinite(o.bpm) ? clampBpm(o.bpm) : DEFAULT_METRONOME.bpm;
  const beats = (BEAT_OPTIONS as readonly number[]).includes(o.beats as number) ? (o.beats as number) : DEFAULT_METRONOME.beats;
  return { bpm, beats };
}

/** Which beat (0-based) of the bar the nth click falls on, and whether it's the accented downbeat. */
export function beatOfClick(clickIndex: number, beats: number): { beat: number; accent: boolean } {
  const beat = ((clickIndex % beats) + beats) % beats;
  return { beat, accent: beats > 1 && beat === 0 };
}

/**
 * A link that opens the metronome set up for a piece: its opening tempo, and its beats per bar when the metronome
 * has that option (simple time with a quarter-note beat, 1-4 to a bar). Otherwise the metronome keeps its own beat setting.
 */
export function metronomeHref(startBpm: number, timeSignature: { numerator: number; denominator: number }): string {
  const params = new URLSearchParams({ bpm: String(clampBpm(startBpm)) });
  if (timeSignature.denominator === 4 && (BEAT_OPTIONS as readonly number[]).includes(timeSignature.numerator)) params.set("beats", String(timeSignature.numerator));
  return `/metronome?${params}`;
}

/** Reads ?bpm= and ?beats= off a URL, keeping only what's valid, so a bad or partial link can't clobber the saved settings. */
export function metronomeFromQuery(query: { bpm?: string | string[]; beats?: string | string[] }): Partial<MetronomeSettings> {
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const out: Partial<MetronomeSettings> = {};
  const bpm = Number(first(query.bpm));
  if (first(query.bpm) !== undefined && Number.isFinite(bpm) && bpm > 0) out.bpm = clampBpm(bpm);
  const beats = Number(first(query.beats));
  if ((BEAT_OPTIONS as readonly number[]).includes(beats)) out.beats = beats;
  return out;
}
