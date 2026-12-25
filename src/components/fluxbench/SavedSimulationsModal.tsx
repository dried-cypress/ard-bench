"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Cloud, FolderOpen, Plus, RefreshCw, Save, Trash2, X } from "lucide-react";
import type {
  AppMode,
  CircuitComponent,
  CircuitWire,
  EnvironmentState,
} from "@/lib/sim/types";
import type { AuthUser } from "./AuthModal";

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

interface SavedSimulationsModalProps {
  open: boolean;
  user: AuthUser | null;
  activeSimId: string | null;
  activeSimName: string;
  currentMode: AppMode;
  currentPresetId: string;
  components: CircuitComponent[];
  wires: CircuitWire[];
  firmwareCpp: string;
  firmwarePython: string;
  env: EnvironmentState;
  onClose: () => void;
  onRequireAuth: () => void;
  onSaved: (id: string, name: string) => void;
  onLoadSimulation: (sim: SavedSimulationItem) => void;
  onDeletedActive: () => void;
}

export function SavedSimulationsModal({
  open,
  user,
  activeSimId,
  activeSimName,
  currentMode,
  currentPresetId,
  components,
  wires,
  firmwareCpp,
  firmwarePython,
  env,
  onClose,
  onRequireAuth,
  onSaved,
  onLoadSimulation,
  onDeletedActive,
}: SavedSimulationsModalProps) {
  const [simulations, setSimulations] = useState<SavedSimulationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState(activeSimName || "My Breadboard Circuit");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName(activeSimName || "My Breadboard Circuit");
      setError(null);
      setStatusMsg(null);
    }
  }, [open, activeSimName]);

  const fetchList = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/simulations");
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Could not load simulations.");
        return;
      }
      setSimulations(data.simulations ?? []);
    } catch {
      setError("Failed to connect to MongoDB API.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (open && user) {
      fetchList();
    }
  }, [open, user, fetchList]);

  if (!open) return null;

  const handleSave = async (overwriteExisting: boolean) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Please enter a name for your simulation.");
      return;
    }
    setSaving(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/simulations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: overwriteExisting && activeSimId ? activeSimId : undefined,
          name: trimmed,
          description,
          mode: currentMode,
          presetId: currentPresetId,
          components,
          wires,
          firmwareCpp,
          firmwarePython,
          env,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Save failed.");
        return;
      }
      onSaved(data.simulation.id, data.simulation.name);
      setStatusMsg(
        overwriteExisting && activeSimId
          ? `Updated "${data.simulation.name}" in MongoDB!`
          : `Saved "${data.simulation.name}" to MongoDB!`
      );
      setDescription("");
      await fetchList();
    } catch {
      setError("Network error while saving.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    try {
      const res = await fetch(`/api/simulations/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json();
        setError(data?.error ?? "Could not delete simulation.");
        return;
      }
      setSimulations((prev) => prev.filter((s) => s.id !== id));
      if (id === activeSimId) onDeletedActive();
    } catch {
      setError("Network error while deleting.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] rounded-2xl bg-[#131823] border border-[#2a3346] shadow-2xl flex flex-col overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#232b3b] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 flex items-center justify-center">
              <Cloud className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold">My Cloud Simulations (MongoDB)</h2>
              <p className="text-[11px] text-slate-400">
                {user
                  ? `Signed in as ${user.name} (${user.email})`
                  : "Sign in or create a free account to store your circuits in MongoDB"}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {!user ? (
            <div className="rounded-2xl bg-[#0d111a] border border-cyan-500/35 p-6 text-center space-y-3">
              <div className="text-sm font-bold text-cyan-300">
                Sign in to save &amp; sync your simulations
              </div>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Your breadboard layout, components, custom wires, and C++/MicroPython firmware are
                stored securely under your account in MongoDB.
              </p>
              <button
                onClick={onRequireAuth}
                className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs cursor-pointer"
              >
                Sign In / Create Account
              </button>
            </div>
          ) : (
            <>
              {/* Save Current Circuit Card */}
              <div className="rounded-2xl bg-[#0d111a] border border-[#262f42] p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-cyan-300">Save Current Workbench</span>
                  <span className="font-mono text-[10px] text-slate-400">
                    {components.length} parts • {wires.length} wires
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Simulation Name (e.g. 555 LED Flasher)"
                    maxLength={100}
                    className="rounded-xl bg-[#131823] border border-[#2a3346] px-3 py-2 text-slate-100 focus:outline-none focus:border-cyan-400"
                  />
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Optional short note..."
                    maxLength={200}
                    className="rounded-xl bg-[#131823] border border-[#2a3346] px-3 py-2 text-slate-100 focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {activeSimId && (
                    <button
                      onClick={() => handleSave(true)}
                      disabled={saving}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{saving ? "Saving..." : "Update Existing Save"}</span>
                    </button>
                  )}
                  <button
                    onClick={() => handleSave(false)}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{saving ? "Saving..." : "Save as New Simulation"}</span>
                  </button>
                </div>

                {statusMsg && (
                  <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/40 px-3 py-1.5 text-emerald-300">
                    ✓ {statusMsg}
                  </div>
                )}
                {error && (
                  <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-3 py-1.5 text-rose-300">
                    {error}
                  </div>
                )}
              </div>

              {/* Saved List */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-200">
                    Saved Simulations ({simulations.length})
                  </span>
                  <button
                    onClick={fetchList}
                    disabled={loading}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-cyan-300 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
                    <span>Refresh</span>
                  </button>
                </div>

                {loading && simulations.length === 0 ? (
                  <div className="text-xs text-slate-400 py-6 text-center">
                    Loading your saved circuits from MongoDB...
                  </div>
                ) : simulations.length === 0 ? (
                  <div className="rounded-xl bg-[#0d111a] border border-dashed border-[#2a3346] p-6 text-center text-xs text-slate-400">
                    No saved simulations yet. Give your circuit a name above and click{" "}
                    <strong className="text-cyan-300">Save as New Simulation</strong>!
                  </div>
                ) : (
                  <div className="space-y-2">
                    {simulations.map((sim) => {
                      const isActive = sim.id === activeSimId;
                      return (
                        <div
                          key={sim.id}
                          className={`rounded-xl p-3 border flex flex-wrap items-center justify-between gap-3 transition ${
                            isActive
                              ? "bg-cyan-500/10 border-cyan-400/50"
                              : "bg-[#0d111a] border-[#232b3b] hover:border-slate-600"
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-xs text-slate-100 truncate">
                                {sim.name}
                              </span>
                              {isActive && (
                                <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300">
                                  LOADED
                                </span>
                              )}
                            </div>
                            {sim.description && (
                              <p className="text-[11px] text-slate-400 truncate mt-0.5">
                                {sim.description}
                              </p>
                            )}
                            <div className="text-[10px] font-mono text-slate-500 mt-1">
                              {sim.componentCount} parts • {sim.wireCount} wires • Saved{" "}
                              {new Date(sim.updatedAt).toLocaleString()}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 text-xs shrink-0">
                            <button
                              onClick={() => {
                                onLoadSimulation(sim);
                                onClose();
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 font-semibold cursor-pointer"
                            >
                              <FolderOpen className="w-3.5 h-3.5" />
                              <span>Load</span>
                            </button>
                            <button
                              onClick={() => handleDelete(sim.id)}
                              title="Delete simulation from MongoDB"
                              className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
