import { buildMelody, chordToneCount, CHORD_NAMES, SCALE_NAMES } from "./melody";
import { parseRootName } from "./noteSpelling";
import type { ChordQuality, ClickMode, Drill, DrillDirection, DrillHand, DrillKind, DrillPattern, DrillSubdivision, MelodyConfig, ScaleType, SubdivisionCycle } from "./types";

/** Pure (no node:fs) so the create form, the API and scratch scripts all validate the same way. */

export const NOTE_FLOOR = 24; // keeps A0 (21, the start/cancel key) out of any target
export const NOTE_CEILING = 108;
export const MIN_PITCHED_GAP_MS = 100; // faster than this and the 60 ms chord coalescing could swallow a neighbouring step

export const DRILL_KINDS: DrillKind[] = ["rhythm", "scale", "arpeggio"];
export const SUBDIVISIONS: DrillSubdivision[] = ["quarter", "eighth", "triplet", "sixteenth"];
export const SCALE_TYPES = Object.keys(SCALE_NAMES) as ScaleType[];
export const CHORD_QUALITIES = Object.keys(CHORD_NAMES) as ChordQuality[];
const HANDS: DrillHand[] = ["right", "left", "both"];
const DIRECTIONS: DrillDirection[] = ["up", "down", "updown"];
const CYCLES: SubdivisionCycle[] = ["perBar", "perBeat"];
const CLICK_MODES: ClickMode[] = ["subdivision", "beat"];

const SUBDIVISION_LABEL: Record<DrillSubdivision, string> = { quarter: "per beat", eighth: "eighths", triplet: "triplets", sixteenth: "sixteenths" };
export const subdivisionLabel = (s: DrillSubdivision) => SUBDIVISION_LABEL[s];

export interface DrillSpec {
  kind: DrillKind;
  pattern: DrillPattern;
  melody?: MelodyConfig;
}
export type Validated<T> = { ok: true; value: T } | { ok: false; error: string };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const oneOf = <T extends string>(v: unknown, list: readonly T[]): v is T => typeof v === "string" && (list as readonly string[]).includes(v);
const fail = <T,>(error: string): Validated<T> => ({ ok: false, error });

export function validatePattern(raw: unknown, kind: DrillKind): Validated<DrillPattern> {
  if (!isObj(raw)) return fail("Pattern is missing.");
  const ts = raw.timeSignature;
  if (!isObj(ts) || typeof ts.numerator !== "number" || typeof ts.denominator !== "number") return fail("Time signature is missing.");
  if (!Number.isInteger(ts.numerator) || ts.numerator < 1 || ts.numerator > 32 || ![1, 2, 4, 8, 16].includes(ts.denominator)) return fail("Time signature isn't supported.");
  if (typeof raw.bpm !== "number" || raw.bpm < 20 || raw.bpm > 300) return fail("Tempo must be between 20 and 300 BPM.");
  if (typeof raw.bars !== "number" || !Number.isInteger(raw.bars) || raw.bars < 1 || raw.bars > 200) return fail("Bars must be a whole number from 1 to 200.");
  const subs = raw.subdivisions;
  if (!Array.isArray(subs) || subs.length < 1 || subs.length > 8 || !subs.every((s) => oneOf(s, SUBDIVISIONS))) return fail("Choose 1–8 subdivisions.");
  if (kind === "rhythm" && subs.length !== 1) return fail("A rhythm drill uses a single subdivision.");
  if (!oneOf(raw.subdivisionCycle, CYCLES)) return fail("Subdivision cycle must be per bar or per beat.");
  if (!oneOf(raw.clickMode, CLICK_MODES)) return fail("Click mode must be subdivision or beat.");
  const pattern: DrillPattern = {
    timeSignature: { numerator: ts.numerator, denominator: ts.denominator },
    bpm: raw.bpm,
    bars: raw.bars,
    subdivisions: subs as DrillSubdivision[],
    subdivisionCycle: raw.subdivisionCycle,
    clickMode: raw.clickMode,
  };
  if (kind !== "rhythm") {
    const finest = Math.max(...pattern.subdivisions.map((s) => ({ quarter: 1, eighth: 2, triplet: 3, sixteenth: 4 })[s]));
    const gap = 60000 / pattern.bpm / finest;
    if (gap < MIN_PITCHED_GAP_MS) return fail(`Too fast for pitched notes: the shortest note would be ${Math.round(gap)} ms apart (minimum ${MIN_PITCHED_GAP_MS} ms). Lower the tempo or use a slower subdivision.`);
  }
  return { ok: true, value: pattern };
}

