import { NextResponse } from "next/server";
import { createDrill } from "@/lib/drillStorage";
import { validateDrillSpec } from "@/lib/drillConfig";

export async function POST(request: Request) {
  let body: { name?: unknown; kind?: unknown; pattern?: unknown; melody?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name : "";
  if (!name.trim()) return NextResponse.json({ error: "Drill name is required." }, { status: 400 });

  const spec = validateDrillSpec({ kind: body.kind, pattern: body.pattern, melody: body.melody });
  if (!spec.ok) return NextResponse.json({ error: spec.error }, { status: 400 });

  try {
    const drill = await createDrill(name, spec.value);
    return NextResponse.json({ slug: drill.id }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create drill.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
