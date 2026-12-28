import type { NextRequest } from "next/server";
import { getDb } from "./mongodb";

/** Counts attempts in MongoDB so the limit holds across server instances. */
export async function allowAttempt(
  req: NextRequest,
  action: string,
  limit: number,
  windowSec: number
): Promise<boolean> {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  const slot = Math.floor(Date.now() / (windowSec * 1000));
  const db = await getDb();
  const doc = await db.collection<{ _id: string; count: number; expiresAt: Date }>("rate_limits").findOneAndUpdate(
    { _id: `${action}:${ip}:${slot}` },
    { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((slot + 1) * windowSec * 1000) } },
    { upsert: true, returnDocument: "after" }
  );
  return (doc?.count ?? 1) <= limit;
}
