"use client";

import React, { useState } from "react";
import type { CircuitComponent, EnvironmentState, SimTelemetry } from "@/lib/sim/types";

interface PcbSandboxViewProps {
  components: CircuitComponent[];
  telemetry: SimTelemetry;
  env: EnvironmentState;
  onChangeEnv: (patch: Partial<EnvironmentState>) => void;
  projectName: string;
}

export function PcbSandboxView({
  components,
  telemetry,
  env,
  onChangeEnv,
  projectName,
}: PcbSandboxViewProps) {
  const [rotateX, setRotateX] = useState(42);
  const [rotateZ, setRotateZ] = useState(-28);
  const [autoRouted, setAutoRouted] = useState(true);
  const [exportedNote, setExportedNote] = useState<string | null>(null);

  const handleExportBom = () => {
    const bom = components
      .filter((c) => c.placed !== false)
      .map((c) => ({
        ref: c.id.toUpperCase(),
        part: c.label,
        kind: c.kind,
        value: `${c.value}${c.unit}`,
      }));
    const blob = new Blob(
      [JSON.stringify({ project: projectName, drcErrors: telemetry.drcIssues.length, bom }, null, 2)],
      { type: "application/json" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${projectName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-bom.json`;
    a.click();
    URL.revokeObjectURL(url);
    setExportedNote("BOM + Netlist JSON downloaded!");
    setTimeout(() => setExportedNote(null), 2600);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Left/Center: Interactive 3D Matte-Black ENIG PCB Viewport */}
      <section className="lg:col-span-8 rounded-2xl bg-[#141821] border border-[#262c3a] p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-100">3D Interactive PCB Preview</span>
            <span
              className={`px-2 py-0.5 rounded-full font-mono ${
                telemetry.drcIssues.length === 0
                  ? "bg-emerald-500/15 text-emerald-400"
                  : "bg-amber-500/15 text-amber-300"
              }`}
            >
              DRC: {telemetry.drcIssues.length} {telemetry.drcIssues.length === 1 ? "Warning" : "Issues"}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setAutoRouted((v) => !v)}
              className={`px-3 py-1 rounded-xl border font-medium cursor-pointer ${
                autoRouted
                  ? "bg-cyan-500/15 border-cyan-500/40 text-cyan-300"
                  : "bg-[#0d1017] border-[#262c3a] text-slate-400"
              }`}
            >
              {autoRouted ? "✓ Auto-Routed Traces" : "Auto-Route Traces"}
            </button>
            <button
              onClick={handleExportBom}
              className="px-3 py-1 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold cursor-pointer"
            >
              Export Gerber / BOM
            </button>
          </div>
        </div>

        {exportedNote && (
          <div className="text-xs font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3 py-1.5">
            ✓ {exportedNote}
          </div>
        )}

        {/* 3D Perspective Stage */}
        <div
          className="relative flex-1 min-h-[360px] rounded-xl bg-[#0b0e14] border border-[#232938] dot-grid flex items-center justify-center overflow-hidden"
          style={{ perspective: "1000px" }}
        >
          <div
            className="relative w-[360px] sm:w-[440px] h-[250px] sm:h-[290px] rounded-2xl border-2 border-amber-400/50 transition-transform duration-150 shadow-[0_30px_70px_rgba(0,0,0,0.75)]"
            style={{
              background: "linear-gradient(145deg, #12161f 0%, #090c11 100%)",
              transform: `rotateX(${rotateX}deg) rotateZ(${rotateZ}deg)`,
              transformStyle: "preserve-3d",
            }}
          >
            {/* Gold ENIG Mounting Holes */}
            {[
              "top-3 left-3",
              "top-3 right-3",
              "bottom-3 left-3",
              "bottom-3 right-3",
            ].map((pos) => (
              <div
                key={pos}
                className={`absolute ${pos} w-4 h-4 rounded-full border-2 border-amber-400/80 bg-[#07090d]`}
              />
            ))}

            {/* Glowing Active Copper Signal Traces */}
            {autoRouted && (
              <svg viewBox="0 0 440 290" className="absolute inset-0 w-full h-full opacity-85">
                <path d="M 80 145 L 180 145 L 220 110 L 310 110" fill="none" stroke="#22d3ee" strokeWidth="2.5" />
                <path d="M 80 165 L 165 165 L 210 205 L 330 205" fill="none" stroke="#10b981" strokeWidth="2.2" />
                <path d="M 220 75 L 220 225" fill="none" stroke="#f59e0b" strokeWidth="1.8" opacity="0.7" />
                <path d="M 140 55 L 300 55" fill="none" stroke="#eab308" strokeWidth="2" opacity="0.55" />
              </svg>
            )}

            {/* USB-C Port */}
            <div className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-2 w-8 h-14 rounded-r-md bg-slate-300 border border-slate-500 shadow-lg" />

            {/* Central ARM / ESP32 QFN Package */}
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-24 h-24 rounded-lg bg-[#1c212b] border border-slate-500 flex flex-col items-center justify-center shadow-xl">
              <span className="text-[11px] font-mono font-bold text-slate-200">ESP32-S3</span>
              <span className="text-[9px] font-mono text-cyan-400">FLUX-CORE</span>
            </div>

            {/* Live Lit Mini OLED Screen on 3D PCB */}
            <div className="absolute right-6 bottom-6 w-32 h-20 rounded-md bg-blue-950 border border-blue-500/70 p-1.5 shadow-xl">
              <div className="w-full h-full rounded bg-[#020617] p-1.5 flex flex-col justify-between font-mono text-[9px] text-cyan-300">
                <div>TEMP: {env.ambientTempC.toFixed(1)}°C</div>
                <div>LUX: {Math.round(env.lightLux)} lx</div>
                <div className="text-emerald-400">
                  BAT: {env.batteryPct}% • {telemetry.supplyVoltageV.toFixed(1)}V
                </div>
              </div>
            </div>

            {/* Glowing Status LEDs */}
            <div className="absolute left-14 bottom-8 flex gap-2">
              <span className="w-3 h-3 rounded-full bg-emerald-400 shadow-[0_0_12px_#34d399]" />
              <span className="w-3 h-3 rounded-full bg-cyan-400 shadow-[0_0_12px_#22d3ee]" />
              {telemetry.drcIssues.length > 0 && (
                <span className="w-3 h-3 rounded-full bg-amber-400 shadow-[0_0_12px_#fbbf24]" />
              )}
            </div>
          </div>

          {/* Orbit Controls */}
          <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
            <div className="flex items-center gap-3 px-3 py-1.5 rounded-xl bg-[#111520]/90 border border-[#262c3a]">
              <label className="flex items-center gap-1.5 text-slate-400">
                Tilt
                <input
                  type="range"
                  min="10"
                  max="65"
                  value={rotateX}
                  onChange={(e) => setRotateX(Number(e.target.value))}
                  className="w-20 accent-cyan-400 cursor-pointer"
                />
              </label>
              <label className="flex items-center gap-1.5 text-slate-400">
                Orbit
                <input
                  type="range"
                  min="-65"
                  max="65"
                  value={rotateZ}
                  onChange={(e) => setRotateZ(Number(e.target.value))}
                  className="w-20 accent-cyan-400 cursor-pointer"
                />
              </label>
            </div>
            <span className="px-2.5 py-1 rounded-xl bg-[#111520]/90 border border-[#262c3a] text-slate-400">
              ENIG Gold • 4-Layer • {components.length} Parts
            </span>
          </div>
        </div>
      </section>

      {/* Right Sidebar: Interactive Environment & Sensor Sandbox */}
      <aside className="lg:col-span-4 rounded-2xl bg-[#141821] border border-[#262c3a] p-4 space-y-4">
        <div>
          <h3 className="font-semibold text-sm text-slate-100">Environment &amp; Sensor Sandbox</h3>
          <p className="text-xs text-slate-400">
            Drive live physical stimuli directly into the simulated circuit &amp; thermal solver.
          </p>
        </div>

        <div className="space-y-3 text-xs">
          <label className="block space-y-1">
            <div className="flex justify-between font-mono">
              <span className="text-slate-300">🌡️ Ambient Temperature</span>
              <span className="text-amber-300 font-semibold">{env.ambientTempC.toFixed(1)} °C</span>
            </div>
            <input
              type="range"
              min="5"
              max="55"
              step="0.5"
              value={env.ambientTempC}
              onChange={(e) => onChangeEnv({ ambientTempC: Number(e.target.value) })}
              className="w-full accent-amber-400 cursor-pointer"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between font-mono">
              <span className="text-slate-300">☀️ Ambient Light (Lux)</span>
              <span className="text-yellow-300 font-semibold">{Math.round(env.lightLux)} lx</span>
            </div>
            <input
              type="range"
              min="10"
              max="1200"
              step="10"
              value={env.lightLux}
              onChange={(e) => onChangeEnv({ lightLux: Number(e.target.value) })}
              className="w-full accent-yellow-400 cursor-pointer"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between font-mono">
              <span className="text-slate-300">💧 Soil Moisture</span>
              <span className="text-cyan-300 font-semibold">{Math.round(env.soilMoisturePct)}%</span>
            </div>
            <input
              type="range"
              min="5"
              max="95"
              value={env.soilMoisturePct}
              onChange={(e) => onChangeEnv({ soilMoisturePct: Number(e.target.value) })}
              className="w-full accent-cyan-400 cursor-pointer"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between font-mono">
              <span className="text-slate-300">🔋 Supply Battery Level</span>
              <span className="text-emerald-300 font-semibold">
                {env.batteryPct}% ({(3.2 + (env.batteryPct / 100) * 1.0).toFixed(2)} V)
              </span>
            </div>
            <input
              type="range"
              min="10"
              max="100"
              value={env.batteryPct}
              onChange={(e) => onChangeEnv({ batteryPct: Number(e.target.value) })}
              className="w-full accent-emerald-400 cursor-pointer"
            />
          </label>

          {/* IMU Pitch/Roll Gizmo */}
          <div className="rounded-xl bg-[#0d1017] border border-[#262c3a] p-3 space-y-2">
            <div className="flex justify-between font-mono text-slate-300">
              <span>🧭 IMU Tilt / Gravity</span>
              <span className="text-cyan-300">
                P: {env.tiltPitch.toFixed(1)}° • R: {env.tiltRoll.toFixed(1)}°
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="range"
                min="-45"
                max="45"
                step="0.5"
                value={env.tiltPitch}
                onChange={(e) => onChangeEnv({ tiltPitch: Number(e.target.value) })}
                className="w-full accent-cyan-400 cursor-pointer"
              />
              <input
                type="range"
                min="-45"
                max="45"
                step="0.5"
                value={env.tiltRoll}
                onChange={(e) => onChangeEnv({ tiltRoll: Number(e.target.value) })}
                className="w-full accent-violet-400 cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* Live Telemetry Cards */}
        <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#262c3a] font-mono">
          <div className="rounded-xl bg-[#0d1017] border border-[#262c3a] p-2.5">
            <div className="text-[10px] text-slate-400">Total Draw</div>
            <div className="text-lg font-bold text-emerald-400">
              {(telemetry.totalCurrentA * 1000).toFixed(0)} mA
            </div>
          </div>
          <div className="rounded-xl bg-[#0d1017] border border-[#262c3a] p-2.5">
            <div className="text-[10px] text-slate-400">Est. Battery Life</div>
            <div className="text-lg font-bold text-cyan-400">
              {telemetry.estBatteryHours.toFixed(1)} hrs
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
