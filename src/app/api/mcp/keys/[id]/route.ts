import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { metric } from "@vercel/functions";
import { getSessionUser } from "@/lib/server/auth";
import { getApiKeysCollection } from "@/lib/server/mongodb";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    const { id } = await context.params;
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid API key ID." }, { status: 400 });
    }

    const col = await getApiKeysCollection();
    const res = await col.deleteOne({ _id: new ObjectId(id), userId: user.id });
    if (res.deletedCount === 0) {
      return NextResponse.json({ error: "API key not found." }, { status: 404 });
    }

    metric("mcp.api_keys_revoked", 1, { outcome: "success" });
    return NextResponse.json({ ok: true });
  } catch {
    metric("mcp.api_keys_revoked", 1, { outcome: "error" });
    return NextResponse.json({ error: "Failed to revoke API key." }, { status: 500 });
  }
}
