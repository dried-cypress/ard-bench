import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { metric } from "@vercel/functions";
import { getSessionUser } from "@/lib/server/auth";
import { getUsersCollection } from "@/lib/server/mongodb";

export async function PATCH(req: NextRequest) {
  const startedAt = performance.now();
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const body = await req.json();
    const themePreference = body?.themePreference;
    if (themePreference !== "dark" && themePreference !== "light") {
      return NextResponse.json(
        { error: "themePreference must be 'dark' or 'light'." },
        { status: 400 }
      );
    }

    if (!ObjectId.isValid(session.id)) {
      return NextResponse.json({ error: "Invalid user ID." }, { status: 400 });
    }

    const users = await getUsersCollection();
    const updated = await users.findOneAndUpdate(
      { _id: new ObjectId(session.id) },
      { $set: { themePreference, updatedAt: new Date() } },
      { returnDocument: "after" }
    );

    if (!updated) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    metric("auth.preferences_updated", 1, { outcome: "success", theme: themePreference });
    return NextResponse.json({
      user: {
        id: updated._id.toHexString(),
        name: updated.name,
        email: updated.email,
        themePreference: updated.themePreference ?? themePreference,
        isAdmin: updated.role === "admin",
      },
    });
  } catch {
    metric("auth.preferences_updated", 1, { outcome: "error" });
    return NextResponse.json(
      { error: "Could not save theme preference." },
      { status: 500 }
    );
  } finally {
    metric("auth.duration_ms", performance.now() - startedAt, { action: "preferences" });
  }
}
