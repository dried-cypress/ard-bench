import { NextRequest, NextResponse } from "next/server";
import { metric } from "@vercel/functions";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  sessionCookieOptions,
} from "@/lib/server/auth";
import { hashVerificationToken, resolveAppBaseUrl } from "@/lib/server/mail";
import { getUsersCollection } from "@/lib/server/mongodb";

export async function GET(req: NextRequest) {
  const baseUrl = resolveAppBaseUrl(req.nextUrl.origin);
  const rawToken = req.nextUrl.searchParams.get("token")?.trim() ?? "";

  if (!rawToken || rawToken.length < 32) {
    metric("auth.verify", 1, { outcome: "invalid_token" });
    return NextResponse.redirect(`${baseUrl}/?verified=expired`);
  }

  try {
    const tokenHash = hashVerificationToken(rawToken);
    const users = await getUsersCollection();
    const doc = await users.findOne({ verifyTokenHash: tokenHash });

    if (
      !doc ||
      !doc._id ||
      !doc.verifyTokenExpiresAt ||
      doc.verifyTokenExpiresAt.getTime() < Date.now()
    ) {
      metric("auth.verify", 1, { outcome: "expired_or_missing" });
      return NextResponse.redirect(`${baseUrl}/?verified=expired`);
    }

    const now = new Date();
    await users.updateOne(
      { _id: doc._id },
      {
        $set: {
          emailVerified: true,
          verifyTokenHash: null,
          verifyTokenExpiresAt: null,
          updatedAt: now,
        },
      }
    );

    const token = createSessionToken({
      id: doc._id.toHexString(),
      name: doc.name,
      email: doc.email,
    });

    metric("auth.verify", 1, { outcome: "success" });
    const res = NextResponse.redirect(`${baseUrl}/?verified=1`);
    res.cookies.set(SESSION_COOKIE_NAME, token, sessionCookieOptions());
    return res;
  } catch (err) {
    console.error("[auth/verify] failed:", err instanceof Error ? err.message : err);
    metric("auth.verify", 1, { outcome: "error" });
    return NextResponse.redirect(`${baseUrl}/?verified=error`);
  }
}
