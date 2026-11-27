export interface NoteEvent {
  note: number; // MIDI note number, 21 (A0) – 108 (C8)
  onTime: number; // ms, relative to the start of the take
  offTime: number; // ms, relative to the start of the take
  velocity: number; // 0-127
  sustained?: boolean; // duration was extended by the sustain pedal rather than the key alone
}

export interface TakeStats {
  noteCount: number;
  totalDuration: string; // seconds, one decimal — kept as a formatted string to match the display
  avgIOI: number; // ms, average gap between consecutive note onsets
  consistencyPct: number; // 0-100, evenness of those gaps (see lib/stats.ts)
  avgVelocity: number;
  avgDuration: number; // ms, average note hold time
  approxBPM: number;
}

export interface Take {
  id: string;
  recordedAt: number; // epoch ms — the sole identifier shown in the UI, no separate name
  events: NoteEvent[];
  stats: TakeStats;
}

export interface MidiChannelInfo {
  program: number | null;
  noteCount: number;
}

export interface Piece {
  id: string;
  name: string;
  createdAt: number; // epoch ms
  referenceMidiFilename: string; // filename within data/midi-library/
  gridDownbeat?: number; // which beat of the file's grid bar is the downbeat (0-based), when set by hand; absent = guessed from the notes
  referenceInfo: {
    noteCount: number;
    durationMs: number;
    channels: Record<number, MidiChannelInfo>; // key = 0-indexed MIDI channel
  };
}

export interface PieceSummary {
  id: string;
  name: string;
  createdAt: number;
  referenceMidiFilename: string;
  takeCount: number;
}

export type DrillSubdivision = "quarter" | "eighth" | "triplet" | "sixteenth";
export type SubdivisionCycle = "perBar" | "perBeat";
export type ClickMode = "subdivision" | "beat"; // click every scheduled tick, or just the beats

export type DrillKind = "rhythm" | "scale" | "arpeggio";
export type DrillHand = "right" | "left" | "both";
export type DrillDirection = "up" | "down" | "updown";

export type ScaleType =
  | "major"
  | "naturalMinor"
  | "harmonicMinor"
  | "melodicMinor"
  | "majorPentatonic"
  | "minorPentatonic"
  | "chromatic"
  | "dorian"
  | "phrygian"
  | "lydian"
  | "mixolydian";
export type ChordQuality = "maj" | "min" | "dim" | "aug" | "dom7" | "maj7" | "min7";

interface MelodyBase {
  rootName: string; // e.g. "C", "B♭", "F♯"
  octave: number; // octave of the root for the LOWEST hand playing (C4 = middle C); with both hands, the right hand plays one octave above
  hand: DrillHand;
  direction: DrillDirection;
  octaves: number; // how many octaves the scale/arpeggio spans
}
export type MelodyConfig = (MelodyBase & { kind: "scale"; scaleType: ScaleType }) | (MelodyBase & { kind: "arpeggio"; chordQuality: ChordQuality; inversion: number });

export interface DrillPattern {
  timeSignature: { numerator: number; denominator: number };
  bpm: number;
  bars: number;
  subdivisions: DrillSubdivision[]; // one item = same throughout; several cycle per bar or per beat
  subdivisionCycle: SubdivisionCycle;
  clickMode: ClickMode;
}

export interface Drill {
  id: string;
  name: string;
  createdAt: number;
  kind: DrillKind;
  pattern: DrillPattern;
  melody?: MelodyConfig; // required for scale/arpeggio drills, absent for rhythm
}

export interface DrillSummary {
  id: string;
  name: string;
  createdAt: number;
  kind: DrillKind;
  label: string; // one-line description, e.g. "C major · 2 oct · up/down · both hands"
  takeCount: number;
}
