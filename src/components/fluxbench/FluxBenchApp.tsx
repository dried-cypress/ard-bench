"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  Bot,
  Box,
  Cpu,
  Flame,
  GraduationCap,
  Pause,
  Play,
  Plus,
  SkipForward,
  Sparkles,
  Trash2,
  Waypoints,
  Zap,
} from "lucide-react";
import { CIRCUIT_PRESETS } from "@/lib/sim/presets";
import { runCircuitSimulation } from "@/lib/sim/solver";
import type {
  AppMode,
  CircuitComponent,
  CircuitWire,
  ComponentKind,
  EnvironmentState,
} from "@/lib/sim/types";
import { AnalysisLabView } from "./AnalysisLabView";
import { BreadboardCanvas } from "./BreadboardCanvas";
import { KidsAcademyView } from "./KidsAcademyView";
import { McpStudioView } from "./McpStudioView";
import { OscilloscopeDock } from "./OscilloscopeDock";
import { PcbSandboxView } from "./PcbSandboxView";
import { SchematicCodeView } from "./SchematicCodeView";

const PALETTE_ITEMS: {
  kind: ComponentKind;
  label: string;
  defaultVal: number;
  unit: string;
  pins: string[];
  badge: string;
}[] = [
  { kind: "resistor", label: "Resistor", defaultVal: 330, unit: "Ω", pins: ["A", "B"], badge: "SPICE" },
  { kind: "capacitor", label: "Capacitor", defaultVal: 10, unit: "µF", pins: ["+", "-"], badge: "SPICE" },
  { kind: "led", label: "LED (Cyan)", defaultVal: 2.2, unit: "V", pins: ["+", "-"], badge: "SPICE" },
  { kind: "mosfet", label: "MOSFET N-Ch", defaultVal: 40, unit: "V", pins: ["G", "D", "S"], badge: "SPICE" },
  { kind: "potentiometer", label: "Potentiometer", defaultVal: 10000, unit: "Ω", pins: ["1", "W", "3"], badge: "SPICE" },
  { kind: "buzzer", label: "Piezo Buzzer", defaultVal: 5, unit: "V", pins: ["+", "-"], badge: "AUDIO" },
  { kind: "motor", label: "DC Motor", defaultVal: 12, unit: "V", pins: ["+", "-"], badge: "MECH" },
  { kind: "oled", label: "OLED 0x3C", defaultVal: 3.3, unit: "V", pins: ["VCC", "GND", "SDA"], badge: "I2C" },
];

