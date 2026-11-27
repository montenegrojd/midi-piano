import { useCallback, useEffect, useRef, useState } from "react";
import { scheduleClickBlip } from "@/lib/clickAudio";
import { clickMessages, usesMidi, usesSpeaker, type ClickOutputSettings } from "@/lib/clickOutput";
import { beatOfClick } from "@/lib/metronome";

const LOOKAHEAD_MS = 120; // how far ahead clicks are handed to the audio clock / the browser's MIDI queue
const POLL_MS = 25;
const START_DELAY_MS = 40; // from pressing Start to the first click, so it's never scheduled in the past

export interface MetronomeOptions {
  bpm: number;
  beats: number;
  settings: ClickOutputSettings;
  send: (bytes: number[], timestamp?: number) => void; // MIDI out; the timestamp is in performance.now() space
}

interface Scheduled {
  grid: number; // when the click is due to be heard (performance.now() space)
  beat: number;
}

/**
 * An open-ended metronome. Unlike a drill's click track (a fixed list known up front) this schedules a short
 * window at a time, so the tempo can change while it runs: each click's time is the previous one plus the
 * interval at that moment. Outputs follow the shared click settings: speaker via the AudioContext clock,
 * piano via timestamped MIDI messages sent early by the piano's own delay.
 */
export function useMetronome(options: MetronomeOptions) {
  const [running, setRunning] = useState(false);
  const [audioReady, setAudioReady] = useState(false);
  const ctxRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const nodesRef = useRef<{ osc: OscillatorNode; gain: GainNode }[]>([]);
  const historyRef = useRef<Scheduled[]>([]);
  const cfgRef = useRef(options);
  cfgRef.current = options;

  const stop = useCallback(() => {
    if (timerRef.current !== null) {
      clearInterval(timerRef.current);
      timerRef.current = null;
      const { settings, send } = cfgRef.current;
      if (usesMidi(settings)) {
        send(clickMessages(settings, false).off);
        send(clickMessages(settings, true).off);
      }
    }
    nodesRef.current.forEach(({ osc, gain }) => {
      try {
        gain.gain.cancelScheduledValues(0);
        osc.stop();
      } catch {
        // already ended
      }
    });
    nodesRef.current = [];
    historyRef.current = [];
    setRunning(false);
  }, []);

  // One shared context. Browsers keep it suspended until a real click/key on the page, and a MIDI key press
  // doesn't count, so it's created early and resumed on the first gesture, letting a start from the piano still sound.
  const ensureContext = useCallback((): AudioContext => {
    if (ctxRef.current && ctxRef.current.state !== "closed") return ctxRef.current;
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctor();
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
    };
  }, [ensureContext]);

  const start = useCallback(() => {
    stop();
    const ctx = ensureContext();
    if (ctx.state === "suspended") ctx.resume();

    const anchorPerf = performance.now();
    const anchorCtx = ctx.currentTime;
    const lead = usesMidi(cfgRef.current.settings) ? cfgRef.current.settings.latencyMs : 0;
    let nextGrid = anchorPerf + START_DELAY_MS + lead;
    let clickIndex = 0;

    const pump = () => {
      const { settings, send, bpm, beats } = cfgRef.current;
      const early = usesMidi(settings) ? settings.latencyMs : 0;
      const horizon = performance.now() + LOOKAHEAD_MS;
      while (nextGrid - early <= horizon) {
        const { beat, accent } = beatOfClick(clickIndex, beats);
        if (usesSpeaker(settings)) {
          nodesRef.current.push(scheduleClickBlip(ctx, Math.max(ctx.currentTime, anchorCtx + (nextGrid - anchorPerf) / 1000), accent));
          if (nodesRef.current.length > 32) nodesRef.current.splice(0, nodesRef.current.length - 32); // long finished; don't grow forever
        }
        if (usesMidi(settings)) {
          const { on, off } = clickMessages(settings, accent);
          send(on, nextGrid - early);
          send(off, nextGrid - early + settings.lengthMs);
        }
        historyRef.current.push({ grid: nextGrid, beat });
        if (historyRef.current.length > 16) historyRef.current.shift();
        nextGrid += 60000 / bpm;
        clickIndex++;
      }
    };
    timerRef.current = setInterval(pump, POLL_MS);
    pump();
    setRunning(true);
  }, [stop, ensureContext]);

  /** The beat (0-based) currently sounding, or null before the first click / when stopped. For the visual indicator. */
  const getActiveBeat = useCallback((): number | null => {
    const now = performance.now();
    const h = historyRef.current;
    for (let i = h.length - 1; i >= 0; i--) if (h[i].grid <= now) return h[i].beat;
    return null;
  }, []);

  useEffect(
    () => () => {
      stop();
      const ctx = ctxRef.current;
      ctxRef.current = null;
      if (ctx && ctx.state !== "closed") ctx.close();
    },
    [stop]
  );

  return { running, audioReady, start, stop, getActiveBeat };
}
