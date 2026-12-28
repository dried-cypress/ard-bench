import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import {
  createSessionToken,
  getSessionUser,
  hashPassword,
  SESSION_COOKIE_NAME,
  sessionCookieOptions,
  verifyPassword,
} from "@/lib/server/auth";
import { deleteAccount } from "@/lib/server/deleteAccount";
import { getUsersCollection } from "@/lib/server/mongodb";
import { allowAttempt } from "@/lib/server/rateLimit";

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

async function load(req: NextRequest) {
  const session = await getSessionUser();
  if (!session) return fail("Please sign in again.", 401);
  if (!(await allowAttempt(req, "account", 30, 900))) return fail("Too many attempts. Try later.", 429);
  const users = await getUsersCollection();
  const doc = await users.findOne({ _id: new ObjectId(session.id) });
  if (!doc) return fail("Account not found.", 404);
  const body = await req.json().catch(() => ({}));
  return { session, users, doc, body };
}

export async function PATCH(req: NextRequest) {
  const ctx = await load(req);
  if (ctx instanceof Response) return ctx;
  const { session, users, doc, body } = ctx;

  if (body.newPassword !== undefined) {
    const next = String(body.newPassword);
    if (next.length < 8 || next.length > 128) return fail("New password must be 8 to 128 characters.");
    if (!verifyPassword(String(body.currentPassword ?? ""), doc.passwordHash)) return fail("Current password is wrong.");
    const version = (doc.sessionVersion ?? 0) + 1;
    await users.updateOne(
      { _id: doc._id },
      { $set: { passwordHash: hashPassword(next), sessionVersion: version, updatedAt: new Date() } }
    );
    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE_NAME, createSessionToken(session, version), sessionCookieOptions());
    return res;
  }

  const name = String(body.name ?? "").trim();
  if (name.length < 2 || name.length > 60) return fail("Name must be 2 to 60 characters.");
  await users.updateOne({ _id: doc._id }, { $set: { name, updatedAt: new Date() } });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const ctx = await load(req);
  if (ctx instanceof Response) return ctx;
  const { session, doc, body } = ctx;
  if (!verifyPassword(String(body.password ?? ""), doc.passwordHash)) return fail("Password is wrong.");
  await deleteAccount(session.id);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE_NAME, "", { ...sessionCookieOptions(), maxAge: 0 });
  return res;
}
