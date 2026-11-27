import { staffPosition, lineStepY, staffViewSteps, TREBLE_LINE_STEPS, BASS_LINE_STEPS } from "@/lib/staffNotation";
import { spellPitchClass, type Spelled } from "@/lib/noteSpelling";
import type { ReactNode } from "react";
import type { StaffSize } from "./StaffSizeToggle";
import styles from "./StaffView.module.css";

interface StaffViewProps {
  activeNotes: number[];
  targetNotes?: Spelled[]; // drills: the note(s) due now, drawn as an outlined "ghost" under whatever you're playing
  preferFlats?: boolean; // spell black keys as flats (E♭) rather than sharps (D♯)
  spellings?: ReadonlyMap<number, Spelled>; // exact spellings that win over preferFlats, e.g. the notes of a drill's scale
  controls?: ReactNode; // optional ♯/♭ and size switches, shown in a row above the staff
  range?: { low: number; high: number }; // MIDI span to crop the view to (e.g. a piece's notes); omitted shows the full 88 keys
  size?: StaffSize;
}

const HALF_SPACING = 14.4; // px, per diatonic step — line-to-line spacing is 2x this
const MIDDLE_C_Y = 461;
const X_GUTTER = 133; // room for the clef glyphs
const STAFF_WIDTH = 317;
const VIEW_W = X_GUTTER + STAFF_WIDTH + 52;
const FULL_RANGE = { low: 21, high: 108 }; // A0-C8
const SIZE_WIDTH: Record<Exclude<StaffSize, "fit">, number> = { s: 400, m: 540, l: 700, xl: 860 }; // px
const WRAP_CHROME = 10; // wrap's border + horizontal padding, which the width includes
const NOTE_RX = 16;
const NOTE_RY = 11.5;
const CENTER_X = X_GUTTER + STAFF_WIDTH / 2;

const STAFF_LINE_STROKE = "var(--ivory-dim)";
const TARGET_STROKE = "#6fb4ff";

/**
 * A live grand-staff readout of whatever note(s) are currently sounding — a glance-friendly
 * companion to the text note tags, not engraved sheet music (no rhythm/duration is shown).
 * Position math lives in lib/staffNotation.ts; this component is just the SVG rendering.
 */
