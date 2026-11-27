import type { DrillGradingResult } from "@/lib/drillGrading";
import styles from "./ComparisonReport.module.css";

const WRONG_LIST_CAP = 20;
const WRONG_COLOR = "rgba(255,120,120,0.95)";

interface DrillComparisonReportProps {
  result: DrillGradingResult | null;
}

/**
 * Accuracy report for a drill take — the analog of ComparisonReport, reusing its visual style.
 * Rhythm drills grade timing only (hit/missed/extra); scale and arpeggio drills add right-note
 * and wrong-note breakdowns on top.
 */
export default function DrillComparisonReport({ result }: DrillComparisonReportProps) {
  if (!result) {
    return <div className={styles.empty}>Select a take to see its accuracy report here.</div>;
  }

  const pitch = result.pitch;
  const total = result.beats.length;
  return (
    <div className={styles.wrap}>
      <div className={styles.title}>{pitch ? "Rhythm & pitch accuracy" : "Rhythm accuracy"}</div>
      <div className={styles.statsGrid} style={pitch ? { gridTemplateColumns: "repeat(5, 1fr)" } : undefined}>
        <div className={styles.statCell}>
          <div className={styles.val}>{result.accuracyPct}%</div>
          <div className={styles.lbl}>Accuracy</div>
        </div>
        {pitch && (
          <>
            <div className={styles.statCell}>
              <div className={styles.val}>{pitch.attempted ? `${pitch.pitchAccuracyPct}%` : "—"}</div>
              <div className={styles.lbl}>Right notes</div>
            </div>
            <div className={styles.statCell}>
              <div className={styles.val}>{pitch.attempted ? `${pitch.timingAccuracyPct}%` : "—"}</div>
              <div className={styles.lbl}>Timing</div>
            </div>
          </>
        )}
        <div className={styles.statCell}>
          <div className={styles.val}>
            {result.hits}/{total}
          </div>
          <div className={styles.lbl}>Hit</div>
        </div>
        {pitch && (
          <>
            <div className={styles.statCell}>
              <div className={styles.val}>{result.partial}</div>
              <div className={styles.lbl}>Partial chord</div>
            </div>
            <div className={styles.statCell}>
              <div className={styles.val}>{pitch.wrongNotes.length}</div>
              <div className={styles.lbl}>Wrong note</div>
            </div>
          </>
        )}
        <div className={styles.statCell}>
          <div className={styles.val}>{result.missed}</div>
          <div className={styles.lbl}>Missed</div>
        </div>
        <div className={styles.statCell}>
          <div className={styles.val}>{result.extra}</div>
          <div className={styles.lbl}>Extra</div>
        </div>
        <div className={styles.statCell}>
          <div className={styles.val}>{Math.round(result.avgDeviationMs)}ms</div>
          <div className={styles.lbl}>Avg drift</div>
        </div>
        <div className={styles.statCell}>
          <div className={styles.val}>{result.avgDeviationPct}%</div>
          <div className={styles.lbl}>Drift (% of tap)</div>
        </div>
      </div>
      {pitch && pitch.wrongNotes.length === 0 && result.missed === 0 && result.extra === 0 && <div className={styles.clean}>Every note was the right one.</div>}
      {pitch && pitch.wrongNotes.length > 0 && (
        <div className={styles.rows}>
          {pitch.wrongNotes.slice(0, WRONG_LIST_CAP).map((w, i) => (
            <div className={styles.row} key={i} style={{ color: WRONG_COLOR }}>
              <span className={styles.rowType}>
                bar {w.bar}·{w.beatInBar}
              </span>
              <span className={styles.rowExpected}>expected: {w.expected.join(" ")}</span>
              <span>
                played: {w.played.join(" ")} ({w.deviationMs >= 0 ? "+" : ""}
                {Math.round(w.deviationMs)}ms)
              </span>
            </div>
          ))}
          {pitch.wrongNotes.length > WRONG_LIST_CAP && <div className={styles.row}>…and {pitch.wrongNotes.length - WRONG_LIST_CAP} more</div>}
        </div>
      )}
      {pitch && pitch.weakNotes.length > 0 && (
        <div className={styles.clean} style={{ textAlign: "left" }}>
          Most missed or wrong:{" "}
          {pitch.weakNotes
            .slice(0, 5)
            .map((n) => `${n.name} ×${n.count}`)
            .join(" · ")}
        </div>
      )}
      {result.skippedBeatMs.length > 0 && (
        <div className={styles.clean}>
          Graded from beat {result.skippedBeatMs.length + 1} — the {result.skippedBeatMs.length} beat{result.skippedBeatMs.length === 1 ? "" : "s"} before you started playing aren&apos;t counted.
        </div>
      )}
    </div>
  );
}
