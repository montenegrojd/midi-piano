"use client";

import { TIMELINE_WIDTH, TIMELINE_LABEL_GUTTER as LABEL_GUTTER, TIMELINE_REFERENCE_FILL, TIMELINE_TAKE_FILL } from "@/lib/constants";
import { midiToName } from "@/lib/chords";
import { totalDurationMs } from "@/lib/drillPattern";
import type { DrillGradingResult } from "@/lib/drillGrading";
import type { GridBeat } from "@/lib/midiParser";
import type { DrillPattern } from "@/lib/types";
import { useElementWidth } from "@/hooks/useElementWidth";
import BarGrid from "./BarGrid";
import Playhead from "./Playhead";
import styles from "./CombinedTimeline.module.css";

interface PatternTimelineProps {
  pattern: DrillPattern;
  beats: GridBeat[];
  grading: DrillGradingResult | null;
  expected?: { ms: number; midis: number[] }[]; // scale/arpeggio drills: the notes due, shown before any take is selected
  playing?: boolean;
  getPlayFraction?: () => number | null;
}

const H = 140;
const RIGHT_PAD = 10;
const ISSUE_STROKE = "rgba(255,90,90,0.9)";
const EXTRA_FILL = "rgba(255,90,90,0.7)";

/**
 * A single-row analog of CombinedTimeline for drills: the pattern's beats on top, the take's taps
 * below, colored by hit/missed/extra from gradeDrillTake. Unlike CombinedTimeline, both rows share
 * ONE normalization (not each independently stretched to its own duration) — the click and the
 * take are on the same absolute clock by construction, so independent stretching would hide the
 * exact drift this view exists to show.
 */
export default function PatternTimeline({ pattern, beats, grading, expected, playing, getPlayFraction }: PatternTimelineProps) {
  const { ref: widthRef, width: viewW } = useElementWidth(TIMELINE_WIDTH + LABEL_GUTTER);
  const W = Math.max(300, viewW - LABEL_GUTTER - RIGHT_PAD);

  const total = totalDurationMs(pattern);
  const shared = { t0: 0, total, events: [] as never[] };
  const xFor = (ms: number) => LABEL_GUTTER + (ms / total) * W;

  if (expected && expected.length > 0) {
    return <PitchTimeline pattern={pattern} beats={beats} grading={grading} expected={expected} playing={playing} getPlayFraction={getPlayFraction} />;
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.legend}>
        <span className={styles.legendItem}>
          <span className={styles.swatchRef} /> Pattern
        </span>
        {grading && (
          <span className={styles.legendItem}>
            <span className={styles.swatchTake} /> Your taps
          </span>
        )}
        {grading && (
          <span className={styles.legendItem}>
            <span className={styles.swatchIssue} /> Missed / extra
          </span>
        )}
        {grading && grading.skippedBeatMs.length > 0 && <span className={styles.legendItem}>Grey = lead-in before you started (not counted)</span>}
      </div>
      <div className={styles.svgWrap} ref={widthRef}>
        <svg viewBox={`0 0 ${LABEL_GUTTER + W + RIGHT_PAD} ${H}`} width="100%" height={H} style={{ display: "block" }}>
          <BarGrid beats={beats} reference={shared} height={H} plotWidth={W} />

          {grading?.skippedBeatMs.map((ms, i) => (
            <rect key={`skip${i}`} x={(xFor(ms) - 1.5).toFixed(1)} y={8} width={3} height={H / 2 - 16} rx={1.5} fill="rgba(255,255,255,0.12)" />
          ))}

          {grading?.beats.map((b, i) => {
            const x = xFor(b.beatMs);
            const missed = b.status === "missed";
            return <rect key={`ref${i}`} x={(x - 1.5).toFixed(1)} y={8} width={3} height={H / 2 - 16} rx={1.5} fill={TIMELINE_REFERENCE_FILL} stroke={missed ? ISSUE_STROKE : "none"} strokeWidth={missed ? 1.5 : 0} />;
          })}

          {grading?.beats
            .filter((b) => b.tapMs !== null)
            .map((b, i) => (
              <rect key={`hit${i}`} x={(xFor(b.tapMs!) - 1.5).toFixed(1)} y={H / 2 + 8} width={3} height={H / 2 - 16} rx={1.5} fill={TIMELINE_TAKE_FILL} />
            ))}
          {grading?.extraTapMs.map((ms, i) => (
            <rect key={`extra${i}`} x={(xFor(ms) - 1.5).toFixed(1)} y={H / 2 + 8} width={3} height={H / 2 - 16} rx={1.5} fill={EXTRA_FILL} stroke={ISSUE_STROKE} strokeWidth={1.5} />
          ))}

          {getPlayFraction && <Playhead active={!!playing} getFraction={getPlayFraction} plotWidth={W} height={H} />}
        </svg>
      </div>
    </div>
  );
}

const PITCH_H = 260;
const PITCH_PAD = 16;
const PLAYED_FILL = TIMELINE_TAKE_FILL;
const PARTIAL_STROKE = "rgba(255,160,60,1)";

/**
 * The pitched version: time runs left to right as before, but the vertical axis is pitch. The pattern's
 * notes are blue, what you played is amber, and problems are red — a wrong note sits at the pitch you
 * actually hit, a missed one is an outlined blue block with nothing under it, an extra is a red block.
 */
