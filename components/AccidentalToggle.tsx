"use client";

import styles from "./AccidentalToggle.module.css";

export type AccidentalMode = "auto" | "sharp" | "flat";

interface Props {
  mode: AccidentalMode;
  onChange: (mode: AccidentalMode) => void;
  autoIsFlat: boolean; // what Auto currently resolves to, shown on its button
}

/** A piano can't tell E♭ from D♯, so the staff needs to be told which to draw. Auto follows the piece's key signature. */
export default function AccidentalToggle({ mode, onChange, autoIsFlat }: Props) {
  const opts: { value: AccidentalMode; label: string; title: string }[] = [
    { value: "auto", label: `Auto ${autoIsFlat ? "♭" : "♯"}`, title: "Follow the piece's key signature (sharps if it has none)" },
    { value: "sharp", label: "♯", title: "Always spell black keys as sharps" },
    { value: "flat", label: "♭", title: "Always spell black keys as flats" },
  ];
  return (
    <div className={styles.group} role="group" aria-label="Sharps or flats">
      {opts.map((o) => (
        <button key={o.value} type="button" title={o.title} className={`${styles.btn} ${mode === o.value ? styles.on : ""}`} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
