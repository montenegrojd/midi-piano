"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { DRILL_KIND_LABEL, describeDrill, validateDrillSpec } from "@/lib/drillConfig";
import { buildTickSchedule, totalDurationMs } from "@/lib/drillSchedule";
import { buildMelody } from "@/lib/melody";
import type { ClickMode, DrillKind, DrillSubdivision, MelodyConfig, SubdivisionCycle } from "@/lib/types";
import PitchedDrillFields, { DEFAULT_OCTAVE, type PitchedFields } from "./PitchedDrillFields";
import SubdivisionListEditor from "./SubdivisionListEditor";
import styles from "./NewDrillForm.module.css";
import formStyles from "../../pieces/new/NewPieceForm.module.css";

const KIND_HELP: Record<DrillKind, string> = {
  rhythm: "Tap any key in time with the click — pitch isn't checked.",
  scale: "Play a scale in time with the click. Notes and timing are both checked.",
  arpeggio: "Play a chord's notes one after another in time with the click. Notes and timing are both checked.",
};

const SINGLE_SUBDIVISIONS: { value: DrillSubdivision; label: string }[] = [
  { value: "quarter", label: "Quarter notes" },
  { value: "eighth", label: "Eighth notes" },
  { value: "triplet", label: "Eighth-note triplets" },
  { value: "sixteenth", label: "Sixteenth notes" },
];

