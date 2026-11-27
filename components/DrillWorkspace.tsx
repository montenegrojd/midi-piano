"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useRhythmRecorder } from "@/hooks/useRhythmRecorder";
import { useClickTrack } from "@/hooks/useClickTrack";
import { useMidiInput } from "@/hooks/useMidiInput";
import { usesSpeaker } from "@/lib/clickOutput";
import { useClickOutputSettings } from "@/hooks/useClickOutputSettings";
import { useMidiOutput } from "@/hooks/useMidiOutput";
import { usePlayback } from "@/hooks/usePlayback";
import { computeStats } from "@/lib/stats";
import { gradeDrill } from "@/lib/drillGrading";
import { describeDrill } from "@/lib/drillConfig";
import { prefersFlats, type Spelled } from "@/lib/noteSpelling";
import { beatIntervalMs, generateDrillEvents, generateDrillSteps } from "@/lib/drillPattern";
import type { GridBeat } from "@/lib/midiParser";
import type { Drill, NoteEvent, Take } from "@/lib/types";
import TakeCard from "./TakeCard";
import ClickOutputPanel from "./ClickOutputPanel";
import DrillTimingChart from "./DrillTimingChart";
import PatternTimeline from "./PatternTimeline";
import DrillComparisonReport from "./DrillComparisonReport";
import TakeStatsPanel from "./TakeStatsPanel";
import BeatIndicator from "./BeatIndicator";
import StaffView from "./StaffView";
import TargetDisplay from "./TargetDisplay";
import DeleteDrillButton from "./DeleteDrillButton";
import pieceStyles from "./PieceWorkspace.module.css";
import styles from "./DrillWorkspace.module.css";

const COUNT_IN_OPTIONS = [0, 1, 2, 4];
const COUNT_IN_KEY = "drillCountInBars";

