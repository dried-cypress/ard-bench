import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getSessionUser } from "@/lib/server/auth";
import { getUsersCollection } from "@/lib/server/mongodb";

export async function GET() {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ user: null });
  }

  try {
    if (ObjectId.isValid(session.id)) {
      const users = await getUsersCollection();
      const doc = await users.findOne({ _id: new ObjectId(session.id) });
      if (doc) {
        return NextResponse.json({
          user: {
            id: doc._id.toHexString(),
            name: doc.name,
            email: doc.email,
            themePreference: doc.themePreference ?? null,
        isAdmin: doc.role === "admin",
          },
        });
      }
    }
  } catch {
    // Fallback to session claims if DB is temporarily unreachable
  }

  return NextResponse.json({
    user: { ...session, themePreference: null },
  });
}
