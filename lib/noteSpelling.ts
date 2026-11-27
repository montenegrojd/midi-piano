/**
 * Note names with the right sharps/flats for a key (B♭ major has an E♭, not a D♯). Letters come
 * from counting up the alphabet from the root, so every scale degree gets its own letter; the
 * accidental is then whatever it takes to reach the actual pitch.
 */

const LETTERS = ["C", "D", "E", "F", "G", "A", "B"] as const;
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
const SHARP_LETTER_BY_PC: [number, number][] = [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [3, 0], [3, 1], [4, 0], [4, 1], [5, 0], [5, 1], [6, 0]];
const FLAT_LETTER_BY_PC: [number, number][] = [[0, 0], [1, -1], [1, 0], [2, -1], [2, 0], [3, 0], [4, -1], [4, 0], [5, -1], [5, 0], [6, -1], [6, 0]];

export interface Spelled {
  midi: number;
  letter: string;
  accidental: number; // -1 flat, 0 natural, 1 sharp (occasionally ±2 in odd keys)
  octave: number; // the letter's own octave, so B♯3 is middle C and C♭4 is B3
  name: string; // "E♭4"
}

const glyph = (acc: number) => (acc === 0 ? "" : acc > 0 ? "♯".repeat(acc) : "♭".repeat(-acc));

export function parseRootName(rootName: string): { letterIdx: number; accidental: number } | null {
  const m = /^([A-G])(♯|♭|#|b)?$/.exec(rootName.trim());
  if (!m) return null;
  return { letterIdx: LETTERS.indexOf(m[1] as (typeof LETTERS)[number]), accidental: m[2] === "♯" || m[2] === "#" ? 1 : m[2] ? -1 : 0 };
}

/** MIDI number of the root in a given octave (C4 = 60). B♯3 → 60, C♭4 → 59. */
export function rootMidi(rootName: string, octave: number): number | null {
  const r = parseRootName(rootName);
  return r ? 12 * (octave + 1) + LETTER_PC[r.letterIdx] + r.accidental : null;
}

export function spellWithLetter(midi: number, letterIdx: number): Spelled {
  const pc = ((midi % 12) + 12) % 12;
  const accidental = ((pc - LETTER_PC[letterIdx] + 18) % 12) - 6;
  const octave = Math.floor((midi - accidental) / 12) - 1;
  return { midi, letter: LETTERS[letterIdx], accidental, octave, name: `${LETTERS[letterIdx]}${glyph(accidental)}${octave}` };
}

export function spellPitchClass(midi: number, preferFlats: boolean): Spelled {
  const pc = ((midi % 12) + 12) % 12;
  const [letterIdx] = (preferFlats ? FLAT_LETTER_BY_PC : SHARP_LETTER_BY_PC)[pc];
  return spellWithLetter(midi, letterIdx);
}

/** Flat keys (B♭, E♭ …) and F major read in flats; everything else in sharps. */
export const prefersFlats = (rootName: string) => (parseRootName(rootName)?.accidental ?? 0) < 0 || rootName === "F";

/**
 * Letter for each step of one octave of a scale (or chord). Seven-note scales use consecutive
 * letters from the root; if that would need a double accidental (D♯ harmonic minor), or the set
 * isn't seven notes (pentatonic, chromatic, chords), fall back to plain sharp/flat spelling.
 */
export function letterIndexesForDegrees(rootName: string, intervals: number[], sevenNote: boolean): number[] {
  const root = parseRootName(rootName);
  if (!root) throw new Error(`Bad root "${rootName}"`);
  const rootPc = (LETTER_PC[root.letterIdx] + root.accidental + 12) % 12;
  const preferFlats = prefersFlats(rootName);
  if (sevenNote && intervals.length === 7) {
    const letters = intervals.map((_, d) => (root.letterIdx + d) % 7);
    const ok = intervals.every((iv, d) => Math.abs(spellWithLetter(60 + rootPc + iv, letters[d]).accidental) <= 1);
    if (ok) return letters;
  }
  return intervals.map((iv) => (preferFlats ? FLAT_LETTER_BY_PC : SHARP_LETTER_BY_PC)[(rootPc + iv) % 12][0]);
}