export default function DrillWorkspace({ drill, takes, beats }: { drill: Drill; takes: Take[]; beats: GridBeat[] }) {
  const router = useRouter();
  const recorder = useRhythmRecorder();
  const output = useMidiOutput();
  const clickOutput = useClickOutputSettings();
  const clickTrack = useClickTrack({ settings: clickOutput.settings, send: output.send });
  const playback = usePlayback({ noteOn: recorder.noteOn, noteOff: recorder.noteOff, send: output.send });

  const [phase, setPhase] = useState<"idle" | "countIn" | "recording">("idle");
  const [clickStartPerfMs, setClickStartPerfMs] = useState<number | null>(null);
  const [pendingTake, setPendingTake] = useState<NoteEvent[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [deletingTakeId, setDeletingTakeId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [confirmingDeleteAll, setConfirmingDeleteAll] = useState(false);
  const [deletingAll, setDeletingAll] = useState(false);
  const [selectedTakeId, setSelectedTakeId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"practice" | "analysis">("practice");

  const [countInBars, setCountInBars] = useState(1);
  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(COUNT_IN_KEY));
      if (COUNT_IN_OPTIONS.includes(saved) && localStorage.getItem(COUNT_IN_KEY) !== null) setCountInBars(saved);
    } catch {
      // storage unavailable — default is fine
    }
  }, []);
  function chooseCountIn(bars: number) {
    setCountInBars(bars);
    try {
      localStorage.setItem(COUNT_IN_KEY, String(bars));
    } catch {
      // ignore
    }
  }

  const timeoutsRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const pitched = drill.kind !== "rhythm";
  const steps = useMemo(() => (pitched ? generateDrillSteps(drill) : []), [drill, pitched]);
  const targetSteps = useMemo(() => steps.map((st) => ({ ms: st.ms, names: st.notes.map((n) => n.name), bar: st.bar, beatInBar: st.beatInBar })), [steps]);
  // Spell what you play the way the drill spells it (E♭ in B♭ major, not D♯); other black keys follow the drill's key.
  const spellings = useMemo(() => {
    const map = new Map<number, Spelled>();
    steps.forEach((st) => st.notes.forEach((n) => map.set(n.midi, n)));
    return map;
  }, [steps]);
  const preferFlats = drill.melody ? prefersFlats(drill.melody.rootName) : false;
  const [targetIdx, setTargetIdx] = useState<number | null>(null);
  const targetNotes = targetIdx === null ? undefined : steps[targetIdx]?.notes;
  const countInMs = countInBars * drill.pattern.timeSignature.numerator * beatIntervalMs(drill.pattern);
  const audibleNotes = [...recorder.activeNotes].sort((a, b) => a - b);

  async function saveTake(events: NoteEvent[]) {
    setSaving(true);
    setSaveError(null);
    try {
      const stats = computeStats(events);
      const res = await fetch(`/api/drills/${drill.id}/takes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ events, stats }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Failed to save take.");
      }
      setPendingTake(null);
      router.refresh();
    } catch (err) {
      setPendingTake(events);
      setSaveError(err instanceof Error ? err.message : "Failed to save take.");
    } finally {
      setSaving(false);
    }
  }

  function handleStartDrill() {
    if (phase !== "idle" || playback.playing) return;
    setPendingTake(null);
    setSaveError(null);
    const handle = clickTrack.start(drill.pattern, countInBars);
    setPhase("countIn");
    setClickStartPerfMs(handle.countInEndPerfMs - countInMs);
    const now = performance.now();
    const t1 = setTimeout(() => {
      setPhase("recording");
      recorder.startRecording(handle.countInEndPerfMs);
    }, Math.max(0, handle.countInEndPerfMs - now));
    const t2 = setTimeout(() => {
      setPhase("idle");
      setClickStartPerfMs(null);
      const events = recorder.stopRecording();
      if (events.length > 0) saveTake(events);
    }, Math.max(0, handle.patternEndPerfMs - now));
    timeoutsRef.current = [t1, t2];
  }

  const HEAR_ID = "drill-pattern";
  function handleHearIt() {
    if (playback.playingId === HEAR_ID) playback.stop();
    else if (phase === "idle") playback.play(generateDrillEvents(drill), HEAR_ID);
  }

  function handleToggleDrill() {
    if (phase === "idle") handleStartDrill();
    else handleCancel();
  }

  function handleCancel() {
    timeoutsRef.current.forEach(clearTimeout);
    timeoutsRef.current = [];
    clickTrack.stop();
    recorder.discardRecording();
    setPhase("idle");
    setClickStartPerfMs(null);
  }

  const midi = useMidiInput({
    onNoteOn: recorder.noteOn,
    onNoteOff: recorder.noteOff,
    onSustain: () => {},
    onToggleRecording: handleToggleDrill, // A0 starts a drill, and cancels one in progress — same key that starts a recording on a piece
    onTogglePlayReference: () => {},
    interceptPlayReferenceKey: false, // a drill has no reference to play, so B0 stays a normal tap
  });

  async function handleDeleteTake(takeId: string) {
    setDeletingTakeId(takeId);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/drills/${drill.id}/takes/${takeId}`, { method: "DELETE" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Failed to delete take.");
      }
      if (selectedTakeId === takeId) setSelectedTakeId(null);
      router.refresh();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Failed to delete take.");
    } finally {
      setDeletingTakeId(null);
    }
  }

  async function handleDeleteAllTakes() {
    setDeletingAll(true);
    setDeleteError(null);
    try {
      playback.stop();
      const res = await fetch(`/api/drills/${drill.id}/takes`, { method: "DELETE" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Failed to delete takes.");
      }
      setSelectedTakeId(null);
      setConfirmingDeleteAll(false);
      router.refresh();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Failed to delete takes.");
    } finally {
      setDeletingAll(false);
    }
  }

  function handleSelectTake(takeId: string) {
    setSelectedTakeId((prev) => {
      const next = prev === takeId ? null : takeId;
      if (next !== null) setActiveTab("analysis");
      return next;
    });
  }

  const selectedTake = takes.find((t) => t.id === selectedTakeId) ?? null;

  const grading = useMemo(() => (selectedTake && selectedTake.events.length ? gradeDrill(drill, selectedTake.events) : null), [selectedTake, drill]);

  const takeMetrics = useMemo(() => {
    const map = new Map<string, { accuracyPct: number; driftPct: number; netDriftPct: number; pitchPct?: number }>();
    for (const t of takes) {
      if (t.events.length === 0) continue;
      const g = gradeDrill(drill, t.events);
      map.set(t.id, { accuracyPct: g.accuracyPct, driftPct: g.avgDeviationPct, netDriftPct: g.netDeviationPct, pitchPct: g.pitch && g.pitch.attempted ? g.pitch.pitchAccuracyPct : undefined });
    }
    return map;
  }, [takes, drill]);

  // Negative for the moment between pressing start and the first click (the piano-delay lead-in): treated as not started.
  const getElapsedSinceClickStart = () => {
    if (clickStartPerfMs === null) return null;
    const elapsed = performance.now() - clickStartPerfMs;
    return elapsed < 0 ? null : elapsed;
  };

  return (
    <div className={pieceStyles.page}>
      <div className={pieceStyles.sidebar}>
        <div className={pieceStyles.sidebarHeader}>
          <a href="/drills" className={pieceStyles.backLink}>
            ← All drills
          </a>
          <h1 className={pieceStyles.title}>{drill.name}</h1>
          <div className={pieceStyles.pieceActions}>
            <DeleteDrillButton drillId={drill.id} takeCount={takes.length} />
          </div>
        </div>

        <div className={pieceStyles.refInfoBar}>
          <div>
            {describeDrill(drill)}
          </div>
          <div className={midi.deviceName ? pieceStyles.statusLive : pieceStyles.status}>
            <span className={pieceStyles.statusDot} />
            {!midi.midiSupported ? "Web MIDI not supported in this browser" : midi.deviceName ? `Listening: ${midi.deviceName}` : "No MIDI device — using virtual keys"}
          </div>
        </div>

        <div className={styles.takesHeader}>
          <div className={pieceStyles.sidebarTitle} style={{ marginBottom: 0 }}>
            Takes ({takes.length})
          </div>
          {takes.length > 0 &&
            (confirmingDeleteAll ? (
              <span className={styles.deleteAllConfirm}>
                Delete all {takes.length}?
                <button className={styles.deleteAllYes} onClick={handleDeleteAllTakes} disabled={deletingAll}>
                  {deletingAll ? "…" : "Yes"}
                </button>
                <button className={styles.deleteAllNo} onClick={() => setConfirmingDeleteAll(false)} disabled={deletingAll}>
                  No
                </button>
              </span>
            ) : (
              <button className={styles.deleteAllBtn} onClick={() => setConfirmingDeleteAll(true)} disabled={phase !== "idle"}>
                delete all
              </button>
            ))}
        </div>
        {deleteError && <p style={{ color: "var(--danger)", fontSize: 12, marginBottom: 12 }}>{deleteError}</p>}
        {takes.length === 0 ? (
          <div className={pieceStyles.emptyNote}>No takes recorded yet — hit &quot;Start drill&quot; to capture your first one.</div>
        ) : (
          <div className={pieceStyles.takeList}>
            {[...takes]
              .sort((a, b) => b.recordedAt - a.recordedAt)
              .map((take) => (
                <TakeCard
                  key={take.id}
                  take={take}
                  onDelete={handleDeleteTake}
                  deleting={deletingTakeId === take.id}
                  selected={take.id === selectedTakeId}
                  onSelect={handleSelectTake}
                  onPlay={(t) => playback.play(t.events, t.id)}
                  onStopPlayback={playback.stop}
                  isPlaying={playback.playingId === take.id}
                  playDisabled={phase !== "idle"}
                  confirmDelete={false}
                  accuracyPct={takeMetrics.get(take.id)?.accuracyPct}
                  driftPct={takeMetrics.get(take.id)?.driftPct}
                  netDriftPct={takeMetrics.get(take.id)?.netDriftPct}
                  pitchPct={takeMetrics.get(take.id)?.pitchPct}
                  elapsedMs={playback.elapsedMs}
                  totalMs={playback.totalMs}
                />
              ))}
          </div>
        )}
      </div>

      <div className={pieceStyles.main}>
        <div className={pieceStyles.tabBar}>
          <button className={`${pieceStyles.tabButton} ${activeTab === "practice" ? pieceStyles.tabActive : ""}`} onClick={() => setActiveTab("practice")}>
            Practice
          </button>
          <button className={`${pieceStyles.tabButton} ${activeTab === "analysis" ? pieceStyles.tabActive : ""}`} onClick={() => setActiveTab("analysis")}>
            Analysis
          </button>
        </div>

        {activeTab === "practice" ? (
          <div className={pieceStyles.tabPanel}>
            {pitched ? (
              <div className={pieceStyles.pianoRow}>
                <div className={pieceStyles.keyboardCol}>
                  <TargetDisplay steps={targetSteps} active={phase !== "idle"} getElapsedMs={getElapsedSinceClickStart} countInMs={countInMs} beatIntervalMs={beatIntervalMs(drill.pattern)} onTargetChange={setTargetIdx} />
                  <div className={styles.controls} style={{ justifyContent: "center" }}>
                    {phase === "idle" ? (
                      <>
                        <button className={styles.startBtn} onClick={handleStartDrill}>
                          ▶ Start drill
                        </button>
                        <button className={styles.hearBtn} onClick={handleHearIt} disabled={playback.playing && playback.playingId !== HEAR_ID}>
                          {playback.playingId === HEAR_ID ? "■ Stop" : "♪ Hear it"}
                        </button>
                      </>
                    ) : (
                      <>
                        <span className={styles.phaseLabel}>{phase === "countIn" ? "Count-in…" : "Recording…"}</span>
                        <button className={styles.cancelBtn} onClick={handleCancel}>
                          Cancel
                        </button>
                      </>
                    )}
                  </div>
                </div>
                <StaffView activeNotes={audibleNotes} spellings={spellings} preferFlats={preferFlats} targetNotes={phase === "idle" ? (playback.playing ? undefined : steps[0]?.notes) : targetNotes} />
              </div>
            ) : (
              <>
            <BeatIndicator
              active={phase !== "idle"}
              getElapsedMs={getElapsedSinceClickStart}
              beatIntervalMs={beatIntervalMs(drill.pattern)}
              beatsPerBar={drill.pattern.timeSignature.numerator}
              countInBeats={countInBars * drill.pattern.timeSignature.numerator}
            />

            <div className={styles.controls}>
              {phase === "idle" ? (
                <button className={styles.startBtn} onClick={handleStartDrill}>
                  ▶ Start drill
                </button>
              ) : (
                <>
                  <span className={styles.phaseLabel}>{phase === "countIn" ? "Count-in…" : "Recording…"}</span>
                  <button className={styles.cancelBtn} onClick={handleCancel}>
                    Cancel
                  </button>
                </>
              )}
            </div>
              </>
            )}
            <div className={styles.hint}>{phase === "idle" ? "or press A0 on your piano" : "press A0 to cancel"}</div>
            <label className={styles.countIn}>
              Count-in
              <select value={countInBars} onChange={(e) => chooseCountIn(Number(e.target.value))} disabled={phase !== "idle"}>
                {COUNT_IN_OPTIONS.map((b) => (
                  <option key={b} value={b}>
                    {b === 0 ? "none" : `${b} bar${b === 1 ? "" : "s"} (${b * drill.pattern.timeSignature.numerator} beats · ${((b * drill.pattern.timeSignature.numerator * 60) / drill.pattern.bpm).toFixed(1)}s)`}
                  </option>
                ))}
              </select>
            </label>
            <ClickOutputPanel settings={clickOutput.settings} onChange={clickOutput.update} onTest={clickTrack.test} midiDeviceName={output.deviceName} midiSupported={midi.midiSupported} disabled={phase !== "idle" || playback.playing} />
            {usesSpeaker(clickOutput.settings) && !clickTrack.audioReady && <div className={styles.hint}>Click anywhere on this page once to enable the click sound (browsers block audio until you do).</div>}

            {saveError && (
              <div className={pieceStyles.saveErrorBar}>
                <span>{saveError}</span>
                <button onClick={() => pendingTake && saveTake(pendingTake)} disabled={saving}>
                  {saving ? "Retrying…" : "Retry"}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className={pieceStyles.tabPanel}>
            {selectedTake && <TakeStatsPanel kind="drill" take={selectedTake} accuracyPct={takeMetrics.get(selectedTake.id)?.accuracyPct} driftPct={takeMetrics.get(selectedTake.id)?.driftPct} netDriftPct={takeMetrics.get(selectedTake.id)?.netDriftPct} pitch={grading?.pitch} />}
            <PatternTimeline
              pattern={drill.pattern}
              beats={beats}
              grading={grading}
              expected={pitched ? steps.map((st) => ({ ms: st.ms, midis: st.notes.map((n) => n.midi) })) : undefined}
              playing={playback.playingId === selectedTake?.id}
              getPlayFraction={playback.getFraction}
            />
            <DrillTimingChart pattern={drill.pattern} beats={beats} grading={grading} playing={playback.playingId === selectedTake?.id} getPlayFraction={playback.getFraction} />
            <DrillComparisonReport result={grading} />
          </div>
        )}
      </div>
    </div>
  );
}
