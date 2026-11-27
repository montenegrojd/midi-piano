"use client";

import { useEffect, useState } from "react";
import { midiToName, NOTE_NAMES } from "@/lib/chords";
import { TIMELINE_WIDTH, TIMELINE_LABEL_GUTTER as LABEL_GUTTER, TIMELINE_REFERENCE_FILL, TIMELINE_TAKE_FILL } from "@/lib/constants";
import { normalizeEvents, type NormalizedEvents } from "@/lib/timelineUtils";
import { buildEventStatusMaps, type ComparisonResult, type StepType } from "@/lib/comparison";
import type { GridBeat } from "@/lib/midiParser";
import type { NoteEvent } from "@/lib/types";
import { useElementWidth } from "@/hooks/useElementWidth";
import BarGrid from "./BarGrid";
import Playhead from "./Playhead";
import styles from "./CombinedTimeline.module.css";

interface CombinedTimelineProps {
  referenceEvents: NoteEvent[];
  takeEvents: NoteEvent[] | null;
  takeLabel?: string;
  comparison?: ComparisonResult | null;
  beats?: GridBeat[];
  playing?: boolean;
  getPlayFraction?: () => number | null;
  onPlayFromBar?: (barNumber: number) => void; // pieces: turns the bar headings into "play the reference from here" buttons
}

const NATURAL_PITCH_CLASSES = new Set([0, 2, 4, 5, 7, 9, 11]); // C D E F G A B — no sharps/flats
const ISSUE_STROKE = "rgba(255,90,90,0.9)";

function isProblem(status: StepType | undefined) {
  return !!status && status !== "matched" && status !== "repeat";
}

/**
 * Overlays the reference's selected channels with the selected take on one set of axes. Each
 * side is independently normalized to its own start time and stretched to fill the full width —
 * this isn't a time-accurate alignment (your tempo won't match the reference), it's a shape
 * comparison: does the pattern of notes line up, where do the two diverge. When a comparison
 * result is available, missed/wrong/partial/extra notes get a red outline (matched and
 * repeat-excluded notes don't, since those aren't errors).
 */
const RIGHT_PAD = 10;

