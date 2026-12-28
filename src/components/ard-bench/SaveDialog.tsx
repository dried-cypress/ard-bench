"use client";

import React, { useEffect, useState } from "react";
import type { AppMode, CircuitComponent, CircuitWire, EnvironmentState } from "@/lib/sim/types";

export interface SavedSimulationItem {
  id: string;
  name: string;
  description: string;
  mode: AppMode;
  presetId: string | null;
  componentCount: number;
  wireCount: number;
  components: CircuitComponent[];
  wires: CircuitWire[];
  firmwareCpp: string;
  firmwarePython: string;
  env?: Partial<EnvironmentState>;
  createdAt: string;
  updatedAt: string;
}

interface SaveDialogProps {
  open: boolean;
  activeSimId: string | null;
  defaultName: string;
  circuit: object;
  onClose: () => void;
  onSaved: (id: string, name: string) => void;
  onDeleted: () => void;
}

export function SaveDialog({ open, activeSimId, defaultName, circuit, onClose, onSaved, onDeleted }: SaveDialogProps) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setName(defaultName);
      setError("");
    }
  }, [open, defaultName]);

  if (!open) return null;

  const run = async (request: () => Promise<Response>, done: (data: { simulation?: { id: string; name: string } }) => void) => {
    setBusy(true);
    setError("");
    try {
      const res = await request();
      const data = await res.json();
      if (!res.ok) return setError(data?.error ?? "Something went wrong.");
      done(data);
      onClose();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const save = (id: string | null) =>
    run(
      () =>
        fetch("/api/simulations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...circuit, id: id ?? undefined, name: name.trim() }),
        }),
      (d) => d.simulation && onSaved(d.simulation.id, d.simulation.name)
    );

  const button = "rounded-xl px-3 py-2 font-semibold cursor-pointer disabled:opacity-50";

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4" onClick={onClose}>
      <form
        className="w-full max-w-sm rounded-2xl bg-[#131823] border border-[#2a3346] p-5 space-y-3 text-xs text-slate-100"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          save(activeSimId);
        }}
      >
        <h2 className="text-base font-bold">Save circuit</h2>
        <input className="w-full rounded-xl bg-[#0b0f17] border border-[#262f42] px-3 py-2" aria-label="Circuit name" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
        {error && <p className="text-rose-300">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={busy} className={`${button} bg-emerald-500 text-slate-950`}>Save</button>
          {activeSimId && (
            <>
              <button type="button" disabled={busy} className={`${button} bg-[#1b2232]`} onClick={() => save(null)}>Save as new</button>
              <button
                type="button"
                disabled={busy}
                className={`${button} text-rose-300`}
                onClick={() => {
                  if (window.confirm("Delete this saved circuit? This cannot be undone."))
                    run(() => fetch(`/api/simulations/${activeSimId}`, { method: "DELETE" }), onDeleted);
                }}
              >
                Delete
              </button>
            </>
          )}
          <button type="button" className={`${button} ml-auto text-slate-400`} onClick={onClose}>Cancel</button>
        </div>
      </form>
    </div>
  );
}