export function validateMelody(raw: unknown, kind: DrillKind): Validated<MelodyConfig> {
  if (!isObj(raw)) return fail("Choose a scale or arpeggio.");
  if (raw.kind !== kind) return fail("The melody doesn't match the drill type.");
  if (typeof raw.rootName !== "string" || !parseRootName(raw.rootName)) return fail("Pick a root note.");
  if (typeof raw.octave !== "number" || !Number.isInteger(raw.octave) || raw.octave < 0 || raw.octave > 7) return fail("Start octave is out of range.");
  if (!oneOf(raw.hand, HANDS)) return fail("Choose right, left, or both hands.");
  if (!oneOf(raw.direction, DIRECTIONS)) return fail("Choose up, down, or up and down.");
  if (typeof raw.octaves !== "number" || !Number.isInteger(raw.octaves) || raw.octaves < 1 || raw.octaves > 4) return fail("Octaves must be 1–4.");
  const base = { rootName: raw.rootName, octave: raw.octave, hand: raw.hand, direction: raw.direction, octaves: raw.octaves };
  let melody: MelodyConfig;
  if (kind === "scale") {
    if (!oneOf(raw.scaleType, SCALE_TYPES)) return fail("Pick a scale type.");
    melody = { ...base, kind: "scale", scaleType: raw.scaleType };
  } else {
    if (!oneOf(raw.chordQuality, CHORD_QUALITIES)) return fail("Pick a chord type.");
    if (typeof raw.inversion !== "number" || !Number.isInteger(raw.inversion) || raw.inversion < 0 || raw.inversion >= chordToneCount(raw.chordQuality)) return fail("Inversion isn't valid for that chord.");
    melody = { ...base, kind: "arpeggio", chordQuality: raw.chordQuality, inversion: raw.inversion };
  }
  try {
    const { lowestMidi, highestMidi } = buildMelody(melody);
    if (lowestMidi < NOTE_FLOOR || highestMidi > NOTE_CEILING) return fail("Those notes run off the keyboard (keep them between C1 and C8). Change the start octave or octaves.");
  } catch {
    return fail("Couldn't build that scale.");
  }
  return { ok: true, value: melody };
}

/** Validates what the create form posts: `{kind, pattern, melody?}`. */
export function validateDrillSpec(raw: unknown): Validated<DrillSpec> {
  if (!isObj(raw)) return fail("Drill is missing.");
  const kind = raw.kind;
  if (!oneOf(kind, DRILL_KINDS)) return fail("Choose a drill type.");
  const pattern = validatePattern(raw.pattern, kind);
  if (!pattern.ok) return fail(pattern.error);
  if (kind === "rhythm") return { ok: true, value: { kind, pattern: pattern.value } };
  const melody = validateMelody(raw.melody, kind);
  if (!melody.ok) return fail(melody.error);
  return { ok: true, value: { kind, pattern: pattern.value, melody: melody.value } };
}

/** Validates a drill.json read from disk. Strict: no legacy shapes. */
export function validateDrillRecord(raw: unknown): Drill | null {
  if (!isObj(raw) || typeof raw.id !== "string" || typeof raw.name !== "string" || typeof raw.createdAt !== "number") return null;
  const spec = validateDrillSpec(raw);
  return spec.ok ? { id: raw.id, name: raw.name, createdAt: raw.createdAt, ...spec.value } : null;
}

const ORDINAL = ["root position", "1st inversion", "2nd inversion", "3rd inversion"];
const HAND_LABEL: Record<DrillHand, string> = { right: "right hand", left: "left hand", both: "both hands" };
const DIRECTION_LABEL: Record<DrillDirection, string> = { up: "up", down: "down", updown: "up & down" };

export function describeSubdivisions(pattern: DrillPattern): string {
  if (pattern.subdivisions.length === 1) return subdivisionLabel(pattern.subdivisions[0]);
  return `${pattern.subdivisions.map(subdivisionLabel).join(" → ")} (${pattern.subdivisionCycle === "perBar" ? "per bar" : "per beat"})`;
}

export function describeMelody(m: MelodyConfig): string {
  const what = m.kind === "scale" ? `${m.rootName} ${SCALE_NAMES[m.scaleType]}` : `${m.rootName} ${CHORD_NAMES[m.chordQuality]} arpeggio${m.inversion ? ` (${ORDINAL[m.inversion]})` : ""}`;
  return `${what} · ${m.octaves} oct · ${DIRECTION_LABEL[m.direction]} · ${HAND_LABEL[m.hand]}`;
}

/** One line for cards and headers. */
export function describeDrill(drill: Pick<Drill, "kind" | "pattern" | "melody">): string {
  const p = drill.pattern;
  const timing = `${p.bpm} BPM · ${p.bars} bars`;
  if (drill.kind === "rhythm" || !drill.melody) return `${timing} · ${describeSubdivisions(p)}`;
  return `${describeMelody(drill.melody)} · ${timing} · ${describeSubdivisions(p)}`;
}

export const DRILL_KIND_LABEL: Record<DrillKind, string> = { rhythm: "Rhythm", scale: "Scale", arpeggio: "Arpeggio" };
