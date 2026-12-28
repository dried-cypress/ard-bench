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
  /** Bumped on password change to sign out other sessions */
  sessionVersion?: number;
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
  var __ardBenchMongoPromise: Promise<MongoClient> | undefined;
  // eslint-disable-next-line no-var
  var __ardBenchIndexesPromise: Promise<void> | undefined;
}

/**
 * Connection string resolution order:
 * Set MONGODB_URI.
 */
function resolveMongoUri(): string | undefined {
  return process.env.MONGODB_URI;
}

function getMongoClientPromise(): Promise<MongoClient> {
  const uri = resolveMongoUri();
  if (!uri) {
    throw new Error(
      "No MongoDB connection string configured (set MONGODB_URI).",
    );
  }

  if (!globalThis.__ardBenchMongoPromise) {
    const client = new MongoClient(uri, {
      appName: "ard-bench",
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 6000,
    });
    globalThis.__ardBenchMongoPromise = client.connect().catch((err) => {
      globalThis.__ardBenchMongoPromise = undefined;
      throw err;
    });
  }
  return globalThis.__ardBenchMongoPromise;
}

export async function getDb(): Promise<Db> {
  const client = await getMongoClientPromise();
  const dbName = process.env.MONGODB_DB || "ard-bench";
  const db = client.db(dbName);
  await ensureIndexes(db);
  return db;
}

/** Idempotently creates required indexes once per server instance. */
function ensureIndexes(db: Db): Promise<void> {
  if (!globalThis.__ardBenchIndexesPromise) {
    globalThis.__ardBenchIndexesPromise = Promise.all([
      db.collection("users").createIndex({ email: 1 }, { unique: true, name: "email_unique" }),
      db.collection("progress").createIndex({ userId: 1, courseId: 1 }, { unique: true }),
      db.collection("rate_limits").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      db
        .collection("simulations")
        .createIndex({ userId: 1, updatedAt: -1 }, { name: "user_updated" }),
    ])
      .then(() => undefined)
      .catch((err) => {
        globalThis.__ardBenchIndexesPromise = undefined;
        console.error("[ard-bench] index creation failed", err);
      });
  }
  return globalThis.__ardBenchIndexesPromise;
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
