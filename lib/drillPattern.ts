import { buildMelody } from "./melody";
import { beatIntervalMs, buildTickSchedule, totalDurationMs, type Tick } from "./drillSchedule";
import type { GridBeat } from "./midiParser";
import type { Spelled } from "./noteSpelling";
import type { Drill, DrillPattern, NoteEvent } from "./types";

export { beatIntervalMs, totalDurationMs };

export const DRILL_TAP_PITCH = 60; // pitch of the generated taps in a rhythm drill — never graded

export interface DrillStep extends Tick {
  notes: Spelled[]; // what to play at this step (lowest first); empty for a rhythm drill, where any key counts
}

/** The drill's expected taps in time order, each with the note(s) to play (none for rhythm drills). */
export function generateDrillSteps(drill: Drill): DrillStep[] {
  const ticks = buildTickSchedule(drill.pattern);
  if (drill.kind === "rhythm" || !drill.melody) return ticks.map((t) => ({ ...t, notes: [] }));
  const { cycle } = buildMelody(drill.melody);
  return ticks.map((t, i) => ({ ...t, notes: cycle[i % cycle.length] }));
}

/** The expected taps as NoteEvents — the pattern the timeline draws and "Hear it" plays. */
export function generateDrillEvents(drill: Drill): NoteEvent[] {
  const events: NoteEvent[] = [];
  for (const step of generateDrillSteps(drill)) {
    if (step.notes.length === 0) {
      events.push({ note: DRILL_TAP_PITCH, onTime: step.ms, offTime: step.ms + Math.min(80, step.intervalMs * 0.5), velocity: 100 });
    } else {
      const hold = Math.min(step.intervalMs * 0.8, 300);
      step.notes.forEach((n) => events.push({ note: n.midi, onTime: step.ms, offTime: step.ms + hold, velocity: 90 }));
    }
  }
  return events;
}

/**
 * Bar lines/beat ticks for BarGrid — walked at the time signature's own beat (not the subdivision),
 * so an eighth-note drill still gets a quarter-note bar grid.
 */
export function generateDrillBeatGrid(pattern: DrillPattern): GridBeat[] {
  const beatMs = beatIntervalMs(pattern);
  const totalBeats = pattern.bars * pattern.timeSignature.numerator;
  const beats: GridBeat[] = [];
  for (let i = 0; i < totalBeats; i++) {
    const beatInBar = i % pattern.timeSignature.numerator;
    beats.push({ ms: i * beatMs, bar: Math.floor(i / pattern.timeSignature.numerator) + 1, beatInBar: beatInBar + 1 });
  }
  return beats;
}

export interface ClickTime {
  ms: number; // from the start of the count-in
  accent: boolean; // bar downbeat
}

/**
 * When the metronome clicks, from the very first count-in click (ms = 0). "subdivision" mode ticks
 * every scheduled tap (the count-in follows the same subdivision pattern); "beat" mode ticks the
 * beats only, so a pitched drill's click doesn't give away the rhythm.
 */
export function clickTimes(pattern: DrillPattern, countInBars: number): ClickTime[] {
  const beatsOnly = pattern.clickMode === "beat";
  const toClicks = (ticks: Tick[], offset: number): ClickTime[] =>
    ticks.filter((t) => !beatsOnly || t.tickInBeat === 0).map((t) => ({ ms: offset + t.ms, accent: t.tickInBeat === 0 && t.beatInBar === 1 }));
  const countIn = countInBars > 0 ? toClicks(buildTickSchedule({ ...pattern, bars: countInBars }), 0) : [];
  const countInMs = countInBars * pattern.timeSignature.numerator * beatIntervalMs(pattern);
  return countIn.concat(toClicks(buildTickSchedule(pattern), countInMs));
}