export default function StaffView({ activeNotes, targetNotes, preferFlats, spellings, controls, range = FULL_RANGE, size = "m" }: StaffViewProps) {
  // The box is sized from `range` alone so the layout holds still; a note outside it (a stray key, a drill target)
  // widens only the viewBox, shrinking the drawing slightly inside the same box rather than reflowing the page.
  const geometry = (low: number, high: number) => {
    const { top, bottom } = staffViewSteps(low, high);
    const minY = lineStepY(top, HALF_SPACING, MIDDLE_C_Y);
    return { minY, height: lineStepY(bottom, HALF_SPACING, MIDDLE_C_Y) - minY };
  };
  const box = geometry(range.low, range.high);
  const extras = [...activeNotes, ...(targetNotes ?? []).map((n) => n.midi)];
  const view = geometry(Math.min(range.low, ...extras), Math.max(range.high, ...extras));
  // Fit: as tall as the window allows (site header, tabs and controls take ~310px), within sane width bounds.
  const width = size === "fit" ? `clamp(360px, calc((100vh - 310px) * ${VIEW_W / box.height}), min(900px, 62vw))` : `${SIZE_WIDTH[size] + WRAP_CHROME}px`;

  const notes = [...new Set(activeNotes)].sort((a, b) => a - b);
  const spellOf = (midi: number) => spellings?.get(midi) ?? (preferFlats ? spellPitchClass(midi, true) : undefined);
  const positions = notes.map((note) => ({ note, ...staffPosition(note, HALF_SPACING, MIDDLE_C_Y, spellOf(note)) }));

  // Offset a note horizontally when it's a "second" away from its neighbor (adjacent line/space) so the two noteheads don't fully overlap.
  const xs = positions.map((p, i) => {
    const prev = i > 0 ? positions[i - 1] : null;
    const isSecond = prev !== null && Math.abs(p.y - prev.y) <= HALF_SPACING + 0.5;
    return isSecond ? CENTER_X + NOTE_RX * 1.15 : CENTER_X;
  });

  const targets = (targetNotes ?? []).map((n) => ({ n, ...staffPosition(n.midi, HALF_SPACING, MIDDLE_C_Y, n) }));
  const targetXs = targets.map((p, i) => {
    const prev = i > 0 ? targets[i - 1] : null;
    return prev !== null && Math.abs(p.y - prev.y) <= HALF_SPACING + 0.5 ? CENTER_X + NOTE_RX * 1.15 : CENTER_X;
  });

  return (
    <div className={styles.wrap} style={{ width }}>
      {controls && <div className={styles.controls}>{controls}</div>}
      <div style={{ position: "relative", aspectRatio: `${VIEW_W} / ${box.height}` }}>
      <svg viewBox={`0 ${view.minY} ${VIEW_W} ${view.height}`} preserveAspectRatio="xMidYMid meet" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }}>
        {TREBLE_LINE_STEPS.map((s) => (
          <line
            key={`t${s}`}
            x1={X_GUTTER}
            y1={lineStepY(s, HALF_SPACING, MIDDLE_C_Y)}
            x2={X_GUTTER + STAFF_WIDTH}
            y2={lineStepY(s, HALF_SPACING, MIDDLE_C_Y)}
            stroke={STAFF_LINE_STROKE}
            strokeWidth={1}
          />
        ))}
        {BASS_LINE_STEPS.map((s) => (
          <line
            key={`b${s}`}
            x1={X_GUTTER}
            y1={lineStepY(s, HALF_SPACING, MIDDLE_C_Y)}
            x2={X_GUTTER + STAFF_WIDTH}
            y2={lineStepY(s, HALF_SPACING, MIDDLE_C_Y)}
            stroke={STAFF_LINE_STROKE}
            strokeWidth={1}
          />
        ))}

        {/* G clef's inner loop centers on G4 (2nd line from bottom); the +22 corrects for the font's baseline metrics. */}
        <text x={X_GUTTER - 18} y={lineStepY(32, HALF_SPACING, MIDDLE_C_Y) + 22} textAnchor="end" fontSize={115} fill={STAFF_LINE_STROKE}>
          𝄞
        </text>
        {/* F clef's two dots straddle F3 (2nd line from top); the +32 corrects for the font's baseline metrics. */}
        <text x={X_GUTTER - 18} y={lineStepY(24, HALF_SPACING, MIDDLE_C_Y) + 32} textAnchor="end" fontSize={68} fill={STAFF_LINE_STROKE}>
          𝄢
        </text>

        {targets.map((p, i) => (
          <g key={`target${p.n.midi}`}>
            {p.ledgerSteps.map((s) => (
              <line key={s} x1={targetXs[i] - NOTE_RX - 11} y1={lineStepY(s, HALF_SPACING, MIDDLE_C_Y)} x2={targetXs[i] + NOTE_RX + 11} y2={lineStepY(s, HALF_SPACING, MIDDLE_C_Y)} stroke={STAFF_LINE_STROKE} strokeWidth={1} />
            ))}
            {p.accidental !== 0 && (
              <text x={targetXs[i] - NOTE_RX - 25} y={p.y + 13} fontSize={38} fill={TARGET_STROKE}>
                {p.accidental > 0 ? "♯".repeat(p.accidental) : "♭".repeat(-p.accidental)}
              </text>
            )}
            <ellipse cx={targetXs[i]} cy={p.y} rx={NOTE_RX} ry={NOTE_RY} fill="none" stroke={TARGET_STROKE} strokeWidth={3} transform={`rotate(-18 ${targetXs[i]} ${p.y})`} />
          </g>
        ))}

        {positions.map((p, i) => (
          <g key={p.note}>
            {p.ledgerSteps.map((s) => (
              <line
                key={s}
                x1={xs[i] - NOTE_RX - 11}
                y1={lineStepY(s, HALF_SPACING, MIDDLE_C_Y)}
                x2={xs[i] + NOTE_RX + 11}
                y2={lineStepY(s, HALF_SPACING, MIDDLE_C_Y)}
                stroke={STAFF_LINE_STROKE}
                strokeWidth={1}
              />
            ))}
            {p.accidental !== 0 && (
              <text x={xs[i] - NOTE_RX - 25} y={p.y + 13} fontSize={38} fill="var(--brass-glow)">
                {p.accidental > 0 ? "♯".repeat(p.accidental) : "♭".repeat(-p.accidental)}
              </text>
            )}
            <ellipse cx={xs[i]} cy={p.y} rx={NOTE_RX} ry={NOTE_RY} fill="var(--brass-glow)" transform={`rotate(-18 ${xs[i]} ${p.y})`} />
          </g>
        ))}
      </svg>
      </div>
    </div>
  );
}
