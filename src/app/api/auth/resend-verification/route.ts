import { NextRequest, NextResponse } from "next/server";
import { metric } from "@vercel/functions";
import {
  generateVerificationToken,
  RESEND_COOLDOWN_MS,
  resolveAppBaseUrl,
  sendVerificationEmail,
} from "@/lib/server/mail";
import { getUsersCollection } from "@/lib/server/mongodb";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = String(body?.email ?? "").trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    }

    const users = await getUsersCollection();
    const doc = await users.findOne({ email });

    // Avoid leaking whether an email exists if already verified or unknown
    if (!doc || !doc._id || doc.emailVerified !== false) {
      return NextResponse.json({
        sent: true,
        message: "If that email needs confirmation, we sent a fresh link to your inbox!",
      });
    }

    const lastSent = doc.verifyLastSentAt ? doc.verifyLastSentAt.getTime() : 0;
    const elapsed = Date.now() - lastSent;
    if (elapsed < RESEND_COOLDOWN_MS) {
      const waitSec = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
      return NextResponse.json(
        { error: `Please wait ${waitSec} seconds before requesting another email.` },
        { status: 429 }
      );
    }

    const now = new Date();
    const token = generateVerificationToken();
    await users.updateOne(
      { _id: doc._id },
      {
        $set: {
          verifyTokenHash: token.hash,
          verifyTokenExpiresAt: token.expiresAt,
          verifyLastSentAt: now,
          updatedAt: now,
        },
      }
    );

    const baseUrl = resolveAppBaseUrl(req.nextUrl.origin);
    const confirmUrl = `${baseUrl}/api/auth/verify?token=${encodeURIComponent(token.raw)}`;
    await sendVerificationEmail({ to: email, name: doc.name, confirmUrl });

    metric("auth.resend_verification", 1, { outcome: "success" });
    return NextResponse.json({
      sent: true,
      message: "Fresh confirmation email sent! Check your inbox (and spam folder just in case).",
    });
  } catch (err) {
    console.error("[auth/resend-verification] failed:", err instanceof Error ? err.message : err);
    metric("auth.resend_verification", 1, { outcome: "error" });
    return NextResponse.json(
      { error: "Could not resend confirmation email right now. Please try again." },
      { status: 500 }
    );
  }
}
