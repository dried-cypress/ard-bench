import { ObjectId } from "mongodb";
import { notFound } from "next/navigation";
import { getSessionUser } from "@/lib/server/auth";
import {
  getProgressCollection,
  getSimulationsCollection,
  getUsersCollection,
} from "@/lib/server/mongodb";
import { DeleteUserButton } from "./DeleteUserButton";
import { ACADEMY_CURRICULUM } from "@/lib/sim/academyCurriculum";
import { CIRCUIT_PRESETS } from "@/lib/sim/presets";

export const dynamic = "force-dynamic";
export const metadata = { title: "ard-bench Admin", robots: { index: false } };

const date = (d?: Date) => (d ? d.toISOString().slice(0, 10) : "–");
const courseName = (id: string) => CIRCUIT_PRESETS.find((p) => p.id === id)?.name ?? id;

export default async function AdminPage() {
  const session = await getSessionUser();
  if (!session || !ObjectId.isValid(session.id)) notFound();
  const users = await getUsersCollection();
  // Role is read from the database on every request, so removing it takes effect at once
  const me = await users.findOne({ _id: new ObjectId(session.id) });
  if (me?.role !== "admin") notFound();

  const [accounts, total, circuits, progress] = await Promise.all([
    users.find({}, { projection: { passwordHash: 0 } }).sort({ createdAt: -1 }).limit(500).toArray(),
    users.countDocuments(),
    (await getSimulationsCollection())
      .aggregate<{ _id: string; n: number }>([{ $group: { _id: "$userId", n: { $sum: 1 } } }])
      .toArray(),
    (await getProgressCollection()).find().toArray(),
  ]);

  const circuitCount = new Map(circuits.map((c) => [c._id, c.n]));
  const courseTotal = Object.keys(ACADEMY_CURRICULUM).length;

  return (
    <main className="h-screen overflow-auto bg-slate-950 text-slate-100 p-6">
      <h1 className="text-xl font-bold">ard-bench Admin</h1>
      <p className="text-sm text-slate-400 mb-4">
        {total} accounts, {circuits.reduce((sum, c) => sum + c.n, 0)} saved circuits
        {total > accounts.length ? ` (newest ${accounts.length} shown)` : ""}
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="text-slate-400">
            <tr>
              {["Name", "Email", "Joined", "Last login", "Circuits", "Learning Academy", ""].map((h) => (
                <th key={h} className="py-2 pr-4 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {accounts.map((u) => {
              const id = u._id.toHexString();
              const mine = progress.filter((p) => p.userId === id);
              const finished = mine.filter((p) => p.stepsDone >= p.stepsTotal).length;
              return (
                <tr key={id} className="border-t border-slate-800 align-top">
                  <td className="py-2 pr-4">{u.name}</td>
                  <td className="py-2 pr-4">{u.email}</td>
                  <td className="py-2 pr-4">{date(u.createdAt)}</td>
                  <td className="py-2 pr-4">{date(u.lastLoginAt)}</td>
                  <td className="py-2 pr-4">{circuitCount.get(id) ?? 0}</td>
                  <td className="py-2 pr-4">
                    {mine.length === 0 ? (
                      <span className="text-slate-500">Not started</span>
                    ) : (
                      <details>
                        <summary className="cursor-pointer">
                          {finished}/{courseTotal} finished, {mine.length - finished} in progress
                        </summary>
                        <ul className="mt-1 text-slate-400">
                          {mine.map((p) => (
                            <li key={p.courseId}>
                              {courseName(p.courseId)}: step {p.stepsDone} of {p.stepsTotal}
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </td>
                  <td className="py-2">{id !== session.id && <DeleteUserButton id={id} email={u.email} />}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </main>
  );
}