function PitchTimeline({ pattern, beats, grading, expected, playing, getPlayFraction }: Required<Pick<PatternTimelineProps, "expected">> & Omit<PatternTimelineProps, "expected">) {
  const { ref: widthRef, width: viewW } = useElementWidth(TIMELINE_WIDTH + LABEL_GUTTER);
  const W = Math.max(300, viewW - LABEL_GUTTER - RIGHT_PAD);
  const total = totalDurationMs(pattern);
  const shared = { t0: 0, total, events: [] as never[] };
  const xFor = (ms: number) => LABEL_GUTTER + (ms / total) * W;

  const midis = [...expected.flatMap((e) => e.midis), ...(grading?.beats.flatMap((b) => (b.played ?? []).map((p) => p.midi)) ?? []), ...(grading?.extraPresses.map((p) => p.midi) ?? [])];
  const lo = Math.min(...midis) - 1;
  const hi = Math.max(...midis) + 1;
  const plotH = PITCH_H - 2 * PITCH_PAD;
  const yFor = (midi: number) => PITCH_PAD + ((hi - midi) / (hi - lo)) * plotH;
  const blockH = Math.max(4, Math.min(12, plotH / (hi - lo + 1)));
  const octaveCs: number[] = [];
  for (let m = Math.ceil(lo / 12) * 12; m <= hi; m += 12) octaveCs.push(m);

  const dueRows = grading ? grading.beats.map((b) => ({ ms: b.beatMs, midis: b.expectedMidi ?? [], status: b.status, names: b.expected ?? [] })) : expected.map((e) => ({ ms: e.ms, midis: e.midis, status: null, names: e.midis.map(midiToName) }));

  return (
    <div className={styles.wrap}>
      <div className={styles.legend}>
        <span className={styles.legendItem}>
          <span className={styles.swatchRef} /> Pattern
        </span>
        {grading && (
          <>
            <span className={styles.legendItem}>
              <span className={styles.swatchTake} /> Your notes
            </span>
            <span className={styles.legendItem}>
              <span className={styles.swatchIssue} /> Missed / wrong / extra
            </span>
            <span className={styles.legendItem}>
              <span className={styles.swatchIssue} style={{ borderColor: PARTIAL_STROKE }} /> Partial chord
            </span>
          </>
        )}
        {grading && grading.skippedBeatMs.length > 0 && <span className={styles.legendItem}>Grey = lead-in before you started (not counted)</span>}
      </div>
      <div className={styles.svgWrap} ref={widthRef}>
        <svg viewBox={`0 0 ${LABEL_GUTTER + W + RIGHT_PAD} ${PITCH_H}`} width="100%" height={PITCH_H} style={{ display: "block" }}>
          <BarGrid beats={beats} reference={shared} height={PITCH_H} plotWidth={W} />

          {octaveCs.map((m) => (
            <g key={`c${m}`}>
              <line x1={LABEL_GUTTER} x2={LABEL_GUTTER + W} y1={yFor(m)} y2={yFor(m)} stroke="rgba(255,255,255,0.08)" strokeDasharray="3 4" />
              <text x={LABEL_GUTTER - 6} y={yFor(m) + 3} textAnchor="end" fontSize={9} fill="#6a6455">
                {midiToName(m)}
              </text>
            </g>
          ))}

          {grading?.skippedBeatMs.map((ms, i) => (
            <rect key={`skip${i}`} x={(xFor(ms) - 2).toFixed(1)} y={PITCH_PAD} width={4} height={plotH} fill="rgba(255,255,255,0.05)" />
          ))}

          {dueRows.map((r, i) =>
            r.midis.map((m, k) => {
              const bad = r.status === "missed" || r.status === "partial";
              return (
                <rect
                  key={`due${i}-${k}`}
                  x={(xFor(r.ms) - 5).toFixed(1)}
                  y={(yFor(m) - blockH / 2).toFixed(1)}
                  width={10}
                  height={blockH}
                  rx={1.5}
                  fill={TIMELINE_REFERENCE_FILL}
                  stroke={r.status === "missed" ? ISSUE_STROKE : r.status === "partial" ? PARTIAL_STROKE : "none"}
                  strokeWidth={bad ? 1.5 : 0}
                >
                  <title>{`due ${r.names[k] ?? midiToName(m)}${r.status ? ` — ${r.status}` : ""}`}</title>
                </rect>
              );
            })
          )}

          {grading?.beats.map((b, i) =>
            (b.played ?? []).map((p, k) => {
              const wrong = !(b.expectedMidi ?? []).includes(p.midi);
              return (
                <rect
                  key={`play${i}-${k}`}
                  x={(xFor(p.ms) - 2.5).toFixed(1)}
                  y={(yFor(p.midi) - blockH / 2).toFixed(1)}
                  width={5}
                  height={blockH}
                  rx={1.5}
                  fill={wrong ? EXTRA_FILL : PLAYED_FILL}
                  stroke={wrong ? ISSUE_STROKE : "none"}
                  strokeWidth={wrong ? 1.5 : 0}
                >
                  <title>{`${midiToName(p.midi)}${wrong ? " (wrong note)" : ""} — ${Math.round(p.ms - b.beatMs) >= 0 ? "+" : ""}${Math.round(p.ms - b.beatMs)}ms`}</title>
                </rect>
              );
            })
          )}
          {grading?.extraPresses.map((p, i) => (
            <rect key={`extra${i}`} x={(xFor(p.ms) - 3).toFixed(1)} y={(yFor(p.midi) - blockH / 2).toFixed(1)} width={6} height={blockH} rx={1.5} fill={EXTRA_FILL} stroke={ISSUE_STROKE} strokeWidth={1.5}>
              <title>{`extra ${midiToName(p.midi)}`}</title>
            </rect>
          ))}

          {getPlayFraction && <Playhead active={!!playing} getFraction={getPlayFraction} plotWidth={W} height={PITCH_H} />}
        </svg>
      </div>
    </div>
  );
}
