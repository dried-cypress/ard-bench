import { NextRequest, NextResponse } from "next/server";
import { metric } from "@vercel/functions";
import {
  createSessionToken,
  hashPassword,
  SESSION_COOKIE_NAME,
  sessionCookieOptions,
} from "@/lib/server/auth";
import { getUsersCollection } from "@/lib/server/mongodb";

export async function POST(req: NextRequest) {
  const startedAt = performance.now();
  try {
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
    if (password.length < 6 || password.length > 128) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters long." },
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
    const result = await users.insertOne({
      name,
      email,
      passwordHash: hashPassword(password),
      themePreference: null,
      createdAt: now,
      updatedAt: now,
    });

    const user = {
      id: result.insertedId.toHexString(),
      name,
      email,
      themePreference: null as "dark" | "light" | null,
    };
    const token = createSessionToken({ id: user.id, name: user.name, email: user.email });

    metric("auth.register", 1, { outcome: "success" });
    const res = NextResponse.json({ user }, { status: 201 });
    res.cookies.set(SESSION_COOKIE_NAME, token, sessionCookieOptions());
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
