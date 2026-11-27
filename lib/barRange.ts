import type { GridBeat } from "./midiParser";
import { normalizeEvents } from "./timelineUtils";
import type { NoteEvent } from "./types";

/**
 * The number of the first bar the reference's notes reach: bars are numbered from 1 there, the same way the
 * timeline labels and the "weakest bars" list count them. (A pickup or lead-in bar before the first note isn't counted.)
 */
export function firstBarNumber(beats: GridBeat[], referenceEvents: NoteEvent[]): number {
  const ref = normalizeEvents(referenceEvents);
  const inRange = beats.filter((b) => b.ms >= ref.t0 - 0.5 && b.ms <= ref.t0 + ref.total + 0.5);
  return inRange.find((b) => b.beatInBar === 1)?.bar ?? 1;
}

/** Where bar `barNumber` (as numbered above) starts and ends in the reference, in ms, or null if there's no such bar. */
export function barRangeMs(beats: GridBeat[], referenceEvents: NoteEvent[], barNumber: number): { startMs: number; endMs: number } | null {
  if (beats.length === 0 || referenceEvents.length === 0) return null;
  const target = firstBarNumber(beats, referenceEvents) + barNumber - 1;
  const start = beats.find((b) => b.bar === target && b.beatInBar === 1);
  if (!start) return null;
  const ref = normalizeEvents(referenceEvents);
  const next = beats.find((b) => b.bar === target + 1 && b.beatInBar === 1);
  return { startMs: start.ms, endMs: next ? next.ms : ref.t0 + ref.total };
}
