import { NextRequest, NextResponse } from "next/server";
import { metric } from "@vercel/functions";
import { generateApiKey } from "@/lib/server/apiKeys";
import { getSessionUser } from "@/lib/server/auth";
import { getApiKeysCollection } from "@/lib/server/mongodb";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  try {
    const col = await getApiKeysCollection();
    const docs = await col
      .find({ userId: user.id })
      .sort({ createdAt: -1 })
      .limit(25)
      .toArray();

    return NextResponse.json({
      keys: docs.map((d) => ({
        id: d._id?.toHexString() ?? "",
        name: d.name,
        prefix: d.prefix,
        createdAt: d.createdAt,
        lastUsedAt: d.lastUsedAt,
      })),
    });
  } catch {
    return NextResponse.json({ error: "Failed to list API keys." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const startedAt = performance.now();
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json(
        { error: "Please sign in to create an MCP API key." },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const name = String(body?.name ?? "My AI Agent").trim().slice(0, 60) || "My AI Agent";

    const col = await getApiKeysCollection();
    const existingCount = await col.countDocuments({ userId: user.id });
    if (existingCount >= 15) {
      return NextResponse.json(
        { error: "Maximum of 15 active API keys reached. Revoke an unused key first." },
        { status: 400 }
      );
    }

    const { plaintextKey, prefix, keyHash } = generateApiKey();
    const now = new Date();
    const insertRes = await col.insertOne({
      userId: user.id,
      name,
      prefix,
      keyHash,
      createdAt: now,
      lastUsedAt: null,
    });

    metric("mcp.api_keys_created", 1, { outcome: "success" });
    return NextResponse.json(
      {
        key: {
          id: insertRes.insertedId.toHexString(),
          name,
          prefix,
          plaintextKey,
          createdAt: now,
          lastUsedAt: null,
        },
      },
      { status: 201 }
    );
  } catch {
    metric("mcp.api_keys_created", 1, { outcome: "error" });
    return NextResponse.json({ error: "Failed to create API key." }, { status: 500 });
  } finally {
    metric("mcp.duration_ms", performance.now() - startedAt, { method: "keys/create" });
  }
}
