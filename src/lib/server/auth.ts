import crypto from "crypto";
import { cookies } from "next/headers";
import { ObjectId } from "mongodb";
import { getUsersCollection } from "./mongodb";

export const SESSION_COOKIE_NAME = "ardbench_session";
const SESSION_TTL_SEC = 60 * 60 * 24 * 14; // 14 days

export interface SessionUser {
  id: string;
  name: string;
  email: string;
}

interface SessionPayload extends SessionUser {
  exp: number;
  v?: number;
}

function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    throw new Error("AUTH_SECRET environment variable is not configured.");
  }
  return secret;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, "hex");
  if (derivedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, expectedBuf);
}

export function createSessionToken(user: SessionUser, version = 0): string {
  const payload: SessionPayload = {
    ...user,
    v: version,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SEC,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined): (SessionUser & { v: number }) | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;

  try {
    const expectedSig = crypto
      .createHmac("sha256", getAuthSecret())
      .update(encoded)
      .digest("base64url");
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }

    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionPayload;

    if (!payload?.id || !payload?.email || !payload?.exp) return null;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;

    return { id: payload.id, name: payload.name, email: payload.email, v: payload.v ?? 0 };
  } catch {
    return null;
  }
}

/** A signed cookie is not enough: the account must still exist and the password be unchanged. */
export async function getSessionUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const claims = verifySessionToken(store.get(SESSION_COOKIE_NAME)?.value);
  if (!claims || !ObjectId.isValid(claims.id)) return null;
  const users = await getUsersCollection();
  const doc = await users.findOne({ _id: new ObjectId(claims.id) });
  if (!doc || (doc.sessionVersion ?? 0) !== claims.v) return null;
  return { id: claims.id, name: doc.name, email: doc.email };
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SEC,
  };
}
