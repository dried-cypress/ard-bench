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

export interface ApiKeyDoc {
  _id?: ObjectId;
  userId: string;
  name: string;
  prefix: string;
  keyHash: string;
  createdAt: Date;
  lastUsedAt: Date | null;
}

declare global {
  // eslint-disable-next-line no-var
  var __fluxbenchMongoPromise: Promise<MongoClient> | undefined;
}

function getMongoClientPromise(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI environment variable is not configured.");
  }

  if (!globalThis.__fluxbenchMongoPromise) {
    const client = new MongoClient(uri, {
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
  return client.db(dbName);
}

export async function getUsersCollection(): Promise<Collection<UserDoc>> {
  const db = await getDb();
  return db.collection<UserDoc>("users");
}

export async function getSimulationsCollection(): Promise<Collection<SimulationDoc>> {
  const db = await getDb();
  return db.collection<SimulationDoc>("simulations");
}

export async function getApiKeysCollection(): Promise<Collection<ApiKeyDoc>> {
  const db = await getDb();
  return db.collection<ApiKeyDoc>("api_keys");
}
