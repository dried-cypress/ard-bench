import { NextRequest, NextResponse } from "next/server";
import { metric } from "@vercel/functions";
import {
  createSessionToken,
  hashPassword,
  SESSION_COOKIE_NAME,
  sessionCookieOptions,
} from "@/lib/server/auth";
import { hashVerificationToken } from "@/lib/server/mail";
import { getUsersCollection } from "@/lib/server/mongodb";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawToken = String(body?.token ?? "").trim();
    const password = String(body?.password ?? "");

    if (!rawToken || rawToken.length < 32) {
      return NextResponse.json(
        { error: "This reset link is invalid. Please request a new one." },
        { status: 400 }
      );
    }
    if (password.length < 6 || password.length > 128) {
      return NextResponse.json(
        { error: "New password must be at least 6 characters long." },
        { status: 400 }
      );
    }

    const tokenHash = hashVerificationToken(rawToken);
    const users = await getUsersCollection();
    const doc = await users.findOne({ resetTokenHash: tokenHash });

    if (
      !doc ||
      !doc._id ||
      !doc.resetTokenExpiresAt ||
      doc.resetTokenExpiresAt.getTime() < Date.now()
    ) {
      metric("auth.reset_password", 1, { outcome: "expired_or_invalid" });
      return NextResponse.json(
        { error: "This reset link has expired or was already used. Please request a new one." },
        { status: 400 }
      );
    }

    const now = new Date();
    await users.updateOne(
      { _id: doc._id },
      {
        $set: {
          passwordHash: hashPassword(password),
          // Clicking a reset link from their email also confirms inbox ownership
          emailVerified: true,
          verifyTokenHash: null,
          verifyTokenExpiresAt: null,
          resetTokenHash: null,
          resetTokenExpiresAt: null,
          updatedAt: now,
        },
      }
    );

    const user = {
      id: doc._id.toHexString(),
      name: doc.name,
      email: doc.email,
      themePreference: doc.themePreference ?? null,
    };
    const sessionToken = createSessionToken({ id: user.id, name: user.name, email: user.email });

    metric("auth.reset_password", 1, { outcome: "success" });
    const res = NextResponse.json({ user });
    res.cookies.set(SESSION_COOKIE_NAME, sessionToken, sessionCookieOptions());
    return res;
  } catch (err) {
    console.error("[auth/reset-password] failed:", err instanceof Error ? err.message : err);
    metric("auth.reset_password", 1, { outcome: "error" });
    return NextResponse.json(
      { error: "Could not reset password right now. Please try again." },
      { status: 500 }
    );
  }
}
