import type { GridBeat } from "./midiParser";
import type { NoteEvent } from "./types";

/**
 * The beat grid a MIDI file ships with is counted from tick 0, and the music in these files doesn't start on
 * a grid line: across the whole library the notes sit about 0.6 of a beat after the lines, and which beat
 * of the grid carries the bar's downbeat varies from file to file. So the bar lines are re-fitted to the
 * notes in two steps:
 *   1. beat alignment: slide every grid line by the same fraction of a beat so the lines fall on the notes;
 *   2. downbeat: pick which of the bar's beats is beat 1 (a guess, which the piece can override).
 */

const MIN_PHASE_STRENGTH = 0.3; // below this the onsets don't cluster on any one phase (free time), so the grid is left where it is
const SNAP_TOLERANCE_BEATS = 0.2; // a note counts toward the downbeat vote only if it lands this close to a beat line
const FIRST_NOTE_BONUS = 0.1; // a piece usually starts on its downbeat, so a close vote goes to the beat its first note is on
const MAX_BEATS_HELD = 4; // a long note carries no more weight than this many beats of one

export interface GridAlignment {
  beats: GridBeat[];
  beatsPerBar: number;
  /** Fraction of a beat the grid lines were slid later (0 = untouched). */
  phase: number;
  /** The guessed downbeat: 0-based beat index within the file's grid bar. null when the grid can't be re-barred (the time signature changes mid-piece). */
  autoDownbeat: number | null;
  /** The downbeat in use: the override if there is one, else the guess. */
  downbeat: number | null;
}

/** Beat lines' spacing, per beat (a tempo change makes it vary). The last beat reuses the one before it. */
function beatLengths(beats: GridBeat[]): number[] {
  return beats.map((b, i) => (i + 1 < beats.length ? beats[i + 1].ms - b.ms : i > 0 ? b.ms - beats[i - 1].ms : 0));
}

interface Located {
  index: number; // grid beat the note falls after
  frac: number; // how far past that beat, as a fraction of it
  weight: number; // how long it's held, in beats (capped)
  note: NoteEvent;
}

function locateNotes(beats: GridBeat[], lengths: number[], notes: NoteEvent[]): Located[] {
  const sorted = [...notes].sort((a, b) => a.onTime - b.onTime);
  const located: Located[] = [];
  let j = 0;
  for (const note of sorted) {
    while (j + 1 < beats.length && beats[j + 1].ms <= note.onTime) j++;
    const len = lengths[j];
    if (!(len > 0)) continue;
    const frac = (note.onTime - beats[j].ms) / len;
    if (frac < 0 || frac >= 1) continue; // before the grid or past its end
    located.push({ index: j, frac, weight: Math.min((note.offTime - note.onTime) / len, MAX_BEATS_HELD), note });
  }
  return located;
}

/** Where, as a fraction of a beat after a grid line, the music's beats fall. Long notes count more than quick ones, so eighth-note runs don't pull it off the beat. */
function beatPhase(located: Located[]): number {
  let sx = 0;
  let sy = 0;
  let total = 0;
  for (const l of located) {
    sx += l.weight * Math.cos(2 * Math.PI * l.frac);
    sy += l.weight * Math.sin(2 * Math.PI * l.frac);
    total += l.weight;
  }
  if (total === 0 || Math.hypot(sx, sy) / total < MIN_PHASE_STRENGTH) return 0;
  return (Math.atan2(sy, sx) / (2 * Math.PI) + 1) % 1;
}

/** True if the grid is plain bars of `n` beats from its first line, so the downbeat can be moved by rotating the beat numbers. */
function isUniform(beats: GridBeat[], n: number): boolean {
  return beats.every((b, i) => b.beatInBar === (i % n) + 1);
}

/** Votes for which beat of the bar is the downbeat: where the long and the low notes start. Returns the weighted votes and the beat the very first note is on. */
function downbeatVotes(shifted: GridBeat[], located: Located[], phase: number, n: number): { votes: number[]; firstBeat: number | null } {
  const votes = new Array<number>(n).fill(0);
  let firstBeat: number | null = null;
  for (const l of located) {
    let index = l.index;
    let offset = l.frac - phase; // distance from the (shifted) beat line the note is nearest, in beats
    if (offset < -0.5) {
      offset += 1;
      index -= 1;
    } else if (offset > 0.5) {
      offset -= 1;
      index += 1;
    }
    if (index < 0 || index >= shifted.length || Math.abs(offset) > SNAP_TOLERANCE_BEATS) continue;
    const beat = index % n;
    if (firstBeat === null) firstBeat = beat;
    votes[beat] += Math.min(l.weight, n) * (l.note.note < 60 ? 2 : 1); // bass notes carry the harmony, so they count double
  }
  return { votes, firstBeat };
}

function guessDownbeat(votes: number[], firstBeat: number | null): number {
  const total = votes.reduce((a, b) => a + b, 0);
  if (total === 0) return firstBeat ?? 0;
  let best = 0;
  let bestScore = -1;
  votes.forEach((v, beat) => {
    const score = v / total + (beat === firstBeat ? FIRST_NOTE_BONUS : 0);
    if (score > bestScore) {
      best = beat;
      bestScore = score;
    }
  });
  return best;
}

/**
 * Re-fits the file's beat grid to its notes. `notes` should be every note in the file (not just the selected
 * channels) so the bar lines don't move when the channel selection does. `override` is a downbeat the user
 * chose for this piece (0-based beat of the bar); it wins over the guess.
 */
export function alignGrid(rawBeats: GridBeat[], notes: NoteEvent[], beatsPerBar: number, override: number | null): GridAlignment {
  const n = Math.max(1, Math.round(beatsPerBar));
  const unchanged: GridAlignment = { beats: rawBeats, beatsPerBar: n, phase: 0, autoDownbeat: null, downbeat: null };
  if (rawBeats.length < 2 || notes.length === 0) return unchanged;

  const lengths = beatLengths(rawBeats);
  const located = locateNotes(rawBeats, lengths, notes);
  const phase = beatPhase(located);
  const shifted: GridBeat[] = rawBeats.map((b, i) => ({ ...b, ms: b.ms + phase * lengths[i] }));
  if (!isUniform(rawBeats, n)) return { ...unchanged, beats: shifted, phase };

  const { votes, firstBeat } = downbeatVotes(shifted, located, phase, n);
  const autoDownbeat = guessDownbeat(votes, firstBeat);
  const downbeat = override !== null && Number.isInteger(override) && override >= 0 && override < n ? override : autoDownbeat;
  const beats = shifted.map((b, i) => ({
    ms: b.ms,
    // Beats ahead of the first downbeat are a pickup bar, which stays one bar behind bar 1 (the timeline leaves it unnumbered).
    bar: Math.floor((i - downbeat) / n) + 1 + (downbeat > 0 ? 1 : 0),
    beatInBar: ((((i - downbeat) % n) + n) % n) + 1,
  }));
  return { beats, beatsPerBar: n, phase, autoDownbeat, downbeat };
}
