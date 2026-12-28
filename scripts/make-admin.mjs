// Usage: node --env-file=.env.local scripts/make-admin.mjs you@example.com
import { MongoClient } from "mongodb";

const email = process.argv[2]?.trim().toLowerCase();
const uri = process.env.FLUXBENCH_MONGODB_URI || process.env.MONGODB_URI;
if (!email || !uri) {
  console.error("Give an email address, and set MONGODB_URI.");
  process.exit(1);
}
const client = new MongoClient(uri);
try {
  const users = client.db(process.env.MONGODB_DB || "fluxbench").collection("users");
  const res = await users.updateOne({ email }, { $set: { role: "admin" } });
  console.log(res.matchedCount ? `${email} is now an admin.` : "No account with that email. Sign up first.");
} finally {
  await client.close();
}
