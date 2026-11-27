"use client";

import { SUBDIVISIONS, subdivisionLabel } from "@/lib/drillConfig";
import type { DrillSubdivision, SubdivisionCycle } from "@/lib/types";
import styles from "./NewDrillForm.module.css";

const NAMES: Record<DrillSubdivision, string> = { quarter: "Quarter", eighth: "Eighth", triplet: "Triplet", sixteenth: "Sixteenth" };
const MAX = 8;

interface Props {
  subdivisions: DrillSubdivision[];
  cycle: SubdivisionCycle;
  onChange: (subdivisions: DrillSubdivision[], cycle: SubdivisionCycle) => void;
}

/** An ordered list of subdivisions. One item = the same throughout; several cycle per bar or per beat. */
export default function SubdivisionListEditor({ subdivisions, cycle, onChange }: Props) {
  return (
    <div className={styles.chips} style={{ flexDirection: "column", alignItems: "stretch", gap: 10 }}>
      <div className={styles.chips}>
        {subdivisions.map((s, i) => (
          <span key={i} style={{ display: "contents" }}>
            {i > 0 && <span className={styles.arrow}>→</span>}
            <span className={styles.chip}>
              {NAMES[s]}
              {subdivisions.length > 1 && (
                <button type="button" className={styles.chipRemove} aria-label={`Remove ${NAMES[s]}`} onClick={() => onChange(subdivisions.filter((_, k) => k !== i), cycle)}>
                  ×
                </button>
              )}
            </span>
          </span>
        ))}
      </div>
      <div className={styles.addRow}>
        {SUBDIVISIONS.map((s) => (
          <button key={s} type="button" className={styles.addBtn} disabled={subdivisions.length >= MAX} onClick={() => onChange([...subdivisions, s], cycle)}>
            + {subdivisionLabel(s)}
          </button>
        ))}
      </div>
      {subdivisions.length > 1 && (
        <div className={styles.segmented}>
          <button type="button" className={`${styles.segBtn} ${cycle === "perBeat" ? styles.segBtnActive : ""}`} onClick={() => onChange(subdivisions, "perBeat")}>
            Change every beat
          </button>
          <button type="button" className={`${styles.segBtn} ${cycle === "perBar" ? styles.segBtnActive : ""}`} onClick={() => onChange(subdivisions, "perBar")}>
            Change every bar
          </button>
        </div>
      )}
      <div className={styles.help}>
        {subdivisions.length > 1
          ? `The list repeats ${cycle === "perBar" ? "bar by bar" : "beat by beat"} for the whole drill.`
          : "Add more than one to mix them, e.g. quarter → eighth → triplet → sixteenth."}
      </div>
    </div>
  );
}
