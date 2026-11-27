import { TIMELINE_LABEL_GUTTER as LABEL_GUTTER } from "@/lib/constants";
import type { GridBeat } from "@/lib/midiParser";
import type { NormalizedEvents } from "@/lib/timelineUtils";
import styles from "./BarGrid.module.css";

interface BarGridProps {
  beats: GridBeat[] | undefined;
  reference: NormalizedEvents; // the reference's normalization, so lines land on the same x axis as its notes
  height: number;
  plotWidth: number; // width of the plot area (chart width minus the label gutter)
  showLabels?: boolean;
  onBarClick?: (barNumber: number) => void; // makes each bar number a button (e.g. "play from this bar")
  barClickTitle?: (barNumber: number) => string;
}

/**
 * Bar lines (full height, numbered) and beat ticks (bottom edge) for the reference's time
 * signature. Bars are numbered from the first downbeat the selected notes reach, and labels thin
 * out on long pieces. Returns null when there's no grid, so charts can render it unconditionally.
 */
export default function BarGrid({ beats, reference, height, plotWidth: W, showLabels = true, onBarClick, barClickTitle }: BarGridProps) {
  if (!beats || beats.length === 0) return null;

  const inRange = beats.filter((b) => b.ms >= reference.t0 - 0.5 && b.ms <= reference.t0 + reference.total + 0.5);
  if (inRange.length === 0) return null;
  const firstBar = inRange.find((b) => b.beatInBar === 1)?.bar ?? 1;
  const barCount = inRange.filter((b) => b.beatInBar === 1).length;
  const labelEvery = barCount > 60 ? 4 : barCount > 30 ? 2 : 1;

  const xOf = (ms: number) => LABEL_GUTTER + ((ms - reference.t0) / reference.total) * W;
  const downbeats = inRange.filter((b) => b.beatInBar === 1).map((b) => ({ x: xOf(b.ms), n: b.bar - firstBar + 1 }));
  const showNumber = (n: number) => n === 1 || n % labelEvery === 0;
  const BOX_H = 14;

  return (
    <g>
      {inRange.map((b, i) => {
        const x = xOf(b.ms);
        if (b.beatInBar !== 1) {
          return <line key={i} x1={x} y1={height - 7} x2={x} y2={height} stroke="rgba(255,255,255,0.28)" strokeWidth={1} />;
        }
        const n = b.bar - firstBar + 1;
        return (
          <g key={i}>
            <line x1={x} y1={0} x2={x} y2={height} stroke="rgba(255,255,255,0.16)" strokeWidth={1} />
            {showLabels && !onBarClick && showNumber(n) && (
              <text x={x + 3} y={9} fontSize={9} fill="#8a7f66">
                {n}
              </text>
            )}
          </g>
        );
      })}
      {/* Clickable bars: each bar's whole header box is the button, with its number centred. Every bar is clickable even where
          long pieces thin the printed numbers; a box's border shows on hover. */}
      {showLabels &&
        onBarClick &&
        downbeats.map((d, i) => {
          const right = i + 1 < downbeats.length ? downbeats[i + 1].x : LABEL_GUTTER + W;
          const w = Math.max(2, right - d.x - 1);
          const title = barClickTitle?.(d.n) ?? `Bar ${d.n}`;
          return (
            <g
              key={d.n}
              className={styles.bar}
              role="button"
              tabIndex={0}
              aria-label={title}
              onClick={() => onBarClick(d.n)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onBarClick(d.n);
                }
              }}
            >
              <title>{title}</title>
              <rect className={styles.box} x={d.x + 0.5} y={0.5} width={w} height={BOX_H} />
              {showNumber(d.n) && (
                <text className={styles.number} x={d.x + 0.5 + w / 2} y={10.5} fontSize={9} textAnchor="middle">
                  {d.n}
                </text>
              )}
            </g>
          );
        })}
    </g>
  );
}
