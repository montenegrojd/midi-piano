import { midiToName } from "./chords";
import { groupIntoChords } from "./comparison";
import { generateDrillSteps, type DrillStep } from "./drillPattern";
import type { Drill, NoteEvent } from "./types";

const TOLERANCE_FRACTION = 0.35; // of the gap on each side of a step — keeps neighbouring windows from ever touching (< 0.5)
const COALESCE_MS = 60; // key presses this close together count as one tap/chord

export type StepStatus = "hit" | "partial" | "wrong" | "missed";

export interface DrillBeatResult {
  beatMs: number; // when this step was due
  tapMs: number | null; // when you played it (mean of the presses in its window)
  deviationMs: number | null; // tapMs - beatMs; positive = late
  status: StepStatus;
  score: number; // 0-1 (pitch × timing for pitched drills)
  intervalMs: number; // spacing of the subdivision this step belongs to
  expected?: string[]; // note names due (pitched drills)
  expectedMidi?: number[];
  played?: { midi: number; ms: number }[]; // presses that fell in this step's window
  bar?: number;
  beatInBar?: number;
}

export interface WrongNote {
  bar: number;
  beatInBar: number;
  expected: string[];
  played: string[];
  deviationMs: number;
}

export interface PitchSummary {
  pitchAccuracyPct: number; // of the steps you attempted, how much had the right notes
  timingAccuracyPct: number; // of the notes you got right, how close to on time
  attempted: number;
  wrongNotes: WrongNote[];
  weakNotes: { name: string; count: number }[]; // expected notes you most often missed or got wrong
}

export interface DrillGradingResult {
  accuracyPct: number;
  avgDeviationMs: number; // over steps with a correct note only
  avgDeviationPct: number; // as a % of each step's own interval — comparable across tempos/subdivisions
  netDeviationPct: number; // signed: positive = late (behind), negative = early (ahead)
  hits: number;
  partial: number;
  wrong: number;
  missed: number;
  extra: number;
  toleranceMs: number; // the strictest window half-width in this drill
  beats: DrillBeatResult[]; // graded steps only — those from your first press onward
  extraTapMs: number[];
  extraPresses: { ms: number; midi: number }[]; // pitched drills: every unmatched key press with its pitch (extraTapMs groups them into chords)
  skippedBeatMs: number[]; // lead-in steps before you started playing, not counted for or against you
  pitch: PitchSummary | null; // null for rhythm drills (pitch isn't graded)
}

interface Window {
  lo: number;
  hi: number;
  tolL: number;
  tolR: number;
}

function windowsFor(steps: DrillStep[]): Window[] {
  return steps.map((s, i) => {
    const prevGap = i > 0 ? s.ms - steps[i - 1].ms : s.intervalMs;
    const nextGap = i < steps.length - 1 ? steps[i + 1].ms - s.ms : s.intervalMs;
    const tolL = prevGap * TOLERANCE_FRACTION;
    const tolR = nextGap * TOLERANCE_FRACTION;
    return { lo: s.ms - tolL, hi: s.ms + tolR, tolL, tolR };
  });
}

const timingScore = (dev: number, w: Window) => Math.max(0, 1 - Math.abs(dev) / (dev < 0 ? w.tolL : w.tolR));

/**
 * Grades a drill take against the expected steps by absolute time — pattern and take share one
 * clock (both start at the click's count-in end). A rhythm drill ignores pitch: key presses within
 * 60 ms are merged into one tap and each tap is matched to the nearest step. A scale/arpeggio drill
 * also checks the notes: each step expects specific pitches, and a press in the window with the
 * wrong pitch is a wrong note rather than a hit.
 */
