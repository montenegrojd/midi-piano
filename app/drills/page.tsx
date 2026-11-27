import { listDrillSummaries } from "@/lib/drillStorage";
import styles from "../page.module.css";

export const dynamic = "force-dynamic"; // always read the current drills directory, never statically cache

export default async function DrillsPage() {
  const drills = await listDrillSummaries();

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.title}>Drills</h1>
        <a className={styles.newLink} href="/drills/new">
          + New drill
        </a>
      </div>

      {drills.length === 0 ? (
        <div className={styles.emptyNote}>No drills yet — create one to practice a rhythm, scale, or arpeggio against a click track.</div>
      ) : (
        <div className={styles.grid}>
          {drills.map((d) => (
            <a key={d.id} href={`/drills/${d.id}`} className={styles.card}>
              <div className={styles.cardName}>{d.name}</div>
              <div className={styles.cardMeta}>
                {d.takeCount} take{d.takeCount === 1 ? "" : "s"}
                <br />
                <span style={{ textTransform: "uppercase", letterSpacing: 1, fontSize: 10 }}>{d.kind}</span> · {d.label}
                <br />
                {new Date(d.createdAt).toLocaleDateString()}
              </div>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
