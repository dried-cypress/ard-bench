"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CIRCUIT_PRESETS } from "@/lib/sim/presets";
import { Modal } from "./Modal";

interface Account {
  id: string;
  name: string;
  email: string;
  joined: string | null;
  lastLogin: string | null;
  circuits: number;
  progress: { courseId: string; stepsDone: number; stepsTotal: number }[];
}

const date = (d: string | null) => (d ? d.slice(0, 10) : "Never");
const courseName = (id: string) => CIRCUIT_PRESETS.find((p) => p.id === id)?.name ?? id;

export function AdminModal({ currentUserId, onClose }: { currentUserId: string; onClose: () => void }) {
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/users");
      const data = await res.json();
      if (!res.ok) return setError("Could not load accounts.");
      setAccounts(data.accounts);
      setTotal(data.total);
    } catch {
      setError("Network error. Close this window and try again.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const remove = async (a: Account) => {
    if (!window.confirm(`Delete ${a.email} and all their circuits and progress? This cannot be undone.`)) return;
    const res = await fetch(`/api/admin/users/${a.id}`, { method: "DELETE" }).catch(() => null);
    if (res?.ok) load();
    else setError("Could not delete that account.");
  };

  return (
    <Modal title="Admin" wide onClose={onClose}>
      {error && <p role="alert" className="text-rose-300 mb-2">{error}</p>}
      {!accounts ? (
        !error && <p className="text-slate-400">Loading accounts…</p>
      ) : (
        <div className="overflow-x-auto">
          <p className="text-slate-400 mb-2">
            {total} accounts{total > accounts.length ? `, newest ${accounts.length} shown` : ""}
          </p>
          <table className="w-full text-left">
            <thead className="text-slate-400">
              <tr>
                {["Name", "Email", "Joined", "Last login", "Circuits", "Learning Academy", ""].map((h) => (
                  <th key={h} className="py-2 pr-4 font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {accounts.map((a) => (
                <tr key={a.id} className="border-t border-[#3b3935] align-top">
                  <td className="py-2 pr-4">{a.name}</td>
                  <td className="py-2 pr-4">{a.email}</td>
                  <td className="py-2 pr-4">{date(a.joined)}</td>
                  <td className="py-2 pr-4">{date(a.lastLogin)}</td>
                  <td className="py-2 pr-4">{a.circuits}</td>
                  <td className="py-2 pr-4">
                    {a.progress.length === 0 ? (
                      "Not started"
                    ) : (
                      <details>
                        <summary className="cursor-pointer">{a.progress.length} started</summary>
                        {a.progress.map((p) => (
                          <div key={p.courseId} className="text-slate-400">
                            {courseName(p.courseId)}: step {p.stepsDone} of {p.stepsTotal}
                          </div>
                        ))}
                      </details>
                    )}
                  </td>
                  <td className="py-2">
                    {a.id !== currentUserId && (
                      <button onClick={() => remove(a)} className="text-rose-400 hover:underline cursor-pointer">Delete</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}
