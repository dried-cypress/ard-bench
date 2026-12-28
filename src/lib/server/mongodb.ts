import { MongoClient, type Collection, type Db, type ObjectId } from "mongodb";
import type {
  AppMode,
  CircuitComponent,
  CircuitWire,
  EnvironmentState,
} from "@/lib/sim/types";

export interface UserDoc {
  _id?: ObjectId;
  name: string;
  email: string;
  passwordHash: string;
  themePreference?: "dark" | "light" | null;
  /** Set only by scripts/make-admin.mjs, never through the web API */
  role?: "admin";
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface SimulationDoc {
  _id?: ObjectId;
  userId: string;
  name: string;
  description?: string;
  mode: AppMode;
  presetId?: string;
  components: CircuitComponent[];
  wires: CircuitWire[];
  firmwareCpp: string;
  firmwarePython: string;
  env?: Partial<EnvironmentState>;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProgressDoc {
  userId: string;
  courseId: string;
  stepsDone: number;
  stepsTotal: number;
  updatedAt: Date;
}

declare global {
  // eslint-disable-next-line no-var
  var __fluxbenchMongoPromise: Promise<MongoClient> | undefined;
  // eslint-disable-next-line no-var
  var __fluxbenchIndexesPromise: Promise<void> | undefined;
}

/**
 * Connection string resolution order:
 * 1. FLUXBENCH_MONGODB_URI — injected by the Vercel Marketplace MongoDB Atlas integration
 * 2. MONGODB_URI — manual / self-hosted fallback
 */
function resolveMongoUri(): string | undefined {
  return process.env.FLUXBENCH_MONGODB_URI || process.env.MONGODB_URI;
}

function getMongoClientPromise(): Promise<MongoClient> {
  const uri = resolveMongoUri();
  if (!uri) {
    throw new Error(
      "No MongoDB connection string configured (set FLUXBENCH_MONGODB_URI or MONGODB_URI).",
    );
  }

  if (!globalThis.__fluxbenchMongoPromise) {
    const client = new MongoClient(uri, {
      appName: "fluxbench",
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 6000,
    });
    globalThis.__fluxbenchMongoPromise = client.connect().catch((err) => {
      globalThis.__fluxbenchMongoPromise = undefined;
      throw err;
    });
  }
  return globalThis.__fluxbenchMongoPromise;
}

export async function getDb(): Promise<Db> {
  const client = await getMongoClientPromise();
  const dbName = process.env.MONGODB_DB || "fluxbench";
  const db = client.db(dbName);
  await ensureIndexes(db);
  return db;
}

/** Idempotently creates required indexes once per server instance. */
function ensureIndexes(db: Db): Promise<void> {
  if (!globalThis.__fluxbenchIndexesPromise) {
    globalThis.__fluxbenchIndexesPromise = Promise.all([
      db.collection("users").createIndex({ email: 1 }, { unique: true, name: "email_unique" }),
      db.collection("progress").createIndex({ userId: 1, courseId: 1 }, { unique: true }),
      db.collection("rate_limits").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      db
        .collection("simulations")
        .createIndex({ userId: 1, updatedAt: -1 }, { name: "user_updated" }),
    ])
      .then(() => undefined)
      .catch((err) => {
        globalThis.__fluxbenchIndexesPromise = undefined;
        console.error("[fluxbench] index creation failed", err);
      });
  }
  return globalThis.__fluxbenchIndexesPromise;
}

export async function getUsersCollection(): Promise<Collection<UserDoc>> {
  const db = await getDb();
  return db.collection<UserDoc>("users");
}

export async function getSimulationsCollection(): Promise<Collection<SimulationDoc>> {
  const db = await getDb();
  return db.collection<SimulationDoc>("simulations");
}

export async function getProgressCollection(): Promise<Collection<ProgressDoc>> {
  const db = await getDb();
  return db.collection<ProgressDoc>("progress");
}