export default function NewDrillForm() {
  const router = useRouter();
  const [kind, setKind] = useState<DrillKind>("rhythm");
  const [name, setName] = useState("");
  const [numerator, setNumerator] = useState(4);
  const [denominator, setDenominator] = useState(4);
  const [bpm, setBpm] = useState(90);
  const [bars, setBars] = useState(4);
  const [subdivisions, setSubdivisions] = useState<DrillSubdivision[]>(["quarter"]);
  const [cycle, setCycle] = useState<SubdivisionCycle>("perBeat");
  const [clickMode, setClickMode] = useState<ClickMode>("beat");
  const [pitched, setPitched] = useState<PitchedFields>({
    rootName: "C",
    octave: DEFAULT_OCTAVE.right,
    octaveTouched: false,
    hand: "right",
    direction: "up",
    octaves: 1,
    scaleType: "major",
    chordQuality: "maj",
    inversion: 0,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const spec = useMemo(() => {
    const pattern = {
      timeSignature: { numerator, denominator },
      bpm,
      bars,
      subdivisions: kind === "rhythm" ? subdivisions.slice(0, 1) : subdivisions,
      subdivisionCycle: cycle,
      clickMode: kind === "rhythm" ? ("subdivision" as const) : clickMode, // a rhythm drill's click IS the pattern
    };
    const melody: MelodyConfig | undefined =
      kind === "scale"
        ? { kind: "scale", rootName: pitched.rootName, octave: pitched.octave, hand: pitched.hand, direction: pitched.direction, octaves: pitched.octaves, scaleType: pitched.scaleType }
        : kind === "arpeggio"
          ? { kind: "arpeggio", rootName: pitched.rootName, octave: pitched.octave, hand: pitched.hand, direction: pitched.direction, octaves: pitched.octaves, chordQuality: pitched.chordQuality, inversion: pitched.inversion }
          : undefined;
    return { kind, pattern, melody };
  }, [kind, numerator, denominator, bpm, bars, subdivisions, cycle, clickMode, pitched]);

  const validation = useMemo(() => validateDrillSpec(spec), [spec]);

  const preview = useMemo(() => {
    if (!validation.ok) return null;
    const steps = buildTickSchedule(validation.value.pattern).length;
    const seconds = totalDurationMs(validation.value.pattern) / 1000;
    if (!validation.value.melody) return { steps, seconds, notes: null, range: null, cycleLen: 0 };
    const { cycle: notes, lowestMidi, highestMidi } = buildMelody(validation.value.melody);
    return {
      steps,
      seconds,
      cycleLen: notes.length,
      range: `${notes.flat().find((n) => n.midi === lowestMidi)?.name} – ${notes.flat().find((n) => n.midi === highestMidi)?.name}`,
      notes: Array.from({ length: Math.min(16, steps) }, (_, i) => notes[i % notes.length].map((n) => n.name).join("+")).join("  "),
    };
  }, [validation]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || !validation.ok) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/drills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, ...spec }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Failed to create drill.");
      router.push(`/drills/${body.slug}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create drill.");
      setSubmitting(false);
    }
  }

  return (
    <div className={formStyles.page}>
      <a href="/drills" className={formStyles.backLink}>
        ← All drills
      </a>
      <h1 className={formStyles.title}>New drill</h1>
      <form className={formStyles.form} onSubmit={handleSubmit}>
        <div className={formStyles.field}>
          <span>Type</span>
          <div className={styles.typeRow}>
            {(["rhythm", "scale", "arpeggio"] as DrillKind[]).map((k) => (
              <button
                key={k}
                type="button"
                className={`${styles.typeBtn} ${k === kind ? styles.typeBtnActive : ""}`}
                onClick={() => {
                  setKind(k);
                  if (k !== "rhythm" && clickMode === "subdivision" && subdivisions.length === 1) setClickMode("beat");
                }}
              >
                {DRILL_KIND_LABEL[k]}
              </button>
            ))}
          </div>
          <span className={styles.help}>{KIND_HELP[kind]}</span>
        </div>

        <label className={formStyles.field}>
          <span>Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={kind === "rhythm" ? "e.g. Eighth notes @ 90" : kind === "scale" ? "e.g. C major hands together" : "e.g. A minor arpeggio"} autoFocus required />
        </label>

        {kind !== "rhythm" && <PitchedDrillFields kind={kind} value={pitched} onChange={setPitched} />}

        <div className={styles.row}>
          <label className={formStyles.field}>
            <span>Time signature</span>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input type="number" min={1} max={32} value={numerator} onChange={(e) => setNumerator(Number(e.target.value))} style={{ width: 70 }} required />
              <span>/</span>
              <select value={denominator} onChange={(e) => setDenominator(Number(e.target.value))}>
                {[1, 2, 4, 8, 16].map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </label>
          <label className={formStyles.field}>
            <span>Tempo (BPM)</span>
            <input type="number" min={20} max={300} value={bpm} onChange={(e) => setBpm(Number(e.target.value))} required />
          </label>
          <label className={formStyles.field}>
            <span>Bars</span>
            <input type="number" min={1} max={200} value={bars} onChange={(e) => setBars(Number(e.target.value))} required />
          </label>
        </div>
        {kind !== "rhythm" && <div className={styles.help}>The notes loop until the bars run out — more bars than one pass of the {kind} just repeats it.</div>}

        {kind === "rhythm" ? (
          <label className={formStyles.field}>
            <span>Subdivision</span>
            <select value={subdivisions[0]} onChange={(e) => setSubdivisions([e.target.value as DrillSubdivision])}>
              {SINGLE_SUBDIVISIONS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <div className={formStyles.field}>
            <span>Rhythm — one note per tick</span>
            <SubdivisionListEditor
              subdivisions={subdivisions}
              cycle={cycle}
              onChange={(s, c) => {
                setSubdivisions(s);
                setCycle(c);
              }}
            />
          </div>
        )}

        {kind !== "rhythm" && (
          <label className={formStyles.field}>
            <span>Click track</span>
            <select value={clickMode} onChange={(e) => setClickMode(e.target.value as ClickMode)}>
              <option value="beat">Beats only</option>
              <option value="subdivision">Every note</option>
            </select>
          </label>
        )}

        <div className={styles.preview}>
          <div className={styles.previewTitle}>Preview</div>
          {validation.ok && preview ? (
            <>
              {describeDrill(validation.value)}
              <br />
              {preview.steps} steps · {preview.seconds.toFixed(1)}s
              {preview.range && ` · ${preview.cycleLen}-step pattern, ${preview.range}`}
              {preview.notes && <div className={styles.previewNotes}>{preview.notes}{preview.steps > 16 ? " …" : ""}</div>}
            </>
          ) : (
            <span style={{ color: "var(--danger)" }}>{validation.ok ? "" : validation.error}</span>
          )}
        </div>

        {error && <p className={formStyles.error}>{error}</p>}
        <button type="submit" className={formStyles.submit} disabled={submitting || !validation.ok}>
          {submitting ? "Creating…" : "Create drill"}
        </button>
      </form>
    </div>
  );
}