export default function CombinedTimeline({ referenceEvents, takeEvents, takeLabel, comparison, beats, playing, getPlayFraction, onPlayFromBar }: CombinedTimelineProps) {
  const { ref: widthRef, width: viewW } = useElementWidth(TIMELINE_WIDTH + LABEL_GUTTER);
  const W = Math.max(300, viewW - LABEL_GUTTER - RIGHT_PAD); // plot width: everything to the right of the label gutter

  const hasReference = referenceEvents.length > 0;
  const hasTake = !!takeEvents && takeEvents.length > 0;

  // The legend entries double as show/hide switches, to look at one side without the other drawn over it.
  // The axes stay sized for both, so nothing shifts when you toggle.
  const [hideReference, setHideReference] = useState(false);
  const [hideTake, setHideTake] = useState(false);
  useEffect(() => setHideTake(false), [takeLabel]); // a newly selected take always starts visible

  if (!hasReference && !hasTake) {
    return <div className={styles.empty}>Select reference channels and/or a take above to compare their timelines here.</div>;
  }

  const { refStatus, takeStatus } = comparison ? buildEventStatusMaps(comparison.steps) : { refStatus: undefined, takeStatus: undefined };

  const allNotes = [...referenceEvents, ...(takeEvents ?? [])];
  const minP = Math.min(...allNotes.map((e) => e.note)) - 2;
  const maxP = Math.max(...allNotes.map((e) => e.note)) + 2;
  const H = Math.max(160, Math.min(900, (maxP - minP) * 14)); // 14px/row keeps pitch labels legible
  const rowH = H / (maxP - minP);

  const ref = normalizeEvents(referenceEvents);
  const take = normalizeEvents(takeEvents ?? []);

  const showReference = hasReference && !hideReference;
  const showTake = hasTake && !hideTake;
  // One side always stays drawn: hiding the last visible one would leave an empty chart.
  const canHideReference = showReference && showTake;
  const canHideTake = showTake && showReference;

  function bars(norm: NormalizedEvents, fill: string, statusMap?: Map<NoteEvent, StepType>) {
    return norm.events.map((e, i) => {
      const x = LABEL_GUTTER + ((e.onTime - norm.t0) / norm.total) * W;
      const w = Math.max(2, ((e.offTime - e.onTime) / norm.total) * W);
      const y = H - (e.note - minP) * rowH;
      const flag = isProblem(statusMap?.get(e));
      return (
        <rect
          key={i}
          x={x.toFixed(1)}
          y={(y - rowH).toFixed(1)}
          width={w.toFixed(1)}
          height={(rowH * 0.7).toFixed(1)}
          rx={1.5}
          fill={fill}
          stroke={flag ? ISSUE_STROKE : "none"}
          strokeWidth={flag ? 1.5 : 0}
        />
      );
    });
  }

  const pitchLabels = [];
  for (let note = Math.ceil(minP); note <= Math.floor(maxP); note++) {
    if (!NATURAL_PITCH_CLASSES.has(note % 12)) continue;
    const y = H - (note - minP) * rowH;
    const isC = note % 12 === 0;
    pitchLabels.push(
      <g key={note}>
        <line x1={LABEL_GUTTER} y1={y.toFixed(1)} x2={LABEL_GUTTER + W} y2={y.toFixed(1)} stroke="rgba(255,255,255,0.06)" strokeWidth={isC ? 1 : 0.5} />
        <text x={LABEL_GUTTER - 6} y={(y - rowH / 2 + 3.5).toFixed(1)} textAnchor="end" fontSize={rowH > 12 ? 11 : rowH > 8 ? 9 : 7} fill={isC ? "#8a7f66" : "#4a4432"}>
          {isC ? midiToName(note) : NOTE_NAMES[note % 12]}
        </text>
      </g>
    );
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.legend}>
        {hasReference && (
          <button
            type="button"
            className={`${styles.legendItem} ${styles.legendBtn} ${showReference ? "" : styles.legendOff}`}
            onClick={() => setHideReference((h) => !h)}
            disabled={showReference && !canHideReference}
            aria-pressed={showReference}
            title={showReference ? (canHideReference ? "Hide the reference" : "Can't hide the only series shown") : "Show the reference"}
          >
            <span className={styles.swatchRef} /> Reference
          </button>
        )}
        {hasTake && (
          <button
            type="button"
            className={`${styles.legendItem} ${styles.legendBtn} ${showTake ? "" : styles.legendOff}`}
            onClick={() => setHideTake((h) => !h)}
            disabled={showTake && !canHideTake}
            aria-pressed={showTake}
            title={showTake ? (canHideTake ? "Hide this take" : "Can't hide the only series shown") : "Show this take"}
          >
            <span className={styles.swatchTake} /> {takeLabel ?? "Take"}
          </button>
        )}
        {hasReference && beats && beats.length > 0 && <span className={styles.legendItem}>Bar lines follow the reference</span>}
        {comparison && (
          <span className={styles.legendItem}>
            <span className={styles.swatchIssue} /> Missed / wrong / extra
          </span>
        )}
      </div>
      <div className={styles.svgWrap} ref={widthRef}>
        <svg viewBox={`0 0 ${LABEL_GUTTER + W + RIGHT_PAD} ${H}`} width="100%" height={H} style={{ display: "block" }}>
          {pitchLabels}
          <BarGrid beats={hasReference ? beats : undefined} reference={ref} height={H} plotWidth={W} onBarClick={onPlayFromBar} barClickTitle={(n) => `Play the reference from bar ${n} until you stop it`} />
          {showReference && bars(ref, TIMELINE_REFERENCE_FILL, refStatus)}
          {showTake && bars(take, TIMELINE_TAKE_FILL, takeStatus)}
          {getPlayFraction && <Playhead active={!!playing} getFraction={getPlayFraction} plotWidth={W} height={H} />}
        </svg>
      </div>
    </div>
  );
}
