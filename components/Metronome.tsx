"use client";

import { useEffect, useState } from "react";
import { useMidiInput } from "@/hooks/useMidiInput";
import { usesSpeaker } from "@/lib/clickOutput";
import { useClickOutputSettings } from "@/hooks/useClickOutputSettings";
import { useMetronome } from "@/hooks/useMetronome";
import { useMidiOutput } from "@/hooks/useMidiOutput";
import { BEAT_OPTIONS, BPM_MAX, BPM_MIN, clampBpm, DEFAULT_METRONOME, parseMetronome, type MetronomeSettings } from "@/lib/metronome";
import ClickOutputPanel from "./ClickOutputPanel";
import styles from "./Metronome.module.css";

const KEY = "metronome";

/** A free-standing metronome: tempo, beats per bar, Start/Stop. Sound goes where the drills' click does (speaker or piano). */
export default function Metronome({ initial }: { initial?: Partial<MetronomeSettings> }) {
  const [settings, setSettings] = useState<MetronomeSettings>(DEFAULT_METRONOME);
  const [bpmText, setBpmText] = useState(String(DEFAULT_METRONOME.bpm)); // what's typed, which may be mid-edit
  const output = useMidiOutput();
  const clickOutput = useClickOutputSettings();
  const metronome = useMetronome({ bpm: settings.bpm, beats: settings.beats, settings: clickOutput.settings, send: output.send });
  // A0, the piano's lowest key, starts and stops it (the same key that starts a drill). Every other key is ignored here.
  useMidiInput({
    onNoteOn: () => {},
    onNoteOff: () => {},
    onSustain: () => {},
    onToggleRecording: () => (metronome.running ? metronome.stop() : metronome.start()),
    onTogglePlayReference: () => {},
    interceptPlayReferenceKey: false,
  });
  const [activeBeat, setActiveBeat] = useState<number | null>(null);

  // Saved settings, with anything the page was opened with (a piece's "Open in metronome" link) laid over them.
  useEffect(() => {
    let loaded = DEFAULT_METRONOME;
    try {
      const saved = localStorage.getItem(KEY);
      if (saved) loaded = parseMetronome(JSON.parse(saved));
    } catch {
      // storage unavailable or corrupt — defaults are fine
    }
    const next = parseMetronome({ ...loaded, ...initial });
    setSettings(next);
    setBpmText(String(next.bpm));
    if (initial && Object.keys(initial).length > 0) {
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- applied once on load
  }, []);

  function change(patch: Partial<MetronomeSettings>) {
    const next = parseMetronome({ ...settings, ...patch });
    setSettings(next);
    if (patch.bpm !== undefined) setBpmText(String(next.bpm));
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  function typeBpm(text: string) {
    setBpmText(text);
    const n = Number(text);
    if (text.trim() !== "" && Number.isFinite(n) && n >= BPM_MIN && n <= BPM_MAX) change({ bpm: n }); // applies live while it's a valid tempo
  }

  useEffect(() => {
    if (!metronome.running) {
      setActiveBeat(null);
      return;
    }
    let raf = 0;
    const tick = () => {
      setActiveBeat(metronome.getActiveBeat());
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [metronome.running, metronome.getActiveBeat]);

  return (
    <div className={styles.metronome}>
      <div className={styles.controls}>
        <div className={styles.group}>
          <span className={styles.label}>BPM</span>
          <div className={styles.bpmRow}>
            <button type="button" className={styles.step} onClick={() => change({ bpm: clampBpm(settings.bpm - 1) })} aria-label="Slower">
              −
            </button>
            <input
              className={styles.bpmInput}
              type="number"
              inputMode="numeric"
              min={BPM_MIN}
              max={BPM_MAX}
              value={bpmText}
              onChange={(e) => typeBpm(e.target.value)}
              onBlur={() => setBpmText(String(settings.bpm))}
              aria-label="Beats per minute"
            />
            <button type="button" className={styles.step} onClick={() => change({ bpm: clampBpm(settings.bpm + 1) })} aria-label="Faster">
              +
            </button>
          </div>
          <input className={styles.slider} type="range" min={BPM_MIN} max={BPM_MAX} value={settings.bpm} onChange={(e) => change({ bpm: Number(e.target.value) })} aria-label="Tempo slider" />
        </div>

        <div className={styles.group}>
          <span className={styles.label}>Metronome beat</span>
          <div className={styles.segmented} role="group" aria-label="Beats per bar">
            {BEAT_OPTIONS.map((b) => (
              <button key={b} type="button" className={`${styles.seg} ${settings.beats === b ? styles.segOn : ""}`} onClick={() => change({ beats: b })}>
                {b}
              </button>
            ))}
          </div>
          <span className={styles.help}>{settings.beats === 1 ? "Every click the same." : `Beat 1 of every ${settings.beats} is accented.`}</span>
        </div>

        <div className={styles.group}>
          <div className={styles.dots} aria-hidden>
            {Array.from({ length: settings.beats }, (_, i) => (
              <span key={i} className={`${styles.dot} ${i === 0 && settings.beats > 1 ? styles.dotAccent : ""} ${activeBeat === i ? styles.dotOn : ""}`} />
            ))}
          </div>
          <button type="button" className={metronome.running ? styles.stopBtn : styles.startBtn} onClick={metronome.running ? metronome.stop : metronome.start}>
            {metronome.running ? "■ Stop" : "▶ Start"}
          </button>
        </div>
      </div>

      <div className={styles.hint}>or press A0, the lowest key on your piano, to start and stop</div>
      {usesSpeaker(clickOutput.settings) && !metronome.audioReady && <div className={styles.hint}>Click anywhere on this page once to enable the click sound (browsers block audio until you do).</div>}

      <ClickOutputPanel settings={clickOutput.settings} onChange={clickOutput.update} midiDeviceName={output.deviceName} midiSupported={typeof navigator !== "undefined" && "requestMIDIAccess" in navigator} />
    </div>
  );
}
