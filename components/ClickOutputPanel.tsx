"use client";

import { CLICK_PRESETS, LATENCY_MAX_MS, matchingPreset, usesMidi, type ClickOutputMode, type ClickOutputSettings } from "@/lib/clickOutput";
import styles from "./ClickOutputPanel.module.css";

interface Props {
  settings: ClickOutputSettings;
  onChange: (patch: Partial<ClickOutputSettings>) => void;
  onTest?: () => void; // omit where the page has its own way to hear the click, e.g. the metronome's Start button
  midiDeviceName: string | null; // the output the clicks would go to
  midiSupported: boolean;
  disabled?: boolean; // a drill is running
}

const MODES: { value: ClickOutputMode; label: string }[] = [
  { value: "speaker", label: "Computer speaker" },
  { value: "midi", label: "Piano (MIDI)" },
  { value: "both", label: "Both" },
];

const CUSTOM = "custom";

/** Where the metronome click is heard. Choosing the piano reveals the channel/note settings and a Test click button. */
export default function ClickOutputPanel({ settings, onChange, onTest, midiDeviceName, midiSupported, disabled }: Props) {
  const preset = matchingPreset(settings);
  const midi = usesMidi(settings);

  return (
    <details className={styles.panel} open={midi}>
      <summary>Click sound — {MODES.find((m) => m.value === settings.mode)?.label}</summary>
      <div className={styles.body}>
        <label className={styles.row}>
          <span>Play the click through</span>
          <select value={settings.mode} onChange={(e) => onChange({ mode: e.target.value as ClickOutputMode })} disabled={disabled}>
            {MODES.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </label>

        {midi && (
          <>
            <div className={midiDeviceName ? styles.ok : styles.warn}>
              {!midiSupported ? "This browser has no Web MIDI, so the piano can't be used." : midiDeviceName ? `Sending to: ${midiDeviceName}` : "No MIDI output found. Connect the piano by USB."}
            </div>

            <label className={styles.row}>
              <span>Sound</span>
              <select
                value={preset?.id ?? CUSTOM}
                onChange={(e) => {
                  const p = CLICK_PRESETS.find((x) => x.id === e.target.value);
                  if (p) onChange({ channel: p.channel, beatNote: p.beatNote, accentNote: p.accentNote });
                }}
                disabled={disabled}
              >
                {CLICK_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
                {!preset && <option value={CUSTOM}>Custom</option>}
              </select>
            </label>

            <div className={styles.numbers}>
              <NumberField label="Channel" value={settings.channel} min={1} max={16} onChange={(channel) => onChange({ channel })} disabled={disabled} />
              <NumberField label="Beat note" value={settings.beatNote} min={0} max={127} onChange={(beatNote) => onChange({ beatNote })} disabled={disabled} />
              <NumberField label="Accent note" value={settings.accentNote} min={0} max={127} onChange={(accentNote) => onChange({ accentNote })} disabled={disabled} />
              <NumberField label="Velocity" value={settings.velocity} min={1} max={127} onChange={(velocity) => onChange({ velocity })} disabled={disabled} />
              <NumberField label="Length (ms)" value={settings.lengthMs} min={10} max={500} onChange={(lengthMs) => onChange({ lengthMs })} disabled={disabled} />
            </div>

            <label className={styles.slider}>
              <span>Piano delay: send {settings.latencyMs} ms early</span>
              <input type="range" min={0} max={LATENCY_MAX_MS} step={5} value={settings.latencyMs} onChange={(e) => onChange({ latencyMs: Number(e.target.value) })} disabled={disabled} />
            </label>
          </>
        )}

        <div className={styles.testRow}>
          {onTest && (
            <button type="button" className={styles.testBtn} onClick={onTest} disabled={disabled}>
              ♪ Test click
            </button>
          )}
          <span className={styles.help}>
            {midi
              ? `${onTest ? "Plays one bar. " : ""}If the piano stays silent, try another Sound above; a piano with no drum kit may ignore channel 10. Raise the delay if the click lands late against your playing.`
              : onTest
                ? "Plays one bar through the computer's speaker."
                : ""}
          </span>
        </div>
      </div>
    </details>
  );
}

function NumberField({ label, value, min, max, onChange, disabled }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void; disabled?: boolean }) {
  return (
    <label className={styles.num}>
      <span>{label}</span>
      <input type="number" min={min} max={max} value={value} onChange={(e) => e.target.value !== "" && onChange(Number(e.target.value))} disabled={disabled} />
    </label>
  );
}
