import { promises as fs } from "node:fs";
import path from "node:path";
import { ensureDir, uniqueSlug, readJsonFile, writeJsonFile, getTakesFor, appendTakeFor, deleteTakeFor, deleteAllTakesFor, deleteEntityDir } from "./entityStorage";
import { describeDrill, validateDrillRecord, type DrillSpec } from "./drillConfig";
import type { Drill, DrillSummary, Take } from "./types";

const DATA_DIR = path.join(process.cwd(), "data");
const DRILLS_DIR = path.join(DATA_DIR, "drills");
const MANIFEST = "drill.json";

export async function createDrill(name: string, spec: DrillSpec): Promise<Drill> {
  const trimmedName = name.trim();
  if (!trimmedName) throw new Error("Drill name is required.");

  const slug = await uniqueSlug(DRILLS_DIR, trimmedName, MANIFEST);
  const drill: Drill = { id: slug, name: trimmedName, createdAt: Date.now(), ...spec };

  const drillDir = path.join(DRILLS_DIR, slug);
  await ensureDir(drillDir);
  await writeJsonFile(path.join(drillDir, MANIFEST), drill);
  await writeJsonFile(path.join(drillDir, "takes.json"), []);

  return drill;
}

export async function listDrillSummaries(): Promise<DrillSummary[]> {
  await ensureDir(DRILLS_DIR);
  const slugs = await fs.readdir(DRILLS_DIR);
  const summaries: DrillSummary[] = [];
  for (const slug of slugs) {
    const drill = await getDrill(slug);
    if (!drill) continue;
    const takes = await getDrillTakes(slug);
    summaries.push({
      id: drill.id,
      name: drill.name,
      createdAt: drill.createdAt,
      kind: drill.kind,
      label: describeDrill(drill),
      takeCount: takes.length,
    });
  }
  summaries.sort((a, b) => b.createdAt - a.createdAt);
  return summaries;
}

export async function getDrill(slug: string): Promise<Drill | null> {
  return validateDrillRecord(await readJsonFile<unknown>(path.join(DRILLS_DIR, slug, MANIFEST)));
}

export async function getDrillTakes(slug: string): Promise<Take[]> {
  return getTakesFor(DRILLS_DIR, slug);
}

export async function appendDrillTake(slug: string, take: Omit<Take, "id" | "recordedAt">): Promise<Take> {
  const drill = await getDrill(slug);
  if (!drill) throw new Error(`Drill "${slug}" does not exist.`);
  return appendTakeFor(DRILLS_DIR, slug, take);
}

export async function deleteDrillTake(slug: string, takeId: string): Promise<boolean> {
  return deleteTakeFor(DRILLS_DIR, slug, takeId);
}

export async function deleteAllDrillTakes(slug: string): Promise<number> {
  const drill = await getDrill(slug);
  if (!drill) throw new Error(`Drill "${slug}" does not exist.`);
  return deleteAllTakesFor(DRILLS_DIR, slug);
}

export async function deleteDrill(slug: string): Promise<boolean> {
  return deleteEntityDir(DRILLS_DIR, slug, MANIFEST);
}
