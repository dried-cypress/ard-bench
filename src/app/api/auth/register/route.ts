import { NextRequest, NextResponse } from "next/server";
import { metric } from "@vercel/functions";
import {
  createSessionToken,
  hashPassword,
  SESSION_COOKIE_NAME,
  sessionCookieOptions,
} from "@/lib/server/auth";
import { getUsersCollection } from "@/lib/server/mongodb";
import { allowAttempt } from "@/lib/server/rateLimit";

export async function POST(req: NextRequest) {
  const startedAt = performance.now();
  try {
    // Generous enough for a classroom sharing one IP address
    if (!(await allowAttempt(req, "register", 40, 3600))) {
      return NextResponse.json({ error: "Too many sign-ups from here. Try again later." }, { status: 429 });
    }
    const body = await req.json();
    const name = String(body?.name ?? "").trim();
    const email = String(body?.email ?? "").trim().toLowerCase();
    const password = String(body?.password ?? "");

    if (!name || name.length < 2 || name.length > 60) {
      return NextResponse.json(
        { error: "Please enter a name between 2 and 60 characters." },
        { status: 400 }
      );
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }
    if (password.length < 8 || password.length > 128) {
      return NextResponse.json(
        { error: "Password must be between 8 and 128 characters long." },
        { status: 400 }
      );
    }

    const users = await getUsersCollection();
    const existing = await users.findOne({ email });
    if (existing) {
      metric("auth.register", 1, { outcome: "conflict" });
      return NextResponse.json(
        { error: "An account with this email already exists. Try signing in instead." },
        { status: 409 }
      );
    }

    const now = new Date();
    const insertRes = await users.insertOne({
      name,
      email,
      passwordHash: hashPassword(password),
      themePreference: null,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: now,
    });

    const user = { id: insertRes.insertedId.toHexString(), name, email };
    metric("auth.register", 1, { outcome: "success" });
    const res = NextResponse.json({ user: { ...user, themePreference: null } }, { status: 201 });
    res.cookies.set(SESSION_COOKIE_NAME, createSessionToken(user), sessionCookieOptions());
    return res;
  } catch (err: unknown) {
    const code = (err as { code?: number })?.code;
    if (code === 11000) {
      metric("auth.register", 1, { outcome: "conflict" });
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }
    console.error("[auth/register] failed:", err instanceof Error ? err.message : err);
    metric("auth.register", 1, { outcome: "error" });
    return NextResponse.json(
      { error: "Could not register account. Please try again." },
      { status: 500 }
    );
  } finally {
    metric("auth.duration_ms", performance.now() - startedAt, { action: "register" });
  }
}
