import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getSessionUser } from "@/lib/server/auth";
import { getProgressCollection, getSimulationsCollection, getUsersCollection } from "@/lib/server/mongodb";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSessionUser();
  const users = await getUsersCollection();
  const me = session ? await users.findOne({ _id: new ObjectId(session.id) }) : null;
  if (!session || me?.role !== "admin") return NextResponse.json({ error: "Not found." }, { status: 404 });

  const [accounts, total, circuits, progress] = await Promise.all([
    users.find({}, { projection: { passwordHash: 0 } }).sort({ createdAt: -1 }).limit(500).toArray(),
    users.countDocuments(),
    (await getSimulationsCollection())
      .aggregate<{ _id: string; n: number }>([{ $group: { _id: "$userId", n: { $sum: 1 } } }])
      .toArray(),
    (await getProgressCollection()).find().toArray(),
  ]);
  const counts = new Map(circuits.map((c) => [c._id, c.n]));

  return NextResponse.json({
    total,
    accounts: accounts.map((u) => {
      const id = u._id.toHexString();
      return {
        id,
        name: u.name,
        email: u.email,
        joined: u.createdAt ?? null,
        lastLogin: u.lastLoginAt ?? null,
        circuits: counts.get(id) ?? 0,
        progress: progress
          .filter((p) => p.userId === id)
          .map((p) => ({ courseId: p.courseId, stepsDone: p.stepsDone, stepsTotal: p.stepsTotal })),
      };
    }),
  });
}
