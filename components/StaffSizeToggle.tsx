"use client";

import styles from "./AccidentalToggle.module.css";

export type StaffSize = "fit" | "s" | "m" | "l" | "xl";

export const STAFF_SIZES: StaffSize[] = ["fit", "s", "m", "l", "xl"];

interface Props {
  size: StaffSize;
  onChange: (size: StaffSize) => void;
}

const LABEL: Record<StaffSize, string> = { fit: "Fit", s: "S", m: "M", l: "L", xl: "XL" };

/** Fit sizes the staff to the window height; the others are fixed widths. */
export default function StaffSizeToggle({ size, onChange }: Props) {
  return (
    <div className={styles.group} role="group" aria-label="Staff size">
      {STAFF_SIZES.map((s) => (
        <button key={s} type="button" title={s === "fit" ? "Fill the window height" : `Staff size ${LABEL[s]}`} className={`${styles.btn} ${size === s ? styles.on : ""}`} onClick={() => onChange(s)}>
          {LABEL[s]}
        </button>
      ))}
    </div>
  );
}
