/**
 * Where a drill's metronome click comes out: the computer's speaker (Web Audio) or as MIDI notes to the
 * piano. Pure, so the settings panel, the scheduler and scratch scripts all share one definition.
 */

export type ClickOutputMode = "speaker" | "midi" | "both";

export interface ClickOutputSettings {
  mode: ClickOutputMode;
  channel: number; // 1-16, as printed on a MIDI device (the status byte uses channel - 1)
  beatNote: number; // MIDI note for an ordinary click
  accentNote: number; // MIDI note for a bar's downbeat
  velocity: number; // 1-127
  lengthMs: number; // how long each click note is held before its note-off
  latencyMs: number; // the piano's own delay: clicks are sent this much early so they sound on the beat
}

export const DEFAULT_CLICK_OUTPUT: ClickOutputSettings = { mode: "speaker", channel: 10, beatNote: 33, accentNote: 34, velocity: 100, lengthMs: 50, latencyMs: 0 };

export const MIDI_NOTE_MIN = 0;
export const MIDI_NOTE_MAX = 127;
export const LATENCY_MAX_MS = 300;

export interface ClickPreset {
  id: string;
  label: string;
  channel: number;
  beatNote: number;
  accentNote: number;
}

/** General MIDI percussion lives on channel 10; a piano with no drum kit may ignore it, hence the plain-note fallback. */
export const CLICK_PRESETS: ClickPreset[] = [
  { id: "gm-metronome", label: "Metronome click & bell — drum channel 10", channel: 10, beatNote: 33, accentNote: 34 },
  { id: "gm-woodblock", label: "Wood blocks — drum channel 10", channel: 10, beatNote: 77, accentNote: 76 },
  { id: "gm-sidestick", label: "Side stick & claves — drum channel 10", channel: 10, beatNote: 37, accentNote: 75 },
  { id: "piano-high", label: "High piano notes — channel 1", channel: 1, beatNote: 96, accentNote: 103 },
];

export function matchingPreset(s: Pick<ClickOutputSettings, "channel" | "beatNote" | "accentNote">): ClickPreset | undefined {
  return CLICK_PRESETS.find((p) => p.channel === s.channel && p.beatNote === s.beatNote && p.accentNote === s.accentNote);
}

const clampInt = (v: unknown, min: number, max: number, fallback: number) => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
};

/** Reads whatever came out of storage or the form and returns a settings object that is always safe to use. */
export function parseClickOutput(raw: unknown): ClickOutputSettings {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const d = DEFAULT_CLICK_OUTPUT;
  return {
    mode: o.mode === "midi" || o.mode === "both" || o.mode === "speaker" ? o.mode : d.mode,
    channel: clampInt(o.channel, 1, 16, d.channel),
    beatNote: clampInt(o.beatNote, MIDI_NOTE_MIN, MIDI_NOTE_MAX, d.beatNote),
    accentNote: clampInt(o.accentNote, MIDI_NOTE_MIN, MIDI_NOTE_MAX, d.accentNote),
    velocity: clampInt(o.velocity, 1, 127, d.velocity),
    lengthMs: clampInt(o.lengthMs, 10, 500, d.lengthMs),
    latencyMs: clampInt(o.latencyMs, 0, LATENCY_MAX_MS, d.latencyMs),
  };
}

export const usesSpeaker = (s: ClickOutputSettings) => s.mode !== "midi";
export const usesMidi = (s: ClickOutputSettings) => s.mode !== "speaker";

/** The raw bytes for one click: a note-on and its matching note-off. */
export function clickMessages(s: ClickOutputSettings, accent: boolean): { on: number[]; off: number[] } {
  const note = accent ? s.accentNote : s.beatNote;
  const ch = s.channel - 1;
  return { on: [0x90 | ch, note, s.velocity], off: [0x80 | ch, note, 0] };
}

export interface MidiClick {
  sendAt: number; // performance.now()-space, already shifted early by latencyMs
  accent: boolean;
}

/** Converts click offsets (ms from an anchor) into send times, shifted early by the piano's latency. */
export function midiClickQueue(clicks: { ms: number; accent: boolean }[], anchorPerfMs: number, latencyMs: number): MidiClick[] {
  return clicks.map((c) => ({ sendAt: anchorPerfMs + c.ms - latencyMs, accent: c.accent }));
}

/** A one-bar test pattern at a comfortable tempo: an accent, then three ordinary clicks. */
export const TEST_CLICKS: { ms: number; accent: boolean }[] = [0, 1, 2, 3].map((i) => ({ ms: i * 500, accent: i === 0 }));
