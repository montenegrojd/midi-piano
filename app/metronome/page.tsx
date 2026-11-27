import Metronome from "@/components/Metronome";
import { metronomeFromQuery } from "@/lib/metronome";
import styles from "../page.module.css";

export default async function MetronomePage({ searchParams }: { searchParams: Promise<{ bpm?: string | string[]; beats?: string | string[] }> }) {
  const initial = metronomeFromQuery(await searchParams);
  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.title}>Metronome</h1>
      </div>
      {/* keyed so a different link's settings remount it and are applied again */}
      <Metronome key={JSON.stringify(initial)} initial={initial} />
    </div>
  );
}
