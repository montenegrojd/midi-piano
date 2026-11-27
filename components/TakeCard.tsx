"use client";

import { useState, type MouseEvent } from "react";
import { formatNetDrift } from "@/lib/format";
import type { Take } from "@/lib/types";
import PlaybackProgress from "./PlaybackProgress";
import styles from "./TakeCard.module.css";

export interface Steadiness {
  pacePct: number;
  wobblePct: number | null;
  pauseCount: number;
  pauseMs: number;
}

interface TakeCardProps {
  take: Take;
  onDelete: (takeId: string) => void;
  deleting?: boolean;
  selected?: boolean;
  onSelect: (takeId: string) => void;
  onPlay: (take: Take) => void;
  onStopPlayback: () => void;
  isPlaying?: boolean;
  playDisabled?: boolean;
  accuracyPct?: number;
  confirmDelete?: boolean; // ask "Delete? Yes/No" first (default). Drills turn this off.
  netDriftPct?: number; // signed drift: positive = behind the reference (dragging), negative = ahead (rushing)
  driftPct?: number; // average timing drift, % of the piece (drills: % of one tap interval)
  pitchPct?: number; // scale/arpeggio drills: share of attempted steps with the right note(s)
  steadiness?: Steadiness; // pieces: replaces the drift cells, since drift is measured against the reference's tempo and the goal is a steady pace of your own
  elapsedMs: number;
  totalMs: number;
}

export default function TakeCard({
  take,
  onDelete,
  deleting,
  selected,
  onSelect,
  onPlay,
  onStopPlayback,
  isPlaying,
  playDisabled,
  accuracyPct,
  confirmDelete = true,
  driftPct,
  netDriftPct,
  pitchPct,
  steadiness,
  elapsedMs,
  totalMs,
}: TakeCardProps) {
  const [confirming, setConfirming] = useState(false);

  function stopBubble(e: MouseEvent) {
    e.stopPropagation();
  }

  return (
    <div className={`${styles.card} ${selected ? styles.selected : ""}`} onClick={() => onSelect(take.id)}>
      <div className={styles.header}>
        <span className={styles.dateHeading}>{new Date(take.recordedAt).toLocaleString()}</span>
        <div className={styles.headerRight} onClick={stopBubble}>
          <button
            className={`${styles.playBtn} ${isPlaying ? styles.playing : ""}`}
            onClick={() => (isPlaying ? onStopPlayback() : onPlay(take))}
            disabled={!isPlaying && playDisabled}
          >
            {isPlaying ? "■ stop" : "▶ play"}
          </button>
          {confirming ? (
            <span className={styles.confirmRow}>
              Delete?
              <button className={styles.confirmYes} onClick={() => onDelete(take.id)} disabled={deleting}>
                {deleting ? "…" : "Yes"}
              </button>
              <button className={styles.confirmNo} onClick={() => setConfirming(false)} disabled={deleting}>
                No
              </button>
            </span>
          ) : (
            <button className={styles.deleteBtn} onClick={() => (confirmDelete ? setConfirming(true) : onDelete(take.id))} disabled={!confirmDelete && deleting}>
              delete
            </button>
          )}
        </div>
      </div>
      {isPlaying && <PlaybackProgress elapsedMs={elapsedMs} totalMs={totalMs} />}
      {steadiness ? (
        <div className={`${styles.statsGrid} ${styles.statsGridWide}`}>
          <div className={styles.statCell}>
            <div className={styles.val}>{accuracyPct !== undefined ? `${accuracyPct}%` : "—"}</div>
            <div className={styles.lbl}>Accuracy</div>
          </div>
          <div className={styles.statCell}>
            <div className={styles.val}>{Math.round(steadiness.pacePct)}%</div>
            <div className={styles.lbl}>Of ref. tempo</div>
          </div>
          <div className={styles.statCell}>
            <div className={styles.val}>{steadiness.wobblePct === null ? "—" : `±${steadiness.wobblePct.toFixed(0)}%`}</div>
            <div className={styles.lbl}>Tempo wobble</div>
          </div>
          <div className={styles.statCell}>
            <div className={styles.val}>{steadiness.pauseCount === 0 ? "none" : `${steadiness.pauseCount} · ${(steadiness.pauseMs / 1000).toFixed(1)}s`}</div>
            <div className={styles.lbl}>Pauses</div>
          </div>
        </div>
      ) : (
        <div className={`${styles.statsGrid} ${pitchPct !== undefined ? styles.statsGridWide : ""}`}>
          <div className={styles.statCell}>
            <div className={styles.val}>{accuracyPct !== undefined ? `${accuracyPct}%` : "—"}</div>
            <div className={styles.lbl}>Accuracy</div>
          </div>
          {pitchPct !== undefined && (
            <div className={styles.statCell}>
              <div className={styles.val}>{pitchPct}%</div>
              <div className={styles.lbl}>Right notes</div>
            </div>
          )}
          <div className={styles.statCell}>
            <div className={styles.val}>{driftPct !== undefined ? `${driftPct.toFixed(1)}%` : "—"}</div>
            <div className={styles.lbl}>Avg timing drift</div>
          </div>
          <div className={styles.statCell}>
            <div className={styles.val}>{formatNetDrift(netDriftPct)}</div>
            <div className={styles.lbl}>Net rush / drag</div>
          </div>
        </div>
      )}
    </div>
  );
}
