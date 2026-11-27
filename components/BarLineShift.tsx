"use client";

import styles from "./BarLineShift.module.css";

interface Props {
  beatsPerBar: number;
  downbeat: number; // beat of the file's grid bar currently used as beat 1 (0-based)
  customised: boolean; // set by hand, rather than guessed
  onChange: (downbeat: number | null) => void; // null = back to the guess
  saving?: boolean;
}

/**
 * The bar lines are fitted to the notes automatically, but where a piece's bar starts can't always be told from
 * the notes alone (a pickup, say). These buttons slide the bar lines a beat at a time; the choice is saved with the piece.
 */
export default function BarLineShift({ beatsPerBar, downbeat, customised, onChange, saving }: Props) {
  const step = (by: number) => onChange((downbeat + by + beatsPerBar) % beatsPerBar);
  return (
    <div className={styles.row}>
      <span>Bar lines</span>
      <div className={styles.group} role="group" aria-label="Move the bar lines">
        <button type="button" className={styles.btn} onClick={() => step(-1)} disabled={saving || beatsPerBar < 2} title="Move the bar lines one beat earlier">
          ◀ 1 beat
        </button>
        <button type="button" className={styles.btn} onClick={() => step(1)} disabled={saving || beatsPerBar < 2} title="Move the bar lines one beat later">
          1 beat ▶
        </button>
        <button type="button" className={styles.btn} onClick={() => onChange(null)} disabled={saving || !customised} title="Go back to the automatic placement">
          Auto
        </button>
      </div>
      <span className={styles.note}>{customised ? "set by you" : "placed automatically"} · shift them if bar 1 doesn&apos;t match your sheet</span>
    </div>
  );
}
