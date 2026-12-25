import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { metric } from "@vercel/functions";
import { getSessionUser } from "@/lib/server/auth";
import { getSimulationsCollection } from "@/lib/server/mongodb";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  const { id } = await context.params;
  if (!ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid simulation ID." }, { status: 400 });
  }

  const col = await getSimulationsCollection();
  const doc = await col.findOne({ _id: new ObjectId(id), userId: user.id });
  if (!doc) {
    return NextResponse.json({ error: "Simulation not found." }, { status: 404 });
  }

  return NextResponse.json({
    simulation: {
      id: doc._id?.toHexString() ?? id,
      name: doc.name,
      description: doc.description ?? "",
      mode: doc.mode,
      presetId: doc.presetId ?? null,
      components: doc.components ?? [],
      wires: doc.wires ?? [],
      firmwareCpp: doc.firmwareCpp ?? "",
      firmwarePython: doc.firmwarePython ?? "",
      env: doc.env ?? undefined,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    },
  });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const startedAt = performance.now();
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    const { id } = await context.params;
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid simulation ID." }, { status: 400 });
    }

    const col = await getSimulationsCollection();
    const res = await col.deleteOne({ _id: new ObjectId(id), userId: user.id });
    if (res.deletedCount === 0) {
      return NextResponse.json({ error: "Simulation not found." }, { status: 404 });
    }

    metric("simulations.deleted", 1, { outcome: "success" });
    return NextResponse.json({ ok: true });
  } catch {
    metric("simulations.deleted", 1, { outcome: "error" });
    return NextResponse.json({ error: "Failed to delete simulation." }, { status: 500 });
  } finally {
    metric("simulations.duration_ms", performance.now() - startedAt, { action: "delete" });
  }
}
