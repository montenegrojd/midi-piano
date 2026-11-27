import { letterIndexesForDegrees, rootMidi, spellWithLetter, type Spelled } from "./noteSpelling";
import type { ChordQuality, MelodyConfig, ScaleType } from "./types";

export const SCALE_INTERVALS: Record<ScaleType, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  naturalMinor: [0, 2, 3, 5, 7, 8, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  melodicMinor: [0, 2, 3, 5, 7, 9, 11], // ascending form; it comes back down as natural minor
  majorPentatonic: [0, 2, 4, 7, 9],
  minorPentatonic: [0, 3, 5, 7, 10],
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
};

export const CHORD_INTERVALS: Record<ChordQuality, number[]> = {
  maj: [0, 4, 7],
  min: [0, 3, 7],
  dim: [0, 3, 6],
  aug: [0, 4, 8],
  dom7: [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  min7: [0, 3, 7, 10],
};

export const SCALE_NAMES: Record<ScaleType, string> = {
  major: "major",
  naturalMinor: "natural minor",
  harmonicMinor: "harmonic minor",
  melodicMinor: "melodic minor",
  majorPentatonic: "major pentatonic",
  minorPentatonic: "minor pentatonic",
  chromatic: "chromatic",
  dorian: "dorian",
  phrygian: "phrygian",
  lydian: "lydian",
  mixolydian: "mixolydian",
};

export const CHORD_NAMES: Record<ChordQuality, string> = {
  maj: "major",
  min: "minor",
  dim: "diminished",
  aug: "augmented",
  dom7: "dominant 7th",
  maj7: "major 7th",
  min7: "minor 7th",
};

/** Scale/chord tone count per octave — for the inversion limit on arpeggios. */
export function chordToneCount(q: ChordQuality): number {
  return CHORD_INTERVALS[q].length;
}

/** Intervals above the root for `count` ladder rungs starting at rung `start`: intervals[j % d] + 12 * floor(j / d). */
function ladder(intervals: number[], start: number, count: number): number[] {
  const d = intervals.length;
  return Array.from({ length: count }, (_, k) => {
    const j = start + k;
    return intervals[j % d] + 12 * Math.floor(j / d);
  });
}

export interface Melody {
  cycle: Spelled[][]; // one entry per step; each step is the note(s) to play together, lowest first
  lowestMidi: number;
  highestMidi: number;
}

/**
 * Builds the repeating note cycle for a scale or arpeggio drill. "up and down" doesn't repeat the
 * top note or the bottom root at the turn, so looping it gives an unbroken zig-zag. With both hands
 * the right hand plays the same contour one octave above the left.
 */
export function buildMelody(m: MelodyConfig): Melody {
  const isScale = m.kind === "scale";
  const ascIntervals = isScale ? SCALE_INTERVALS[m.scaleType] : CHORD_INTERVALS[m.chordQuality];
  const descIntervals = isScale && m.scaleType === "melodicMinor" ? SCALE_INTERVALS.naturalMinor : ascIntervals;
  const d = ascIntervals.length;
  const span = d * m.octaves;

  const ascent = isScale ? ladder(ascIntervals, 0, span + 1) : ladder(ascIntervals, m.inversion, span + 1);
  const topOffset = ascent[ascent.length - 1];
  const descent = (isScale ? ladder(descIntervals, 0, span + 1) : ladder(descIntervals, m.inversion, span + 1)).reverse();
  // Melodic minor's natural-minor descent ends on the same top root; keep it aligned to the ascent's top.
  const descentAligned = descent.map((v) => v + (topOffset - descent[0]));

  const offsets =
    m.direction === "up" ? ascent : m.direction === "down" ? descentAligned : ascent.concat(descentAligned.slice(1, -1));

  // Letters per scale degree for spelling (chords/pentatonic/chromatic fall back to sharp/flat spelling).
  const letters = letterIndexesForDegrees(m.rootName, ascIntervals, isScale);
  const letterFor = (offset: number, ascending: boolean) => {
    // Find which degree this offset is (mod 12), looking in the right interval set for the direction.
    const pcOff = ((offset % 12) + 12) % 12;
    const set = ascending ? ascIntervals : descIntervals;
    let deg = set.indexOf(pcOff);
    if (deg < 0) deg = ascIntervals.indexOf(pcOff);
    return letters[deg < 0 ? 0 : deg];
  };

  const lowRoot = rootMidi(m.rootName, m.octave);
  if (lowRoot === null) throw new Error(`Bad root "${m.rootName}"`);
  const hands: number[] = m.hand === "both" ? [0, 12] : [0];

  const nUp = ascent.length;
  const cycle = offsets.map((off, i) => {
    const ascending = m.direction === "up" || (m.direction === "updown" && i < nUp);
    const letterIdx = letterFor(off, ascending);
    return hands.map((shift) => spellWithLetter(lowRoot + shift + off, letterIdx));
  });

  const all = cycle.flat();
  return { cycle, lowestMidi: Math.min(...all.map((n) => n.midi)), highestMidi: Math.max(...all.map((n) => n.midi)) };
}
