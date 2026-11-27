import { useCallback, useEffect, useRef, useState } from "react";
import { scheduleClickBlip } from "@/lib/clickAudio";
import { clickMessages, midiClickQueue, TEST_CLICKS, usesMidi, usesSpeaker, type ClickOutputSettings } from "@/lib/clickOutput";
import { beatIntervalMs, clickTimes, totalDurationMs } from "@/lib/drillPattern";
import type { DrillPattern } from "@/lib/types";

const MIDI_LOOKAHEAD_MS = 120; // how far ahead clicks are handed to the browser. Short, because a sent message can't be recalled by stop()
const MIDI_POLL_MS = 25;

export interface ClickTrackOptions {
  settings: ClickOutputSettings;
  send: (bytes: number[], timestamp?: number) => void; // MIDI out; the timestamp is in performance.now() space
}

export interface ClickTrackHandle {
  countInEndPerfMs: number; // performance.now()-space — pass straight into recorder.startRecording(t0)
  patternEndPerfMs: number; // drives the auto-stop timer
  stop: () => void; // cancels every scheduled click still ahead — used to cancel a drill in progress
}

/**
 * A metronome click, audible with no MIDI output device connected (the app has no other Web Audio
 * usage — everything else is either real MIDI-out or silent). Since a drill's total duration is
 * known upfront, every click is scheduled synchronously at start via the AudioContext's own clock,
 * not an incremental lookahead loop (that pattern is for unbounded playback).
 *
 * The tricky part is that AudioContext.currentTime and performance.now() are different clocks —
 * the anchor pair captured right after ctx.resume() resolves lets every scheduled click convert
 * cleanly into performance.now()-space, which is what the recorder and grading are built on.
 */
export function useClickTrack({ settings, send }: ClickTrackOptions) {
  const [playing, setPlaying] = useState(false);
  const [audioReady, setAudioReady] = useState(false);
  const ctxRef = useRef<AudioContext | null>(null);
  const nodesRef = useRef<{ osc: OscillatorNode; gain: GainNode }[]>([]);
  const midiTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cfgRef = useRef({ settings, send });
  cfgRef.current = { settings, send };

  // One shared context. Browsers keep it suspended until a real click/key on the page, and a MIDI key
  // press doesn't count — so it's created early and resumed on the first gesture, letting a later
  // start from the piano (A0) still produce sound.
  const ensureContext = useCallback((): AudioContext => {
    if (ctxRef.current && ctxRef.current.state !== "closed") return ctxRef.current;
    const AudioContextCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioContextCtor();
    ctx.onstatechange = () => setAudioReady(ctx.state === "running");
    setAudioReady(ctx.state === "running");
    ctxRef.current = ctx;
    return ctx;
  }, []);

  useEffect(() => {
    try {
      ensureContext();
    } catch {
      return;
    }
    const resume = () => {
      const ctx = ensureContext();
      if (ctx.state === "suspended") ctx.resume();
    };
    window.addEventListener("pointerdown", resume);
    window.addEventListener("keydown", resume);
    return () => {
      window.removeEventListener("pointerdown", resume);
      window.removeEventListener("keydown", resume);
      const ctx = ctxRef.current;
      ctxRef.current = null;
      if (ctx && ctx.state !== "closed") ctx.close();
    };
  }, [ensureContext]);

  const stop = useCallback(() => {
    nodesRef.current.forEach(({ osc, gain }) => {
      try {
        gain.gain.cancelScheduledValues(0);
        osc.stop();
      } catch {
        // already stopped/ended — fine to ignore
      }
    });
    nodesRef.current = [];
    if (midiTimerRef.current !== null) {
      clearInterval(midiTimerRef.current);
      midiTimerRef.current = null;
      // Anything already handed to the browser still sounds, but release both click notes now so none is left held.
      const { settings: s, send: out } = cfgRef.current;
      out(clickMessages(s, false).off);
      out(clickMessages(s, true).off);
    }
    setPlaying(false);
  }, []);

  /**
   * Plays `clicks` (ms offsets from now) through whichever outputs the settings ask for, and returns the
   * clock anchors. The speaker path schedules everything up front on the AudioContext clock; the MIDI path
   * feeds a short lookahead window to the browser with timestamps, so timing is the browser's, not a timer's.
   */
  const schedule = useCallback(
    (clicks: { ms: number; accent: boolean }[]) => {
      stop();
      const cfg = cfgRef.current.settings;
      const ctx = ensureContext();
      if (ctx.state === "suspended") ctx.resume();

      // Clicks go out latencyMs early to land on the beat, so the whole schedule starts that much later: the very first
      // click can then be early too. The anchors below are the schedule's time zero, which everything else measures from.
      const leadMs = usesMidi(cfg) ? cfg.latencyMs : 0;
      const anchorPerfMs = performance.now() + leadMs;
      const anchorCtxSec = ctx.currentTime + leadMs / 1000;

      if (usesSpeaker(cfg)) {
        // A short percussive blip per click time; accent on bar downbeats.
        const nodes: { osc: OscillatorNode; gain: GainNode }[] = [];
        for (const click of clicks) {
          const startSec = anchorCtxSec + click.ms / 1000;
          nodes.push(scheduleClickBlip(ctx, startSec, click.accent));
        }
        nodesRef.current = nodes;
      }

      if (usesMidi(cfg)) {
        const queue = midiClickQueue(clicks, anchorPerfMs, cfg.latencyMs);
        let next = 0;
        const pump = () => {
          const horizon = performance.now() + MIDI_LOOKAHEAD_MS;
          while (next < queue.length && queue[next].sendAt <= horizon) {
            const { on, off } = clickMessages(cfg, queue[next].accent);
            cfgRef.current.send(on, queue[next].sendAt);
            cfgRef.current.send(off, queue[next].sendAt + cfg.lengthMs);
            next++;
          }
          if (next >= queue.length && midiTimerRef.current !== null) {
            clearInterval(midiTimerRef.current);
            midiTimerRef.current = null;
          }
        };
        midiTimerRef.current = setInterval(pump, MIDI_POLL_MS);
        pump();
      }

      setPlaying(true);
      return { anchorPerfMs, anchorCtxSec };
    },
    [stop, ensureContext]
  );

  const start = useCallback(
    (pattern: DrillPattern, countInBars: number): ClickTrackHandle => {
      const { anchorPerfMs, anchorCtxSec } = schedule(clickTimes(pattern, countInBars));
      const perfMs = (audioSec: number) => anchorPerfMs + (audioSec - anchorCtxSec) * 1000;
      const countInMs = countInBars * pattern.timeSignature.numerator * beatIntervalMs(pattern);
      return {
        countInEndPerfMs: perfMs(anchorCtxSec + countInMs / 1000),
        patternEndPerfMs: perfMs(anchorCtxSec + (countInMs + totalDurationMs(pattern)) / 1000),
        stop,
      };
    },
    [schedule, stop]
  );

  /** One test bar (an accent and three clicks) through the current settings, for the settings panel. */
  const test = useCallback(() => {
    schedule(TEST_CLICKS);
  }, [schedule]);

  return { start, stop, test, playing, audioReady };
}
