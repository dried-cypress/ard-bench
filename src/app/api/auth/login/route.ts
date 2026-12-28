import { NextRequest, NextResponse } from "next/server";
import { metric } from "@vercel/functions";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  sessionCookieOptions,
  verifyPassword,
} from "@/lib/server/auth";
import { getUsersCollection } from "@/lib/server/mongodb";
import { allowAttempt } from "@/lib/server/rateLimit";

export async function POST(req: NextRequest) {
  const startedAt = performance.now();
  try {
    if (!(await allowAttempt(req, "login", 30, 900))) {
      return NextResponse.json({ error: "Too many attempts. Try again in 15 minutes." }, { status: 429 });
    }
    const body = await req.json();
    const email = String(body?.email ?? "").trim().toLowerCase();
    const password = String(body?.password ?? "");

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    const users = await getUsersCollection();
    const doc = await users.findOne({ email });
    if (!doc || !doc._id || !verifyPassword(password, doc.passwordHash)) {
      metric("auth.login", 1, { outcome: "invalid_credentials" });
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    await users.updateOne({ _id: doc._id }, { $set: { lastLoginAt: new Date() } });

    const user = {
      id: doc._id.toHexString(),
      name: doc.name,
      email: doc.email,
      themePreference: doc.themePreference ?? null,
        isAdmin: doc.role === "admin",
    };
    const token = createSessionToken({ id: user.id, name: user.name, email: user.email }, doc.sessionVersion);

    metric("auth.login", 1, { outcome: "success" });
    const res = NextResponse.json({ user });
    res.cookies.set(SESSION_COOKIE_NAME, token, sessionCookieOptions());
    return res;
  } catch (err) {
    console.error("[auth/login] failed:", err instanceof Error ? err.message : err);
    metric("auth.login", 1, { outcome: "error" });
    return NextResponse.json(
      { error: "Could not sign in right now. Please try again." },
      { status: 500 }
    );
  } finally {
    metric("auth.duration_ms", performance.now() - startedAt, { action: "login" });
  }
}
