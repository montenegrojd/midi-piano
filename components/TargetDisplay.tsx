"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./TargetDisplay.module.css";

export interface TargetStep {
  ms: number; // when the step is due, from the end of the count-in
  names: string[]; // note name(s) to play, lowest first
  bar: number;
  beatInBar: number;
}

interface TargetDisplayProps {
  steps: TargetStep[];
  active: boolean;
  getElapsedMs: () => number | null; // ms since the click started (count-in included), or null when not running
  countInMs: number;
  beatIntervalMs: number;
  onTargetChange?: (index: number | null) => void; // lets the parent draw the same note(s) on the staff
}

const STRIP = 8;
const label = (names: string[]) => names.join(" + ");

/**
 * The big "play this now" readout for scale/arpeggio drills. The target switches halfway between
 * two steps (not exactly on the beat) so you can see the next note while you're still landing the
 * last one. Driven by a rAF loop that only touches React state when the index actually changes.
 */
export default function TargetDisplay({ steps, active, getElapsedMs, countInMs, beatIntervalMs, onTargetChange }: TargetDisplayProps) {
  const [index, setIndex] = useState<number | null>(null); // null = not started yet
  const [countdown, setCountdown] = useState<number | null>(null); // beats left in the count-in
  const cb = useRef({ steps, getElapsedMs, countInMs, beatIntervalMs, onTargetChange });
  cb.current = { steps, getElapsedMs, countInMs, beatIntervalMs, onTargetChange };

  useEffect(() => {
    if (!active) {
      setIndex(null);
      setCountdown(null);
      cb.current.onTargetChange?.(null);
      return;
    }
    let raf = 0;
    let lastIndex: number | null = -2;
    let lastCountdown: number | null = -2;
    const frame = () => {
      const { steps: s, getElapsedMs: elapsedFn, countInMs: ci, beatIntervalMs: beat } = cb.current;
      const elapsed = elapsedFn();
      if (elapsed !== null && s.length > 0) {
        const t = elapsed - ci;
        let i: number | null = null;
        let cd: number | null = null;
        if (t < 0) cd = Math.max(1, Math.ceil(-t / beat));
        else {
          // last step whose switch point (halfway from the previous step) has passed
          let lo = 0;
          let hi = s.length - 1;
          while (lo < hi) {
            const mid = (lo + hi + 1) >> 1;
            if ((s[mid - 1].ms + s[mid].ms) / 2 <= t) lo = mid;
            else hi = mid - 1;
          }
          i = lo;
        }
        if (i !== lastIndex) {
          lastIndex = i;
          setIndex(i);
          cb.current.onTargetChange?.(i ?? 0);
        }
        if (cd !== lastCountdown) {
          lastCountdown = cd;
          setCountdown(cd);
        }
      }
      raf = requestAnimationFrame(frame);
    };
    frame();
    return () => cancelAnimationFrame(raf);
  }, [active]);

  if (steps.length === 0) return null;
  const current = index === null ? 0 : index;
  const waiting = !active || index === null;
  const step = steps[current];
  const upcoming = steps.slice(current + 1, current + 1 + STRIP);

  return (
    <div className={styles.wrap}>
      <div className={styles.label}>{!active ? "Ready" : index === null ? `Get ready${countdown ? ` · ${countdown}` : ""}` : `bar ${step.bar} · beat ${step.beatInBar}`}</div>
      <div className={`${styles.target} ${step.names.length > 1 ? styles.targetMulti : ""} ${waiting ? styles.dim : ""}`}>{label(step.names)}</div>
      <div className={styles.strip}>
        {upcoming.map((u, k) => (
          <span key={current + 1 + k} className={`${styles.chip} ${k === 0 ? styles.chipNext : ""}`}>
            {label(u.names)}
          </span>
        ))}
        {upcoming.length === 0 && <span className={styles.chip}>last note</span>}
      </div>
    </div>
  );
}