export function FluxBenchApp() {
  const [mode, setMode] = useState<AppMode>("breadboard");
  const [presetId, setPresetId] = useState<string>(CIRCUIT_PRESETS[0].id);

  const activeProject = useMemo(
    () => CIRCUIT_PRESETS.find((p) => p.id === presetId) ?? CIRCUIT_PRESETS[0],
    [presetId]
  );

  const [components, setComponents] = useState<CircuitComponent[]>(activeProject.components);
  const [wires, setWires] = useState<CircuitWire[]>(activeProject.wires);
  const [firmwareCpp, setFirmwareCpp] = useState<string>(activeProject.firmwareCpp);
  const [firmwarePython, setFirmwarePython] = useState<string>(activeProject.firmwarePython);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [wireMode, setWireMode] = useState(false);
  const [wireStartId, setWireStartId] = useState<string | null>(null);
  const [paletteSearch, setPaletteSearch] = useState("");

  // Simulation controls & overlays
  const [isSimulating, setIsSimulating] = useState(true);
  const [simSpeed, setSimSpeed] = useState(1.0);
  const [simClockSec, setSimClockSec] = useState(0);
  const [showCurrentFlow, setShowCurrentFlow] = useState(true);
  const [showThermal, setShowThermal] = useState(false);
  const [showVoltages, setShowVoltages] = useState(false);
  const [showProbes, setShowProbes] = useState(true);

  // Environment & Bench PSU
  const [env, setEnv] = useState<EnvironmentState>({
    ambientTempC: 25.0,
    lightLux: 640,
    soilMoisturePct: 32,
    tiltPitch: 4.2,
    tiltRoll: -1.8,
    batteryPct: 78,
    beamBlocked: false,
  });

  // Pending AI diff snapshot for MCP Revert/Accept
  const [aiSnapshot, setAiSnapshot] = useState<{
    components: CircuitComponent[];
    wires: CircuitWire[];
    firmwareCpp: string;
  } | null>(null);

  const selectPreset = (newId: string) => {
    const next = CIRCUIT_PRESETS.find((p) => p.id === newId);
    if (!next) return;
    setPresetId(newId);
    setComponents(next.components.map((c) => ({ ...c, params: c.params ? { ...c.params } : undefined })));
    setWires(next.wires.map((w) => ({ ...w })));
    setFirmwareCpp(next.firmwareCpp);
    setFirmwarePython(next.firmwarePython);
    setSelectedId(null);
    setAiSnapshot(null);
    setEnv((e) => ({ ...e, beamBlocked: false }));
  };

  // Simulation animation clock
  useEffect(() => {
    if (!isSimulating) return;
    const id = window.setInterval(() => {
      setSimClockSec((prev) => prev + 0.04 * simSpeed);
    }, 45);
    return () => window.clearInterval(id);
  }, [isSimulating, simSpeed]);

  // Run real MNA + Thermal + Bode + Waveform simulation
  const telemetry = useMemo(
    () => runCircuitSimulation(components, wires, env, simClockSec),
    [components, wires, env, simClockSec]
  );

  const selectedComp = useMemo(
    () => components.find((c) => c.id === selectedId) ?? null,
    [components, selectedId]
  );

  const mcuComp = useMemo(
    () => components.find((c) => c.kind === "mcu"),
    [components]
  );

  const vsourceComp = useMemo(
    () => components.find((c) => c.kind === "vsource"),
    [components]
  );

  const handleAddComponent = (item: (typeof PALETTE_ITEMS)[number]) => {
    const id = `${item.kind}_${Date.now().toString().slice(-3)}`;
    const newComp: CircuitComponent = {
      id,
      kind: item.kind,
      label: `${item.label} (${item.defaultVal}${item.unit})`,
      x: 200 + ((components.length * 65) % 380),
      y: 120 + ((components.length * 42) % 160),
      schX: 180 + ((components.length * 60) % 340),
      schY: 120 + ((components.length * 45) % 180),
      value: item.defaultVal,
      unit: item.unit,
      pins: item.pins,
      params:
        item.kind === "led"
          ? { ledColor: "cyan", forwardV: 2.2 }
          : item.kind === "potentiometer"
          ? { wiperPct: 50 }
          : undefined,
    };
    setComponents((prev) => [...prev, newComp]);
    setSelectedId(id);
  };

  const handleWireClick = (compId: string) => {
    if (!wireStartId) {
      setWireStartId(compId);
      return;
    }
    if (wireStartId === compId) {
      setWireStartId(null);
      return;
    }
    const c1 = components.find((c) => c.id === wireStartId);
    const c2 = components.find((c) => c.id === compId);
    if (c1 && c2) {
      const newWire: CircuitWire = {
        id: `w_${Date.now().toString().slice(-4)}`,
        fromComp: c1.id,
        fromPin: c1.pins[0],
        toComp: c2.id,
        toPin: c2.pins[0],
        color: "#22d3ee",
      };
      setWires((prev) => [...prev, newWire]);
    }
    setWireStartId(null);
  };

  const handleDeleteSelected = () => {
    if (!selectedId) return;
    setComponents((prev) => prev.filter((c) => c.id !== selectedId));
    setWires((prev) => prev.filter((w) => w.fromComp !== selectedId && w.toComp !== selectedId));
    setSelectedId(null);
  };

  const handleUpdateCompValue = (compId: string, value: number) => {
    setComponents((prev) =>
      prev.map((c) =>
        c.id === compId
          ? {
              ...c,
              value,
              label: c.kind === "resistor" ? `R (${value}Ω)` : c.label,
            }
          : c
      )
    );
  };

  const handleUpdateCompParam = (
    compId: string,
    patch: Partial<NonNullable<CircuitComponent["params"]>>
  ) => {
    setComponents((prev) =>
      prev.map((c) => (c.id === compId ? { ...c, params: { ...c.params, ...patch } } : c))
    );
  };

  const handlePlaceDropZone = (compId: string) => {
    setComponents((prev) => prev.map((c) => (c.id === compId ? { ...c, placed: true } : c)));
    setIsSimulating(true);
  };

  const handleApplyAiPatch = (
    addedComponents: CircuitComponent[],
    addedWires: CircuitWire[],
    snippet: string
  ) => {
    if (!aiSnapshot) {
      setAiSnapshot({ components, wires, firmwareCpp });
    }
    setComponents((prev) => [...prev, ...addedComponents]);
    setWires((prev) => [...prev, ...addedWires]);
    if (snippet) setFirmwareCpp((prev) => prev + snippet);
  };

  const handleAcceptAiDiff = () => {
    setComponents((prev) => prev.map((c) => ({ ...c, highlightedByAi: false })));
    setWires((prev) => prev.map((w) => ({ ...w, highlightedByAi: false })));
    setAiSnapshot(null);
  };

  const handleRevertAiDiff = () => {
    if (!aiSnapshot) return;
    setComponents(aiSnapshot.components);
    setWires(aiSnapshot.wires);
    setFirmwareCpp(aiSnapshot.firmwareCpp);
    setAiSnapshot(null);
  };

  const isKidsSurface = mode === "academy";

  const filteredPalette = PALETTE_ITEMS.filter((p) =>
    p.label.toLowerCase().includes(paletteSearch.toLowerCase())
  );

  return (
    <div
      className={`min-h-screen transition-colors ${
        isKidsSurface ? "bg-slate-50 text-slate-900" : "bg-[#0f1117] text-slate-100"
      }`}
    >
      {/* Top Flagship Toolbar */}
      <header
        className={`sticky top-0 z-30 border-b backdrop-blur-md px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-3 ${
          isKidsSurface
            ? "bg-white/95 border-slate-200"
            : "bg-[#131720]/95 border-[#262c3a]"
        }`}
      >
        {/* Left: Brand & Active Project */}
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-lg shrink-0 ${
              isKidsSurface
                ? "bg-teal-500 text-white shadow-sm"
                : "bg-cyan-500/15 border border-cyan-400/40 text-cyan-400"
            }`}
          >
            ∿
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-bold tracking-tight text-sm sm:text-base">FluxBench</span>
              <span
                className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                  isKidsSurface
                    ? "bg-teal-100 text-teal-800"
                    : "bg-cyan-500/15 text-cyan-300"
                }`}
              >
                v1.0
              </span>
            </div>
            <select
              value={presetId}
              onChange={(e) => selectPreset(e.target.value)}
              className={`text-xs truncate max-w-[200px] sm:max-w-[250px] bg-transparent focus:outline-none cursor-pointer ${
                isKidsSurface ? "text-slate-600" : "text-slate-400"
              }`}
            >
              {CIRCUIT_PRESETS.map((p) => (
                <option key={p.id} value={p.id} className="bg-[#161a23] text-slate-100">
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Center: Mode Switcher Tabs */}
        <nav
          className={`flex items-center gap-1 overflow-x-auto whitespace-nowrap rounded-xl p-1 text-xs border ${
            isKidsSurface
              ? "bg-slate-100 border-slate-200"
              : "bg-[#0d1017] border-[#262c3a]"
          }`}
        >
          {(
            [
              ["breadboard", "Breadboard", Cpu],
              ["schematic", "Schematic & Code", Activity],
              ["analysis", "Analysis Lab", Flame],
              ["pcb3d", "3D PCB", Box],
              ["mcp", "AI / MCP", Bot],
              ["academy", "Kids Academy", GraduationCap],
            ] as const
          ).map(([id, label, Icon]) => {
            const active = mode === id;
            return (
              <button
                key={id}
                onClick={() => {
                  setMode(id);
                  if (id === "analysis" && presetId === "esp32-pwm-workbench") {
                    selectPreset("buck-thermal-lab");
                  } else if (id === "mcp" && presetId === "esp32-pwm-workbench") {
                    selectPreset("smart-plant-mcp");
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-medium transition cursor-pointer ${
                  active
                    ? id === "academy"
                      ? "bg-teal-600 text-white shadow-sm"
                      : id === "mcp"
                      ? "bg-violet-500 text-white shadow-sm"
                      : "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                    : isKidsSurface
                    ? "text-slate-600 hover:text-slate-900"
                    : "text-slate-400 hover:text-slate-100"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right: Simulation Transport Controls */}
        <div className="flex items-center gap-2 text-xs">
          <button
            onClick={() => setIsSimulating((s) => !s)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold transition cursor-pointer ${
              isSimulating
                ? "bg-emerald-500 hover:bg-emerald-400 text-slate-950"
                : "bg-amber-500 hover:bg-amber-400 text-slate-950"
            }`}
          >
            {isSimulating ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isSimulating ? "Simulating" : "Simulate"}</span>
          </button>

          <button
            onClick={() => setSimClockSec((t) => t + 0.025)}
            title="Single Step Simulation"
            className={`p-1.5 rounded-xl border cursor-pointer ${
              isKidsSurface
                ? "bg-white border-slate-200 text-slate-700 hover:bg-slate-100"
                : "bg-[#171c28] border-[#262c3a] text-slate-300 hover:text-white"
            }`}
          >
            <SkipForward className="w-4 h-4" />
          </button>

          <select
            value={simSpeed}
            onChange={(e) => setSimSpeed(Number(e.target.value))}
            className={`rounded-xl border px-2 py-1.5 font-mono text-[11px] cursor-pointer ${
              isKidsSurface
                ? "bg-white border-slate-200 text-slate-700"
                : "bg-[#171c28] border-[#262c3a] text-cyan-300"
            }`}
          >
            <option value={0.1}>0.1x Slow-Mo</option>
            <option value={0.5}>0.5x Half</option>
            <option value={1.0}>1.0x Realtime</option>
            <option value={2.0}>2.0x Fast</option>
          </select>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-[1480px] mx-auto p-3 sm:p-5 space-y-4">
        {mode === "breadboard" && (
          <>
            {/* Overlay Controls & Live Status Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  onClick={() => setShowCurrentFlow((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border cursor-pointer ${
                    showCurrentFlow
                      ? "bg-cyan-500/20 border-cyan-400/50 text-cyan-300"
                      : "bg-[#141821] border-[#262c3a] text-slate-400"
                  }`}
                >
                  <Zap className="w-3 h-3" /> Current Flow
                </button>
                <button
                  onClick={() => setShowThermal((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border cursor-pointer ${
                    showThermal
                      ? "bg-amber-500/20 border-amber-400/50 text-amber-300"
                      : "bg-[#141821] border-[#262c3a] text-slate-400"
                  }`}
                >
                  <Flame className="w-3 h-3" /> Thermal
                </button>
                <button
                  onClick={() => setShowVoltages((v) => !v)}
                  className={`px-2.5 py-1 rounded-full border cursor-pointer ${
                    showVoltages
                      ? "bg-emerald-500/20 border-emerald-400/50 text-emerald-300"
                      : "bg-[#141821] border-[#262c3a] text-slate-400"
                  }`}
                >
                  Voltages
                </button>
                <button
                  onClick={() => setShowProbes((v) => !v)}
                  className={`px-2.5 py-1 rounded-full border cursor-pointer ${
                    showProbes
                      ? "bg-sky-500/20 border-sky-400/50 text-sky-300"
                      : "bg-[#141821] border-[#262c3a] text-slate-400"
                  }`}
                >
                  Probes
                </button>
                <button
                  onClick={() => {
                    setWireMode((w) => !w);
                    setWireStartId(null);
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border cursor-pointer ${
                    wireMode
                      ? "bg-amber-500 text-slate-950 border-amber-400 font-semibold"
                      : "bg-[#141821] border-[#262c3a] text-slate-300"
                  }`}
                >
                  <Waypoints className="w-3 h-3" />
                  {wireMode
                    ? wireStartId
                      ? "Click 2nd part to connect..."
                      : "Wire Tool: Click 1st part"
                    : "Wire Tool"}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-slate-400">
                <span>
                  Supply: <strong className="text-cyan-300">{telemetry.supplyVoltageV.toFixed(2)}V</strong>
                </span>
                <span>
                  Draw:{" "}
                  <strong className="text-emerald-300">
                    {(telemetry.totalCurrentA * 1000).toFixed(1)} mA
                  </strong>
                </span>
                <span>
                  Power: <strong className="text-amber-300">{telemetry.totalPowerW.toFixed(2)} W</strong>
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full ${
                    telemetry.drcIssues.length === 0
                      ? "bg-emerald-500/15 text-emerald-400"
                      : "bg-amber-500/20 text-amber-300"
                  }`}
                >
                  DRC: {telemetry.drcIssues.length === 0 ? "PASS" : `${telemetry.drcIssues.length} WARN`}
                </span>
              </div>
            </div>

            {/* Workbench Grid: Left Component Library + Center Canvas + Right Inspector */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left Sidebar: Component Palette */}
              <aside className="lg:col-span-3 rounded-2xl bg-[#141821] border border-[#262c3a] p-3 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold uppercase tracking-wider text-slate-400 text-[11px]">
                    Components
                  </span>
                  <span className="font-mono text-[10px] text-cyan-400">Click to Add</span>
                </div>
                <input
                  type="text"
                  value={paletteSearch}
                  onChange={(e) => setPaletteSearch(e.target.value)}
                  placeholder="Search components..."
                  className="w-full rounded-xl bg-[#0d1017] border border-[#262c3a] px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
                />
                <div className="grid grid-cols-2 gap-2">
                  {filteredPalette.map((item) => (
                    <button
                      key={item.label}
                      onClick={() => handleAddComponent(item)}
                      className="rounded-xl bg-[#0e121a] hover:bg-[#192030] border border-[#232938] hover:border-cyan-500/40 p-2.5 text-left transition flex flex-col justify-between gap-1.5 cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-200">{item.label}</span>
                        <Plus className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      </div>
                      <span className="inline-block w-fit text-[9px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/20">
                        {item.badge}
                      </span>
                    </button>
                  ))}
                </div>

                {/* Live Inspector for Selected Component */}
                {selectedComp ? (
                  <div className="rounded-xl bg-[#0d1017] border border-cyan-500/40 p-3 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-cyan-300">{selectedComp.label}</span>
                      <button
                        onClick={handleDeleteSelected}
                        className="text-rose-400 hover:text-rose-300 p-1 cursor-pointer"
                        title="Remove component"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {selectedComp.kind === "resistor" && (
                      <label className="block space-y-1 font-mono">
                        <div className="flex justify-between text-slate-400">
                          <span>Resistance</span>
                          <span className="text-slate-100">{selectedComp.value} Ω</span>
                        </div>
                        <input
                          type="range"
                          min="10"
                          max="10000"
                          step="10"
                          value={selectedComp.value}
                          onChange={(e) =>
                            handleUpdateCompValue(selectedComp.id, Number(e.target.value))
                          }
                          className="w-full accent-cyan-400 cursor-pointer"
                        />
                      </label>
                    )}

                    {selectedComp.kind === "potentiometer" && (
                      <label className="block space-y-1 font-mono">
                        <div className="flex justify-between text-slate-400">
                          <span>Knob Position</span>
                          <span className="text-amber-300">
                            {selectedComp.params?.wiperPct ?? 50}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min="5"
                          max="95"
                          value={selectedComp.params?.wiperPct ?? 50}
                          onChange={(e) => {
                            const pct = Number(e.target.value);
                            handleUpdateCompParam(selectedComp.id, { wiperPct: pct });
                            if (mcuComp) handleUpdateCompParam(mcuComp.id, { pwmDuty: pct });
                          }}
                          className="w-full accent-amber-400 cursor-pointer"
                        />
                      </label>
                    )}

                    {selectedComp.kind === "mcu" && (
                      <label className="block space-y-1 font-mono">
                        <div className="flex justify-between text-slate-400">
                          <span>PWM Duty Cycle</span>
                          <span className="text-cyan-300">
                            {selectedComp.params?.pwmDuty ?? 62}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min="5"
                          max="95"
                          value={selectedComp.params?.pwmDuty ?? 62}
                          onChange={(e) =>
                            handleUpdateCompParam(selectedComp.id, {
                              pwmDuty: Number(e.target.value),
                            })
                          }
                          className="w-full accent-cyan-400 cursor-pointer"
                        />
                      </label>
                    )}

                    {selectedComp.kind === "vsource" && (
                      <label className="block space-y-1 font-mono">
                        <div className="flex justify-between text-slate-400">
                          <span>Supply Voltage</span>
                          <span className="text-cyan-300">{selectedComp.value.toFixed(1)} V</span>
                        </div>
                        <input
                          type="range"
                          min="3"
                          max="20"
                          step="0.5"
                          value={selectedComp.value}
                          onChange={(e) =>
                            handleUpdateCompValue(selectedComp.id, Number(e.target.value))
                          }
                          className="w-full accent-cyan-400 cursor-pointer"
                        />
                      </label>
                    )}

                    {telemetry.componentStats[selectedComp.id] && (
                      <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-[#232938] font-mono text-[11px]">
                        <div>
                          <span className="text-slate-500">Current: </span>
                          <span className="text-emerald-300">
                            {(telemetry.componentStats[selectedComp.id].currentA * 1000).toFixed(1)}mA
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500">Temp: </span>
                          <span className="text-amber-300">
                            {telemetry.componentStats[selectedComp.id].tempC.toFixed(1)}°C
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl bg-[#0d1017] border border-[#232938] p-3 text-xs text-slate-400">
                    Click any component on the breadboard to inspect live SPICE metrics or tune
                    resistance, PWM duty, or knob position.
                  </div>
                )}
              </aside>

              {/* Center Canvas + Docked Oscilloscope */}
              <div className="lg:col-span-9 flex flex-col gap-3">
                <BreadboardCanvas
                  components={components}
                  wires={wires}
                  telemetry={telemetry}
                  env={env}
                  selectedId={selectedId}
                  onSelectComponent={setSelectedId}
                  onPlaceDropZone={handlePlaceDropZone}
                  isSimulating={isSimulating}
                  showCurrentFlow={showCurrentFlow}
                  showThermal={showThermal}
                  showVoltages={showVoltages}
                  showProbes={showProbes}
                  wireMode={wireMode}
                  wireStartId={wireStartId}
                  onWireClickComponent={handleWireClick}
                />

                <OscilloscopeDock
                  telemetry={telemetry}
                  isSimulating={isSimulating}
                  pwmDuty={mcuComp?.params?.pwmDuty ?? 62}
                  pwmFreqHz={mcuComp?.params?.pwmFreqHz ?? 1000}
                />
              </div>
            </div>
          </>
        )}

        {mode === "schematic" && (
          <SchematicCodeView
            components={components}
            wires={wires}
            telemetry={telemetry}
            env={env}
            firmwareCpp={firmwareCpp}
            firmwarePython={firmwarePython}
            onChangeCpp={setFirmwareCpp}
            onChangePython={setFirmwarePython}
            isSimulating={isSimulating}
            onToggleSim={() => setIsSimulating((s) => !s)}
            onStepSim={() => setSimClockSec((t) => t + 0.02)}
            simClockSec={simClockSec}
          />
        )}

        {mode === "analysis" && (
          <AnalysisLabView
            components={components}
            wires={wires}
            telemetry={telemetry}
            env={env}
            selectedId={selectedId}
            onSelectComponent={setSelectedId}
            isSimulating={isSimulating}
            psuVoltage={vsourceComp?.value ?? telemetry.supplyVoltageV}
            psuCurrentLimit={vsourceComp?.params?.currentLimitA ?? 2.0}
            onChangePsuVoltage={(v) => {
              if (vsourceComp) {
                handleUpdateCompValue(vsourceComp.id, v);
              } else if (mcuComp) {
                handleUpdateCompValue(mcuComp.id, v);
              }
            }}
            onChangePsuCurrentLimit={(a) => {
              if (vsourceComp) handleUpdateCompParam(vsourceComp.id, { currentLimitA: a });
            }}
          />
        )}

        {mode === "pcb3d" && (
          <PcbSandboxView
            components={components}
            telemetry={telemetry}
            env={env}
            onChangeEnv={(patch) => setEnv((e) => ({ ...e, ...patch }))}
            projectName={activeProject.name}
          />
        )}

        {mode === "mcp" && (
          <McpStudioView
            presetId={presetId}
            components={components}
            wires={wires}
            telemetry={telemetry}
            env={env}
            isSimulating={isSimulating}
            onApplyAiPatch={handleApplyAiPatch}
            onAcceptAiDiff={handleAcceptAiDiff}
            onRevertAiDiff={handleRevertAiDiff}
            hasPendingAiDiff={aiSnapshot !== null}
          />
        )}

        {mode === "academy" && (
          <KidsAcademyView
            activeProject={activeProject}
            components={components}
            wires={wires}
            telemetry={telemetry}
            env={env}
            isSimulating={isSimulating}
            onSelectPreset={selectPreset}
            onPlaceDropZone={handlePlaceDropZone}
            onChangeEnv={(patch) => setEnv((e) => ({ ...e, ...patch }))}
            onToggleSim={() => setIsSimulating((s) => !s)}
            onLaunchMcp={() => {
              selectPreset("smart-plant-mcp");
              setMode("mcp");
            }}
          />
        )}

        {/* DRC Warnings Banner if any */}
        {telemetry.drcIssues.length > 0 && mode !== "academy" && (
          <div className="rounded-xl bg-amber-500/10 border border-amber-500/35 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-200">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                <strong>Live Physics Alert:</strong> {telemetry.drcIssues[0].message}
              </span>
            </div>
            <button
              onClick={() => setMode("analysis")}
              className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 font-semibold cursor-pointer"
            >
              Inspect in Thermal Lab →
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
