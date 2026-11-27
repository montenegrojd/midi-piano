"use client";

import { CHORD_QUALITIES, SCALE_TYPES } from "@/lib/drillConfig";
import { CHORD_NAMES, chordToneCount, SCALE_NAMES } from "@/lib/melody";
import type { ChordQuality, DrillDirection, DrillHand, ScaleType } from "@/lib/types";
import styles from "./NewDrillForm.module.css";
import formStyles from "../../pieces/new/NewPieceForm.module.css";

export const ROOTS = ["C", "C♯", "D♭", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];
export const DEFAULT_OCTAVE: Record<DrillHand, number> = { right: 4, left: 3, both: 3 };

export interface PitchedFields {
  rootName: string;
  octave: number;
  octaveTouched: boolean;
  hand: DrillHand;
  direction: DrillDirection;
  octaves: number;
  scaleType: ScaleType;
  chordQuality: ChordQuality;
  inversion: number;
}

const HANDS: { value: DrillHand; label: string }[] = [
  { value: "right", label: "Right" },
  { value: "left", label: "Left" },
  { value: "both", label: "Both" },
];
const DIRECTIONS: { value: DrillDirection; label: string }[] = [
  { value: "up", label: "Up" },
  { value: "down", label: "Down" },
  { value: "updown", label: "Up & down" },
];
const INVERSION_LABEL = ["Root position", "1st inversion", "2nd inversion", "3rd inversion"];

interface Props {
  kind: "scale" | "arpeggio";
  value: PitchedFields;
  onChange: (next: PitchedFields) => void;
}

function Segmented<T extends string | number>({ options, value, onPick }: { options: { value: T; label: string }[]; value: T; onPick: (v: T) => void }) {
  return (
    <div className={styles.segmented}>
      {options.map((o) => (
        <button key={String(o.value)} type="button" className={`${styles.segBtn} ${o.value === value ? styles.segBtnActive : ""}`} onClick={() => onPick(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export default function PitchedDrillFields({ kind, value, onChange }: Props) {
  const set = (patch: Partial<PitchedFields>) => onChange({ ...value, ...patch });
  const tones = chordToneCount(value.chordQuality);

  return (
    <>
      <div className={styles.row}>
        <label className={formStyles.field}>
          <span>Root</span>
          <select value={value.rootName} onChange={(e) => set({ rootName: e.target.value })}>
            {ROOTS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>
        {kind === "scale" ? (
          <label className={formStyles.field}>
            <span>Scale</span>
            <select value={value.scaleType} onChange={(e) => set({ scaleType: e.target.value as ScaleType })}>
              {SCALE_TYPES.map((s) => (
                <option key={s} value={s}>
                  {SCALE_NAMES[s]}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <label className={formStyles.field}>
            <span>Chord</span>
            <select
              value={value.chordQuality}
              onChange={(e) => {
                const q = e.target.value as ChordQuality;
                set({ chordQuality: q, inversion: Math.min(value.inversion, chordToneCount(q) - 1) });
              }}
            >
              {CHORD_QUALITIES.map((q) => (
                <option key={q} value={q}>
                  {CHORD_NAMES[q]}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {kind === "arpeggio" && (
        <label className={formStyles.field}>
          <span>Inversion</span>
          <Segmented
            options={Array.from({ length: tones }, (_, i) => ({ value: i, label: INVERSION_LABEL[i] }))}
            value={value.inversion}
            onPick={(inversion) => set({ inversion })}
          />
        </label>
      )}

      <label className={formStyles.field}>
        <span>Hands</span>
        <Segmented options={HANDS} value={value.hand} onPick={(hand) => set({ hand, octave: value.octaveTouched ? value.octave : DEFAULT_OCTAVE[hand] })} />
        {value.hand === "both" && <span className={styles.help}>Both hands play together, an octave apart — two notes at every step.</span>}
      </label>

      <div className={styles.row}>
        <label className={formStyles.field}>
          <span>Start octave{value.hand === "both" ? " (left hand)" : ""}</span>
          <input type="number" min={1} max={7} value={value.octave} onChange={(e) => set({ octave: Number(e.target.value), octaveTouched: true })} required />
          <span className={styles.help}>Middle C is C4.</span>
        </label>
        <label className={formStyles.field}>
          <span>Octaves</span>
          <select value={value.octaves} onChange={(e) => set({ octaves: Number(e.target.value) })}>
            {[1, 2, 3, 4].map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className={formStyles.field}>
        <span>Direction</span>
        <Segmented options={DIRECTIONS} value={value.direction} onPick={(direction) => set({ direction })} />
      </label>
    </>
  );
}
