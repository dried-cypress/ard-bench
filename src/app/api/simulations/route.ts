import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { metric } from "@vercel/functions";
import { getSessionUser } from "@/lib/server/auth";
import { getSimulationsCollection } from "@/lib/server/mongodb";
import type {
  AppMode,
  CircuitComponent,
  CircuitWire,
  EnvironmentState,
} from "@/lib/sim/types";

export async function GET() {
  const startedAt = performance.now();
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const col = await getSimulationsCollection();
    const docs = await col
      .find({ userId: user.id })
      .sort({ updatedAt: -1 })
      .limit(100)
      .toArray();

    metric("simulations.listed", 1, { outcome: "success" });
    return NextResponse.json({
      simulations: docs.map((d) => ({
        id: d._id?.toHexString() ?? "",
        name: d.name,
        description: d.description ?? "",
        mode: d.mode,
        presetId: d.presetId ?? null,
        componentCount: d.components?.length ?? 0,
        wireCount: d.wires?.length ?? 0,
        components: d.components ?? [],
        wires: d.wires ?? [],
        firmwareCpp: d.firmwareCpp ?? "",
        firmwarePython: d.firmwarePython ?? "",
        env: d.env ?? undefined,
        createdAt: d.createdAt,
        updatedAt: d.updatedAt,
      })),
    });
  } catch {
    metric("simulations.listed", 1, { outcome: "error" });
    return NextResponse.json(
      { error: "Failed to load saved simulations." },
      { status: 500 }
    );
  } finally {
    metric("simulations.duration_ms", performance.now() - startedAt, { action: "list" });
  }
}

export async function POST(req: NextRequest) {
  const startedAt = performance.now();
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Please sign in to save simulations." }, { status: 401 });
    }

    const body = await req.json();
    const id = typeof body?.id === "string" && ObjectId.isValid(body.id) ? body.id : null;
    const name = String(body?.name ?? "").trim();
    const description = String(body?.description ?? "").trim().slice(0, 280);
    const mode = (body?.mode ?? "breadboard") as AppMode;
    const presetId = typeof body?.presetId === "string" ? body.presetId : undefined;
    const components = Array.isArray(body?.components)
      ? (body.components as CircuitComponent[])
      : [];
    const wires = Array.isArray(body?.wires) ? (body.wires as CircuitWire[]) : [];
    const firmwareCpp = String(body?.firmwareCpp ?? "");
    const firmwarePython = String(body?.firmwarePython ?? "");
    const env = (body?.env ?? undefined) as Partial<EnvironmentState> | undefined;

    if (!name || name.length > 100) {
      return NextResponse.json(
        { error: "Please enter a simulation name (1–100 characters)." },
        { status: 400 }
      );
    }

    const col = await getSimulationsCollection();
    const now = new Date();

    if (id) {
      const updated = await col.findOneAndUpdate(
        { _id: new ObjectId(id), userId: user.id },
        {
          $set: {
            name,
            description,
            mode,
            presetId,
            components,
            wires,
            firmwareCpp,
            firmwarePython,
            env,
            updatedAt: now,
          },
        },
        { returnDocument: "after" }
      );

      if (!updated) {
        return NextResponse.json({ error: "Simulation not found." }, { status: 404 });
      }

      metric("simulations.saved", 1, { outcome: "updated" });
      return NextResponse.json({
        simulation: {
          id: updated._id?.toHexString() ?? id,
          name: updated.name,
          description: updated.description ?? "",
          mode: updated.mode,
          presetId: updated.presetId ?? null,
          componentCount: updated.components.length,
          wireCount: updated.wires.length,
          createdAt: updated.createdAt,
          updatedAt: updated.updatedAt,
        },
      });
    }

    const insertRes = await col.insertOne({
      userId: user.id,
      name,
      description,
      mode,
      presetId,
      components,
      wires,
      firmwareCpp,
      firmwarePython,
      env,
      createdAt: now,
      updatedAt: now,
    });

    metric("simulations.saved", 1, { outcome: "created" });
    return NextResponse.json(
      {
        simulation: {
          id: insertRes.insertedId.toHexString(),
          name,
          description,
          mode,
          presetId: presetId ?? null,
          componentCount: components.length,
          wireCount: wires.length,
          createdAt: now,
          updatedAt: now,
        },
      },
      { status: 201 }
    );
  } catch {
    metric("simulations.saved", 1, { outcome: "error" });
    return NextResponse.json(
      { error: "Failed to save simulation to MongoDB." },
      { status: 500 }
    );
  } finally {
    metric("simulations.duration_ms", performance.now() - startedAt, { action: "save" });
  }
}
