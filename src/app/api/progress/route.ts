import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/server/auth";
import { getProgressCollection } from "@/lib/server/mongodb";
import { ACADEMY_CURRICULUM } from "@/lib/sim/academyCurriculum";

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const body = await req.json().catch(() => null);
  const courseId = String(body?.courseId ?? "");
  const stepsDone = Number(body?.stepsDone);
  const steps = Object.prototype.hasOwnProperty.call(ACADEMY_CURRICULUM, courseId)
    ? ACADEMY_CURRICULUM[courseId]
    : null;
  if (!steps || !Number.isInteger(stepsDone) || stepsDone < 0 || stepsDone > steps.length) {
    return NextResponse.json({ error: "Invalid progress." }, { status: 400 });
  }

  const col = await getProgressCollection();
  await col.updateOne(
    { userId: user.id, courseId },
    { $max: { stepsDone }, $set: { stepsTotal: steps.length, updatedAt: new Date() } },
    { upsert: true }
  );
  return NextResponse.json({ ok: true });
}
