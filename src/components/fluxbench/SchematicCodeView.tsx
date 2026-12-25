"use client";

import React, { useMemo, useState } from "react";
import type {
  CircuitComponent,
  CircuitWire,
  EnvironmentState,
  SimTelemetry,
} from "@/lib/sim/types";

interface SchematicCodeViewProps {
  components: CircuitComponent[];
  wires: CircuitWire[];
  telemetry: SimTelemetry;
  env: EnvironmentState;
  firmwareCpp: string;
  firmwarePython: string;
  onChangeCpp: (code: string) => void;
  onChangePython: (code: string) => void;
  isSimulating: boolean;
  onToggleSim: () => void;
  onStepSim: () => void;
  simClockSec: number;
}

export function SchematicCodeView({
  components,
  wires,
  telemetry,
  env,
  firmwareCpp,
  firmwarePython,
  onChangeCpp,
  onChangePython,
  isSimulating,
  onToggleSim,
  onStepSim,
  simClockSec,
}: SchematicCodeViewProps) {
  const [lang, setLang] = useState<"cpp" | "python">("cpp");
  const [breakpointLine, setBreakpointLine] = useState<number>(8);
  const [activeLine, setActiveLine] = useState<number>(8);

  const compMap = useMemo(
    () => new Map(components.map((c) => [c.id, c])),
    [components]
  );

  const codeText = lang === "cpp" ? firmwareCpp : firmwarePython;
  const codeLines = codeText.split("\n");

  const handleStep = () => {
    setActiveLine((l) => (l >= codeLines.length ? 1 : l + 1));
    onStepSim();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Left Half: Bi-Directional Synchronized SPICE Schematic */}
      <section className="lg:col-span-6 rounded-2xl bg-[#141821] border border-[#262c3a] p-3.5 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <span className="font-semibold text-slate-100">Synchronized SPICE Schematic</span>
            <span className="ml-2 text-slate-400 font-mono">bi-directional netlist</span>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 font-mono text-[11px]">
            Clock: {simClockSec.toFixed(3)} s
          </span>
        </div>

        <div className="rounded-xl bg-[#0b0e14] border border-[#232938] dot-grid overflow-hidden flex-1">
          <svg viewBox="0 0 640 380" className="w-full h-full min-h-[340px]">
            {/* Orthogonal Schematic Nets */}
            {wires.map((w) => {
              const c1 = compMap.get(w.fromComp);
              const c2 = compMap.get(w.toComp);
              if (!c1 || !c2 || c1.placed === false || c2.placed === false) return null;
              const isHighlighted = w.netName === "PWM_GATE" || w.highlightedByAi;
              const d = `M ${c1.schX} ${c1.schY} L ${c2.schX} ${c1.schY} L ${c2.schX} ${c2.schY}`;
              return (
                <g key={`sch-${w.id}`}>
                  <path
                    d={d}
                    fill="none"
                    stroke={isHighlighted ? "#22d3ee" : "#38bdf8"}
                    strokeWidth={isHighlighted ? 2.8 : 1.7}
                    opacity={isHighlighted ? 1 : 0.6}
                  />
                  <circle cx={c2.schX} cy={c1.schY} r="2.5" fill="#22d3ee" />
                </g>
              );
            })}

            {/* Crisp Schematic Symbols + Live Operating Point Badges */}
            {components.map((c) => {
              if (c.placed === false) return null;
              const st = telemetry.componentStats[c.id];
              return (
                <g key={`sch-c-${c.id}`} transform={`translate(${c.schX}, ${c.schY})`}>
                  {c.kind === "mcu" ? (
                    <g>
                      <rect x="-46" y="-42" width="92" height="84" rx="6" fill="#161d2b" stroke="#38bdf8" strokeWidth="1.8" />
                      <text x="0" y="-6" textAnchor="middle" fill="#f1f5f9" fontSize="10" fontWeight="700" fontFamily="monospace">
                        {c.label}
                      </text>
                      <text x="0" y="10" textAnchor="middle" fill="#22d3ee" fontSize="8.5" fontFamily="monospace">
                        {st?.stateLabel ?? "MCU"}
                      </text>
                    </g>
                  ) : c.kind === "resistor" ? (
                    <g>
                      <rect x="-24" y="-10" width="48" height="20" rx="3" fill="#0f172a" stroke="#cbd5e1" strokeWidth="1.6" />
                      <path d="M -18 0 L -12 -6 L -6 6 L 0 -6 L 6 6 L 12 -6 L 18 0" fill="none" stroke="#38bdf8" strokeWidth="1.6" />
                    </g>
                  ) : c.kind === "ground" ? (
                    <g>
                      <line x1="0" y1="-10" x2="0" y2="0" stroke="#94a3b8" strokeWidth="2" />
                      <line x1="-12" y1="0" x2="12" y2="0" stroke="#94a3b8" strokeWidth="2" />
                      <line x1="-7" y1="5" x2="7" y2="5" stroke="#94a3b8" strokeWidth="2" />
                      <line x1="-3" y1="10" x2="3" y2="10" stroke="#94a3b8" strokeWidth="2" />
                    </g>
                  ) : (
                    <g>
                      <circle r="18" fill="#111827" stroke={st?.soaWarning ? "#f59e0b" : "#64748b"} strokeWidth="1.8" />
                      <text x="0" y="4" textAnchor="middle" fill="#e2e8f0" fontSize="9" fontFamily="monospace" fontWeight="700">
                        {c.kind.toUpperCase().slice(0, 4)}
                      </text>
                    </g>
                  )}

                  <text
                    x="0"
                    y={c.kind === "mcu" ? 56 : 30}
                    textAnchor="middle"
                    fill="#94a3b8"
                    fontSize="9.5"
                    fontFamily="monospace"
                  >
                    {c.label}
                  </text>

                  {st && c.kind !== "ground" && (
                    <g transform={`translate(0, ${c.kind === "mcu" ? -54 : -28})`}>
                      <rect x="-34" y="-9" width="68" height="16" rx="4" fill="#0d2538" stroke="#22d3ee" strokeWidth="0.9" />
                      <text x="0" y="2" textAnchor="middle" fill="#67e8f9" fontSize="8.5" fontFamily="monospace">
                        {st.nodeVPos.toFixed(2)}V • {(st.currentA * 1000).toFixed(0)}mA
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </section>

      {/* Right Half: Firmware Editor + Breakpoint Debugger + MCU Live State */}
      <section className="lg:col-span-6 flex flex-col gap-3">
        {/* Code Editor Card */}
        <div className="rounded-2xl bg-[#141821] border border-[#262c3a] p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="inline-flex rounded-lg bg-[#0d1017] border border-[#262c3a] p-0.5 font-mono">
              <button
                onClick={() => setLang("cpp")}
                className={`px-2.5 py-1 rounded-md cursor-pointer ${
                  lang === "cpp" ? "bg-cyan-500/20 text-cyan-300 font-semibold" : "text-slate-400"
                }`}
              >
                firmware.ino (C++)
              </button>
              <button
                onClick={() => setLang("python")}
                className={`px-2.5 py-1 rounded-md cursor-pointer ${
                  lang === "python" ? "bg-cyan-500/20 text-cyan-300 font-semibold" : "text-slate-400"
                }`}
              >
                main.py (MicroPython)
              </button>
            </div>

            <div className="flex items-center gap-1.5 font-mono text-[11px]">
              <span
                className={`px-2 py-0.5 rounded-full ${
                  isSimulating
                    ? "bg-emerald-500/15 text-emerald-400"
                    : "bg-amber-500/15 text-amber-300"
                }`}
              >
                {isSimulating ? "Running" : `Paused @ L${breakpointLine}`}
              </span>
              <button
                onClick={handleStep}
                className="px-2 py-1 rounded-lg bg-[#1d2433] hover:bg-[#273145] border border-[#2f394e] text-slate-200 cursor-pointer"
              >
                Step Over
              </button>
              <button
                onClick={onToggleSim}
                className="px-2 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-300 cursor-pointer"
              >
                {isSimulating ? "Pause" : "Continue"}
              </button>
            </div>
          </div>

          {/* Interactive Breakpoint Gutter + Editable Code */}
          <div className="rounded-xl bg-[#0a0d13] border border-[#232938] p-2.5 font-mono text-xs overflow-x-auto space-y-0.5">
            {codeLines.map((line, i) => {
              const ln = i + 1;
              const hasBp = breakpointLine === ln;
              const isCur = !isSimulating && activeLine === ln;
              return (
                <div
                  key={ln}
                  onClick={() => {
                    setBreakpointLine(ln);
                    setActiveLine(ln);
                  }}
                  className={`flex items-center gap-2 px-1.5 py-0.5 rounded cursor-pointer ${
                    isCur ? "bg-amber-500/20 border-l-2 border-amber-400" : "hover:bg-slate-800/40"
                  }`}
                >
                  <span className="w-3 text-center select-none">
                    {hasBp ? <span className="inline-block w-2.5 h-2.5 rounded-full bg-rose-500" /> : ""}
                  </span>
                  <span className="w-5 text-right text-slate-500 select-none">{ln}</span>
                  <span className="text-slate-200 whitespace-pre">{line || " "}</span>
                </div>
              );
            })}
          </div>

          <details className="text-xs text-slate-400">
            <summary className="cursor-pointer hover:text-cyan-300">Edit Firmware Source</summary>
            <textarea
              value={codeText}
              onChange={(e) =>
                lang === "cpp" ? onChangeCpp(e.target.value) : onChangePython(e.target.value)
              }
              rows={5}
              className="mt-2 w-full rounded-xl bg-[#0a0d13] border border-[#262c3a] p-2.5 font-mono text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
            />
          </details>
        </div>

        {/* Live MCU Pin State & Watch Inspector */}
        <div className="rounded-2xl bg-[#141821] border border-[#262c3a] p-3.5 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-100">MCU Live State &amp; Watch Variables</span>
            <span className="font-mono text-slate-400">SRAM: 42.1% • 115200 baud</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
            {telemetry.mcuPins.map((pin) => (
              <div
                key={pin.pin}
                className="rounded-xl bg-[#0d1017] border border-[#262c3a] p-2 space-y-1"
              >
                <div className="flex items-center justify-between text-[10px] text-slate-400">
                  <span>{pin.pin}</span>
                  <span className="text-cyan-400">{pin.mode}</span>
                </div>
                <div className="font-semibold text-slate-100 truncate">{pin.value}</div>
                <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-cyan-400 transition-all"
                    style={{ width: `${Math.round(pin.level * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs font-mono">
            <div className="rounded-xl bg-[#0d1017] border border-[#262c3a] p-2">
              <div className="text-[10px] text-slate-400">tempC (float)</div>
              <div className="text-amber-300 font-semibold">{env.ambientTempC.toFixed(1)} °C</div>
            </div>
            <div className="rounded-xl bg-[#0d1017] border border-[#262c3a] p-2">
              <div className="text-[10px] text-slate-400">supplyV (float)</div>
              <div className="text-cyan-300 font-semibold">{telemetry.supplyVoltageV.toFixed(2)} V</div>
            </div>
            <div className="rounded-xl bg-[#0d1017] border border-[#262c3a] p-2">
              <div className="text-[10px] text-slate-400">totalDraw (mA)</div>
              <div className="text-emerald-300 font-semibold">
                {(telemetry.totalCurrentA * 1000).toFixed(1)} mA
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