export function gradeDrill(drill: Drill, takeEvents: NoteEvent[]): DrillGradingResult {
  const allSteps = generateDrillSteps(drill);
  const allWindows = windowsFor(allSteps);
  const pitched = drill.kind !== "rhythm";

  // Rhythm: coalesce simultaneous presses into taps. Pitched: keep every press, matched by pitch.
  const presses = pitched
    ? [...takeEvents].sort((a, b) => a.onTime - b.onTime).map((e) => ({ ms: e.onTime, midi: e.note }))
    : groupIntoChords(takeEvents, COALESCE_MS).map((c) => ({ ms: c.anchorTime, midi: -1 }));
  const claimed = new Array(presses.length).fill(false);

  // Grading starts where you start playing: steps well before your first press are lead-in, not misses.
  // (Steps at the end still count — stopping early is a real miss.) With no presses at all, nothing is skipped.
  const firstPress = presses.length ? Math.min(...presses.map((p) => p.ms)) : -Infinity;
  const graded: { step: DrillStep; w: Window }[] = [];
  const skippedBeatMs: number[] = [];
  allSteps.forEach((step, i) => {
    if (step.ms + allWindows[i].tolR < firstPress) skippedBeatMs.push(step.ms);
    else graded.push({ step, w: allWindows[i] });
  });

  const beats: DrillBeatResult[] = [];
  const wrongNotes: WrongNote[] = [];
  const noteErrors = new Map<string, number>();
  const stepTimingScores: number[] = [];
  const attemptedPitchScores: number[] = []; // per attempted step: share of its expected notes you got right
  let attempted = 0;

  for (const { step, w } of graded) {
    if (!pitched) {
      let bestIdx = -1;
      let bestDist = Infinity;
      presses.forEach((p, i) => {
        if (claimed[i]) return;
        const dev = p.ms - step.ms;
        if (dev >= -w.tolL && dev <= w.tolR && Math.abs(dev) < bestDist) {
          bestDist = Math.abs(dev);
          bestIdx = i;
        }
      });
      if (bestIdx === -1) {
        beats.push({ beatMs: step.ms, tapMs: null, deviationMs: null, status: "missed", score: 0, intervalMs: step.intervalMs, bar: step.bar, beatInBar: step.beatInBar });
        continue;
      }
      claimed[bestIdx] = true;
      const dev = presses[bestIdx].ms - step.ms;
      beats.push({ beatMs: step.ms, tapMs: presses[bestIdx].ms, deviationMs: dev, status: "hit", score: timingScore(dev, w), intervalMs: step.intervalMs, bar: step.bar, beatInBar: step.beatInBar });
      continue;
    }

    // Pitched: each expected note claims the nearest press of that pitch inside the window...
    const expected = step.notes;
    const inWindow = presses.map((p, i) => ({ ...p, i })).filter((p) => !claimed[p.i] && p.ms >= w.lo && p.ms <= w.hi);
    const correct: { ms: number; midi: number }[] = [];
    const unmatchedExpected: typeof expected = [];
    for (const n of expected) {
      let best = -1;
      let bestDist = Infinity;
      inWindow.forEach((p, k) => {
        if (claimed[p.i] || p.midi !== n.midi) return;
        const d = Math.abs(p.ms - step.ms);
        if (d < bestDist) {
          bestDist = d;
          best = k;
        }
      });
      if (best === -1) unmatchedExpected.push(n);
      else {
        claimed[inWindow[best].i] = true;
        correct.push({ ms: inWindow[best].ms, midi: n.midi });
      }
    }
    // ...then leftover presses pair up with leftover expected notes, lowest to lowest: those are wrong notes.
    const leftover = inWindow.filter((p) => !claimed[p.i]).sort((a, b) => a.midi - b.midi);
    const substitutions: { expected: (typeof expected)[number]; played: (typeof leftover)[number] }[] = [];
    unmatchedExpected.sort((a, b) => a.midi - b.midi).forEach((n, k) => {
      if (k < leftover.length) {
        substitutions.push({ expected: n, played: leftover[k] });
        claimed[leftover[k].i] = true;
      }
    });

    const nCorrect = correct.length;
    const allPlayed = [...correct.map((c) => ({ midi: c.midi, ms: c.ms })), ...substitutions.map((s) => ({ midi: s.played.midi, ms: s.played.ms }))];
    const names = expected.map((n) => n.name);
    const base = { beatMs: step.ms, intervalMs: step.intervalMs, expected: names, expectedMidi: expected.map((n) => n.midi), played: allPlayed, bar: step.bar, beatInBar: step.beatInBar };

    if (allPlayed.length === 0) {
      beats.push({ ...base, tapMs: null, deviationMs: null, status: "missed", score: 0 });
      expected.forEach((n) => noteErrors.set(n.name, (noteErrors.get(n.name) ?? 0) + 1));
      continue;
    }
    attempted++;
    unmatchedExpected.forEach((n) => noteErrors.set(n.name, (noteErrors.get(n.name) ?? 0) + 1));
    const pitchScore = nCorrect / expected.length;
    attemptedPitchScores.push(pitchScore);

    if (nCorrect === 0) {
      const meanMs = allPlayed.reduce((a, p) => a + p.ms, 0) / allPlayed.length;
      beats.push({ ...base, tapMs: meanMs, deviationMs: meanMs - step.ms, status: "wrong", score: 0, played: allPlayed });
    } else {
      const meanMs = correct.reduce((a, c) => a + c.ms, 0) / nCorrect;
      const dev = meanMs - step.ms;
      const ts = timingScore(dev, w);
      stepTimingScores.push(ts);
      beats.push({ ...base, tapMs: meanMs, deviationMs: dev, status: nCorrect === expected.length ? "hit" : "partial", score: pitchScore * ts });
    }
    substitutions.forEach((s) =>
      wrongNotes.push({ bar: step.bar, beatInBar: step.beatInBar, expected: [s.expected.name], played: [midiToName(s.played.midi)], deviationMs: s.played.ms - step.ms })
    );
  }

  // Anything never claimed is an extra press. Pitched extras are grouped so a stray two-hand press counts once.
  const unclaimed = presses.filter((_, i) => !claimed[i]);
  const extraTapMs = pitched ? groupIntoChords(unclaimed.map((p) => ({ note: p.midi, onTime: p.ms, offTime: p.ms, velocity: 0 })), COALESCE_MS).map((c) => c.anchorTime) : unclaimed.map((p) => p.ms);

  const timed = beats.filter((b) => b.status === "hit" || b.status === "partial");
  const count = (s: StepStatus) => beats.filter((b) => b.status === s).length;
  const scoreSum = beats.reduce((a, b) => a + b.score, 0);
  const accuracyPct = beats.length + extraTapMs.length > 0 ? Math.round((100 * scoreSum) / (beats.length + extraTapMs.length)) : 0;
  const avgDeviationMs = timed.length ? timed.reduce((a, b) => a + Math.abs(b.deviationMs!), 0) / timed.length : 0;
  const avgDevRatio = timed.length ? timed.reduce((a, b) => a + Math.abs(b.deviationMs!) / b.intervalMs, 0) / timed.length : 0;
  const netDevRatio = timed.length ? timed.reduce((a, b) => a + b.deviationMs! / b.intervalMs, 0) / timed.length : 0;

  const pitch: PitchSummary | null = pitched
    ? {
        pitchAccuracyPct: attemptedPitchScores.length ? Math.round((100 * attemptedPitchScores.reduce((a, x) => a + x, 0)) / attemptedPitchScores.length) : 0, // missed steps are counted separately, not as pitch mistakes
        timingAccuracyPct: stepTimingScores.length ? Math.round((100 * stepTimingScores.reduce((a, s) => a + s, 0)) / stepTimingScores.length) : 0,
        attempted,
        wrongNotes,
        weakNotes: [...noteErrors.entries()].map(([name, c]) => ({ name, count: c })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
      }
    : null;
  return {
    accuracyPct,
    avgDeviationMs,
    avgDeviationPct: Math.round(avgDevRatio * 1000) / 10,
    netDeviationPct: Math.round(netDevRatio * 1000) / 10,
    hits: count("hit"),
    partial: count("partial"),
    wrong: count("wrong"),
    missed: count("missed"),
    extra: extraTapMs.length,
    toleranceMs: graded.length ? Math.min(...graded.map((g) => g.w.tolR)) : 0,
    beats,
    extraTapMs,
    extraPresses: pitched ? unclaimed : [],
    skippedBeatMs,
    pitch,
  };
}
