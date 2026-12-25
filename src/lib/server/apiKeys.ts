import crypto from "crypto";
import type { NextRequest } from "next/server";
import { getSessionUser } from "./auth";
import { getApiKeysCollection } from "./mongodb";

export function hashApiKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey).digest("hex");
}

export function generateApiKey(): {
  plaintextKey: string;
  prefix: string;
  keyHash: string;
} {
  const randomHex = crypto.randomBytes(20).toString("hex");
  const plaintextKey = `fbk_live_${randomHex}`;
  const prefix = `fbk_live_${randomHex.slice(0, 6)}...`;
  const keyHash = hashApiKey(plaintextKey);
  return { plaintextKey, prefix, keyHash };
}

export interface McpAuthContext {
  userId: string;
  authMethod: "api_key" | "session";
  keyName?: string;
}

export async function authenticateMcpRequest(
  req: NextRequest
): Promise<McpAuthContext | null> {
  const authHeader = req.headers.get("authorization") ?? "";
  const xApiKey = req.headers.get("x-api-key") ?? "";
  const queryKey = req.nextUrl.searchParams.get("apiKey") ?? "";

  let rawKey = "";
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    rawKey = authHeader.slice(7).trim();
  } else if (xApiKey.trim()) {
    rawKey = xApiKey.trim();
  } else if (queryKey.trim()) {
    rawKey = queryKey.trim();
  }

  if (rawKey.startsWith("fbk_live_")) {
    try {
      const col = await getApiKeysCollection();
      const keyHash = hashApiKey(rawKey);
      const doc = await col.findOne({ keyHash });
      if (!doc || !doc._id) return null;
      // Fire-and-forget lastUsedAt touch
      col.updateOne({ _id: doc._id }, { $set: { lastUsedAt: new Date() } }).catch(() => {});
      return {
        userId: doc.userId,
        authMethod: "api_key",
        keyName: doc.name,
      };
    } catch {
      return null;
    }
  }

  // Fallback to signed-in browser session cookie
  const session = await getSessionUser();
  if (session) {
    return {
      userId: session.id,
      authMethod: "session",
    };
  }

  return null;
}
