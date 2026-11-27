"use client";

import { TIMELINE_WIDTH, TIMELINE_LABEL_GUTTER as LABEL_GUTTER, TIMING_DEVIATION_FILL } from "@/lib/constants";
import { totalDurationMs } from "@/lib/drillPattern";
import type { DrillGradingResult } from "@/lib/drillGrading";
import { formatNetDrift } from "@/lib/format";
import type { GridBeat } from "@/lib/midiParser";
import type { DrillPattern } from "@/lib/types";
import { useElementWidth } from "@/hooks/useElementWidth";
import BarGrid from "./BarGrid";
import Playhead from "./Playhead";
import styles from "./TimingDeviationChart.module.css";

interface DrillTimingChartProps {
  pattern: DrillPattern;
  beats: GridBeat[];
  grading: DrillGradingResult | null;
  playing?: boolean;
  getPlayFraction?: () => number | null;
}

const H = 120;
const RIGHT_PAD = 10;
const HALF = H / 2;
const TICK_WIDTH = 4;

/**
 * The drill counterpart of TimingDeviationChart: one bar per step you played, showing how far it landed
 * from the click. Above the centre line = early (ahead, rushing), below = late (behind, dragging).
 * Bar height is the miss as a share of that step's own interval, the same unit as the "avg timing drift"
 * stat, so a sixteenth that's 30 ms off reads as larger than a quarter that's 30 ms off.
 */
export default function DrillTimingChart({ pattern, beats, grading, playing, getPlayFraction }: DrillTimingChartProps) {
  const { ref: widthRef, width: viewW } = useElementWidth(TIMELINE_WIDTH + LABEL_GUTTER);
  const W = Math.max(300, viewW - LABEL_GUTTER - RIGHT_PAD);

  if (!grading) {
    return <div className={styles.empty}>Select a take above to see whether you were ahead of or behind the click, step by step.</div>;
  }
  const points = grading.beats.filter((b) => (b.status === "hit" || b.status === "partial") && b.deviationMs !== null).map((b) => ({ ms: b.beatMs, dev: b.deviationMs! / b.intervalMs }));
  if (points.length === 0) {
    return <div className={styles.empty}>No steps were played, so there&apos;s no timing to show.</div>;
  }

  const total = totalDurationMs(pattern);
  const shared = { t0: 0, total, events: [] as never[] };
  const maxAbs = Math.max(0.01, ...points.map((p) => Math.abs(p.dev)));
  const maxPct = (maxAbs * 100).toFixed(maxAbs >= 0.1 ? 0 : 1); // whole numbers once it's big, so the label fits the gutter
  const xFor = (ms: number) => LABEL_GUTTER + (ms / total) * W;

  return (
    <div className={styles.wrap}>
      <div className={styles.title}>
        Timing vs. the click{" "}
        <span className={styles.hint}>
          — above the line = early (ahead), below = late (behind) · overall {formatNetDrift(grading.netDeviationPct)}
        </span>
      </div>
      <div className={styles.svgWrap} ref={widthRef}>
        <svg viewBox={`0 0 ${LABEL_GUTTER + W + RIGHT_PAD} ${H}`} width="100%" height={H} style={{ display: "block" }}>
          <BarGrid beats={beats} reference={shared} height={H} plotWidth={W} showLabels={false} />
          <line x1={LABEL_GUTTER} y1={HALF} x2={LABEL_GUTTER + W} y2={HALF} stroke="rgba(255,255,255,0.15)" strokeWidth={1} />
          <text x={LABEL_GUTTER - 6} y={10} textAnchor="end" fontSize={9} fill="#6a6455">
            ahead {maxPct}%
          </text>
          <text x={LABEL_GUTTER - 6} y={HALF + 3} textAnchor="end" fontSize={9} fill="#6a6455">
            on time
          </text>
          <text x={LABEL_GUTTER - 6} y={H - 4} textAnchor="end" fontSize={9} fill="#6a6455">
            behind {maxPct}%
          </text>
          {points.map((p, i) => {
            const barH = Math.max(1, (Math.abs(p.dev) / maxAbs) * HALF);
            const y = p.dev >= 0 ? HALF : HALF - barH;
            return <rect key={i} x={(xFor(p.ms) - TICK_WIDTH / 2).toFixed(1)} y={y.toFixed(1)} width={TICK_WIDTH} height={barH.toFixed(1)} fill={TIMING_DEVIATION_FILL} />;
          })}
          {getPlayFraction && <Playhead active={!!playing} getFraction={getPlayFraction} plotWidth={W} height={H} />}
        </svg>
      </div>
    </div>
  );
}
