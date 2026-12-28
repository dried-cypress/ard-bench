import { ObjectId } from "mongodb";
import { getDb } from "./mongodb";

/** Removes everything held about a user. The account goes last so a failed run can be retried. */
export async function deleteAccount(userId: string): Promise<void> {
  const db = await getDb();
  for (const name of ["simulations", "progress", "api_keys"]) {
    await db.collection(name).deleteMany({ userId });
  }
  await db.collection("users").deleteOne({ _id: new ObjectId(userId) });
}
