"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import type {
  CircuitComponent,
  CircuitWire,
  EnvironmentState,
  LiveCodeOverrides,
  SimTelemetry,
} from "@/lib/sim/types";

interface SchematicCodeViewProps {
  components: CircuitComponent[];
  wires: CircuitWire[];
  telemetry: SimTelemetry;
  env: EnvironmentState;
  firmwareCpp: string;
  firmwarePython: string;
  activeLang: "cpp" | "python";
  onChangeLang: (lang: "cpp" | "python") => void;
  codeOverrides: LiveCodeOverrides;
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
  activeLang,
  onChangeLang,
  codeOverrides,
  onChangeCpp,
  onChangePython,
  isSimulating,
  onToggleSim,
  onStepSim,
  simClockSec,
}: SchematicCodeViewProps) {
  const [editMode, setEditMode] = useState(true);
  const [breakpointLine, setBreakpointLine] = useState<number>(8);
  const [activeLine, setActiveLine] = useState<number>(8);
  const [highlightedPin, setHighlightedPin] = useState<string>("GPIO4");
  const plotterRef = useRef<HTMLCanvasElement | null>(null);
  const lang = activeLang;

  const compMap = useMemo(
    () => new Map(components.map((c) => [c.id, c])),
    [components]
  );

  // Live Serial Plotter <canvas>
  useEffect(() => {
    const canvas = plotterRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    const w = rect.width;
    const h = rect.height;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(0, (h / 4) * i);
      ctx.lineTo(w, (h / 4) * i);
      ctx.stroke();
    }

    const drawTrace = (arr: number[], color: string, maxV: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      arr.forEach((v, i) => {
        const x = (i / Math.max(1, arr.length - 1)) * w;
        const y = h - 10 - (Math.min(maxV, Math.max(0, v)) / maxV) * (h - 20);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    };

    const vmax = Math.max(3.6, telemetry.supplyVoltageV * 1.15);
    drawTrace(telemetry.waveforms.ch1Pwm, "#22d3ee", vmax);
    drawTrace(telemetry.waveforms.ch2Analog, "#10b981", vmax);

    ctx.restore();
  }, [telemetry]);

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
            <span className="ml-2 text-slate-400 font-mono">IEEE Symbols • Live Nets</span>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 font-mono text-[11px]">
            Clock: {simClockSec.toFixed(3)} s
          </span>
        </div>

        <div className="rounded-xl bg-[#0b0e14] border border-[#232938] dot-grid overflow-hidden flex-1">
          <svg viewBox="0 0 640 380" className="w-full h-full min-h-[360px]">
            {/* Orthogonal Schematic Nets */}
            {wires.map((w) => {
              const c1 = compMap.get(w.fromComp);
              const c2 = compMap.get(w.toComp);
              if (!c1 || !c2 || c1.placed === false || c2.placed === false) return null;
              const isHighlighted =
                (highlightedPin === "GPIO4" && w.netName === "PWM_GATE") ||
                (highlightedPin === "ADC0" && w.netName === "ADC0") ||
                w.highlightedByAi;
              const d = `M ${c1.schX} ${c1.schY} L ${c2.schX} ${c1.schY} L ${c2.schX} ${c2.schY}`;
              return (
                <g key={`sch-${w.id}`}>
                  {isHighlighted && (
                    <path d={d} fill="none" stroke="#22d3ee" strokeWidth="6" opacity="0.22" />
                  )}
                  <path
                    d={d}
                    fill="none"
                    stroke={isHighlighted ? "#22d3ee" : "#38bdf8"}
                    strokeWidth={isHighlighted ? 2.6 : 1.5}
                    opacity={isHighlighted ? 1 : 0.55}
                  />
                  <circle cx={c2.schX} cy={c1.schY} r="2.5" fill="#22d3ee" />
                </g>
              );
            })}

            {/* Authentic IEEE Electronic Schematic Symbols */}
            {components.map((c) => {
              if (c.placed === false) return null;
              const st = telemetry.componentStats[c.id];
              return (
                <g key={`sch-c-${c.id}`} transform={`translate(${c.schX}, ${c.schY})`}>
                  {(c.kind === "mcu" || c.kind === "rpi_pico" || c.kind === "arduino_uno") && (
                    <g>
                      <rect x="-48" y="-44" width="96" height="88" rx="6" fill="#131a28" stroke="#38bdf8" strokeWidth="1.8" />
                      <text x="0" y="-8" textAnchor="middle" fill="#f1f5f9" fontSize="10" fontWeight="700" fontFamily="monospace">
                        {c.label}
                      </text>
                      <text x="0" y="10" textAnchor="middle" fill="#22d3ee" fontSize="8.5" fontFamily="monospace">
                        {st?.stateLabel ?? "MCU"}
                      </text>
                    </g>
                  )}

                  {c.kind === "resistor" && (
                    <g>
                      <rect x="-24" y="-10" width="48" height="20" fill="#0b0e14" />
                      <path
                        d="M -24 0 L -16 0 L -12 -8 L -6 8 L 0 -8 L 6 8 L 12 -8 L 16 0 L 24 0"
                        fill="none"
                        stroke="#38bdf8"
                        strokeWidth="2"
                      />
                    </g>
                  )}

                  {c.kind === "capacitor" && (
                    <g>
                      <rect x="-18" y="-14" width="36" height="28" fill="#0b0e14" />
                      <line x1="-22" y1="0" x2="-5" y2="0" stroke="#38bdf8" strokeWidth="1.8" />
                      <line x1="-5" y1="-13" x2="-5" y2="13" stroke="#22d3ee" strokeWidth="2.4" />
                      <line x1="5" y1="-13" x2="5" y2="13" stroke="#22d3ee" strokeWidth="2.4" />
                      <line x1="5" y1="0" x2="22" y2="0" stroke="#38bdf8" strokeWidth="1.8" />
                    </g>
                  )}

                  {c.kind === "inductor" && (
                    <g>
                      <rect x="-24" y="-12" width="48" height="24" fill="#0b0e14" />
                      <path
                        d="M -24 0 Q -18 -14, -12 0 Q -6 -14, 0 0 Q 6 -14, 12 0 Q 18 -14, 24 0"
                        fill="none"
                        stroke="#f59e0b"
                        strokeWidth="2"
                      />
                    </g>
                  )}

                  {c.kind === "led" && (
                    <g>
                      <rect x="-18" y="-14" width="36" height="28" fill="#0b0e14" />
                      <polygon
                        points="-10,-10 -10,10 10,0"
                        fill={st && st.litIntensity > 0.2 ? "#10b981" : "none"}
                        stroke="#34d399"
                        strokeWidth="1.8"
                      />
                      <line x1="10" y1="-10" x2="10" y2="10" stroke="#34d399" strokeWidth="2" />
                      <line x1="-2" y1="-12" x2="5" y2="-19" stroke="#fde047" strokeWidth="1.3" />
                      <line x1="5" y1="-10" x2="12" y2="-17" stroke="#fde047" strokeWidth="1.3" />
                    </g>
                  )}

                  {c.kind === "mosfet" && (
                    <g>
                      <circle r="20" fill="#111827" stroke={st?.soaWarning ? "#f59e0b" : "#38bdf8"} strokeWidth="1.6" />
                      <line x1="-10" y1="-10" x2="-10" y2="10" stroke="#e2e8f0" strokeWidth="2" />
                      <line x1="-4" y1="-11" x2="-4" y2="11" stroke="#22d3ee" strokeWidth="2" strokeDasharray="5 3" />
                      <line x1="-4" y1="-8" x2="12" y2="-8" stroke="#e2e8f0" strokeWidth="1.6" />
                      <line x1="-4" y1="8" x2="12" y2="8" stroke="#e2e8f0" strokeWidth="1.6" />
                      <line x1="-18" y1="0" x2="-10" y2="0" stroke="#f59e0b" strokeWidth="1.8" />
                    </g>
                  )}

                  {(c.kind === "vsource" ||
                    c.kind === "battery_aa" ||
                    c.kind === "battery_4aa" ||
                    c.kind === "battery_coin" ||
                    c.kind === "battery_lipo" ||
                    c.kind === "battery_9v" ||
                    c.kind === "battery_car" ||
                    c.kind === "solar_panel") && (
                    <g>
                      <rect x="-18" y="-16" width="36" height="32" fill="#0b0e14" />
                      <line x1="-22" y1="0" x2="-6" y2="0" stroke="#38bdf8" strokeWidth="1.8" />
                      <line x1="-6" y1="-14" x2="-6" y2="14" stroke="#22d3ee" strokeWidth="2.4" />
                      <line x1="4" y1="-8" x2="4" y2="8" stroke="#f59e0b" strokeWidth="3.2" />
                      <line x1="4" y1="0" x2="22" y2="0" stroke="#38bdf8" strokeWidth="1.8" />
                      <text x="-11" y="-14" fill="#22d3ee" fontSize="9" fontWeight="700">+</text>
                    </g>
                  )}

                  {(c.kind === "diode" || c.kind === "zener") && (
                    <g>
                      <rect x="-18" y="-12" width="36" height="24" fill="#0b0e14" />
                      <polygon points="-10,-9 -10,9 10,0" fill="none" stroke={c.kind === "zener" ? "#f97316" : "#38bdf8"} strokeWidth="1.8" />
                      <line x1="10" y1="-9" x2="10" y2="9" stroke="#e2e8f0" strokeWidth="2.2" />
                      {c.kind === "zener" && (
                        <>
                          <line x1="6" y1="-11" x2="10" y2="-9" stroke="#e2e8f0" strokeWidth="2" />
                          <line x1="10" y1="9" x2="14" y2="11" stroke="#e2e8f0" strokeWidth="2" />
                        </>
                      )}
                    </g>
                  )}

                  {c.kind === "fuse" && (
                    <g>
                      <rect x="-22" y="-10" width="44" height="20" fill="#0b0e14" />
                      <rect x="-16" y="-7" width="32" height="14" rx="3" fill="none" stroke={st?.fuseTripped ? "#ef4444" : "#f59e0b"} strokeWidth="1.6" />
                      <path d="M -22 0 Q -8 -7, 0 0 Q 8 7, 22 0" fill="none" stroke={st?.fuseTripped ? "#ef4444" : "#38bdf8"} strokeWidth="1.8" />
                    </g>
                  )}

                  {(c.kind === "logic_and" || c.kind === "logic_or" || c.kind === "logic_not" || c.kind === "logic_xor") && (
                    <g>
                      <rect x="-20" y="-14" width="40" height="28" rx="6" fill="#111827" stroke="#10b981" strokeWidth="1.8" />
                      <text x="0" y="4" textAnchor="middle" fill="#34d399" fontSize="9.5" fontWeight="800" fontFamily="monospace">
                        {c.kind.replace("logic_", "").toUpperCase()}
                      </text>
                    </g>
                  )}

                  {c.kind === "switch" && (
                    <g>
                      <rect x="-20" y="-12" width="40" height="24" fill="#0b0e14" />
                      <circle cx="-12" cy="0" r="3" fill="#22d3ee" />
                      <circle cx="12" cy="0" r="3" fill="#22d3ee" />
                      <line
                        x1="-10"
                        y1="0"
                        x2="12"
                        y2={c.params?.closed !== false ? "0" : "-11"}
                        stroke="#10b981"
                        strokeWidth="2.2"
                      />
                    </g>
                  )}

                  {c.kind === "opamp" && (
                    <g>
                      <polygon points="-18,-18 -18,18 20,0" fill="#111827" stroke="#22d3ee" strokeWidth="1.8" />
                      <text x="-11" y="-4" fill="#cbd5e1" fontSize="9" fontWeight="700">+</text>
                      <text x="-11" y="10" fill="#cbd5e1" fontSize="9" fontWeight="700">−</text>
                    </g>
                  )}

                  {c.kind === "ground" && (
                    <g>
                      <line x1="0" y1="-10" x2="0" y2="0" stroke="#94a3b8" strokeWidth="2" />
                      <line x1="-13" y1="0" x2="13" y2="0" stroke="#94a3b8" strokeWidth="2" />
                      <line x1="-8" y1="5" x2="8" y2="5" stroke="#94a3b8" strokeWidth="2" />
                      <line x1="-3" y1="10" x2="3" y2="10" stroke="#94a3b8" strokeWidth="2" />
                    </g>
                  )}

                  {![
                    "mcu",
                    "rpi_pico",
                    "arduino_uno",
                    "resistor",
                    "capacitor",
                    "inductor",
                    "led",
                    "mosfet",
                    "vsource",
                    "battery_aa",
                    "battery_4aa",
                    "battery_coin",
                    "battery_lipo",
                    "battery_9v",
                    "solar_panel",
                    "diode",
                    "zener",
                    "fuse",
                    "logic_and",
                    "logic_or",
                    "logic_not",
                    "logic_xor",
                    "switch",
                    "opamp",
                    "ground",
                  ].includes(c.kind) && (
                    <g>
                      <rect x="-24" y="-14" width="48" height="28" rx="6" fill="#111827" stroke="#64748b" strokeWidth="1.6" />
                      <text x="0" y="4" textAnchor="middle" fill="#e2e8f0" fontSize="8.5" fontFamily="monospace" fontWeight="700">
                        {c.kind.toUpperCase().slice(0, 5)}
                      </text>
                    </g>
                  )}

                  <text
                    x="0"
                    y={c.kind === "mcu" ? 56 : 31}
                    textAnchor="middle"
                    fill="#94a3b8"
                    fontSize="9.5"
                    fontFamily="monospace"
                  >
                    {c.label}
                  </text>

                  {st && c.kind !== "ground" && (
                    <g transform={`translate(0, ${c.kind === "mcu" ? -56 : -28})`}>
                      <rect x="-36" y="-9" width="72" height="16" rx="4" fill="#0d2538" stroke="#22d3ee" strokeWidth="0.9" />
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

      {/* Right Half: Code Editor + Breakpoint Debugger + MCU Live State & Serial Plotter */}
      <section className="lg:col-span-6 flex flex-col gap-3">
        <div className="rounded-2xl bg-[#141821] border border-[#262c3a] p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="inline-flex rounded-lg bg-[#0d1017] border border-[#262c3a] p-0.5 font-mono">
              <button
                onClick={() => onChangeLang("cpp")}
                className={`px-2.5 py-1 rounded-md cursor-pointer ${
                  lang === "cpp" ? "bg-cyan-500/20 text-cyan-300 font-semibold" : "text-slate-400"
                }`}
              >
                firmware.ino (C++)
              </button>
              <button
                onClick={() => onChangeLang("python")}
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

          {/* Live Firmware Execution Status Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
            <span
              className={`px-2.5 py-1 rounded-lg border ${
                codeOverrides.errors.length > 0
                  ? "bg-rose-500/15 border-rose-500/40 text-rose-300"
                  : "bg-emerald-500/12 border-emerald-500/35 text-emerald-300"
              }`}
            >
              ⚡ {codeOverrides.parsedSummary}
            </span>
            <button
              onClick={() => setEditMode((m) => !m)}
              className="px-2.5 py-1 rounded-lg bg-[#1b2232] hover:bg-[#253048] border border-[#2f3b54] text-cyan-300 cursor-pointer"
            >
              {editMode ? "View Breakpoints" : "Edit Live Code"}
            </button>
          </div>

          {editMode ? (
            <div className="space-y-1.5">
              <textarea
                value={codeText}
                onChange={(e) =>
                  lang === "cpp" ? onChangeCpp(e.target.value) : onChangePython(e.target.value)
                }
                rows={10}
                spellCheck={false}
                className="w-full rounded-xl bg-[#0a0d13] border border-cyan-500/35 p-3 font-mono text-xs text-slate-100 leading-relaxed focus:outline-none focus:border-cyan-400"
              />
              <div className="text-[10px] font-mono text-slate-400">
                Live Interpreter: try changing <code className="text-cyan-300">analogWrite(pin, 200)</code>,{" "}
                <code className="text-cyan-300">delay(400)</code>, <code className="text-cyan-300">tone(8, 880)</code>, or{" "}
                <code className="text-cyan-300">lcd.print(&quot;HELLO!&quot;)</code> — circuit updates live!
              </div>
            </div>
          ) : (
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
          )}
        </div>

        {/* Live MCU Pin State Inspector + Real Scrolling Serial Plotter */}
        <div className="rounded-2xl bg-[#141821] border border-[#262c3a] p-3.5 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-100">MCU Live State &amp; Serial Plotter</span>
            <span className="font-mono text-slate-400">Click pin to highlight net</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
            {telemetry.mcuPins.map((pin) => {
              const active = highlightedPin === pin.pin;
              return (
                <button
                  key={pin.pin}
                  onClick={() => setHighlightedPin(pin.pin)}
                  className={`rounded-xl p-2 space-y-1 text-left border transition cursor-pointer ${
                    active
                      ? "bg-cyan-500/15 border-cyan-400/60"
                      : "bg-[#0d1017] border-[#262c3a] hover:border-slate-600"
                  }`}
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
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
            <div className="sm:col-span-5 grid grid-cols-1 gap-1.5 text-xs font-mono">
              <div className="rounded-lg bg-[#0d1017] border border-[#262c3a] px-2.5 py-1.5 flex justify-between">
                <span className="text-slate-400">tempC</span>
                <span className="text-amber-300 font-semibold">{env.ambientTempC.toFixed(1)} °C</span>
              </div>
              <div className="rounded-lg bg-[#0d1017] border border-[#262c3a] px-2.5 py-1.5 flex justify-between">
                <span className="text-slate-400">supplyV</span>
                <span className="text-cyan-300 font-semibold">{telemetry.supplyVoltageV.toFixed(2)} V</span>
              </div>
              <div className="rounded-lg bg-[#0d1017] border border-[#262c3a] px-2.5 py-1.5 flex justify-between">
                <span className="text-slate-400">draw</span>
                <span className="text-emerald-300 font-semibold">
                  {(telemetry.totalCurrentA * 1000).toFixed(1)} mA
                </span>
              </div>
            </div>

            <div className="sm:col-span-7 rounded-xl bg-[#0a0d13] border border-[#232938] p-2 space-y-1">
              <canvas ref={plotterRef} className="w-full block" style={{ height: "74px" }} />
              <div className="flex justify-between text-[10px] font-mono text-slate-400">
                <span className="text-cyan-400">● PWM Output</span>
                <span className="text-emerald-400">● Filtered ADC0</span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
