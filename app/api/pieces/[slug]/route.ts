import { NextResponse } from "next/server";
import { deletePiece, setGridDownbeat } from "@/lib/storage";

export async function DELETE(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const removed = await deletePiece(slug);
  if (!removed) return NextResponse.json({ error: `Piece "${slug}" does not exist.` }, { status: 404 });
  return NextResponse.json({ ok: true });
}

/** Body: { gridDownbeat: number | null } — where the piece's bar lines start (0-based beat of the bar), or null to go back to the automatic guess. */
export async function PATCH(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const body = (await request.json().catch(() => null)) as { gridDownbeat?: unknown } | null;
  const value = body?.gridDownbeat;
  if (value !== null && !(typeof value === "number" && Number.isInteger(value) && value >= 0 && value < 64)) {
    return NextResponse.json({ error: "gridDownbeat must be a whole number of beats, or null." }, { status: 400 });
  }
  const saved = await setGridDownbeat(slug, value as number | null);
  if (!saved) return NextResponse.json({ error: `Piece "${slug}" does not exist.` }, { status: 404 });
  return NextResponse.json({ ok: true });
}
