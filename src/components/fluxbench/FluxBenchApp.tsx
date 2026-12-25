"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  Bot,
  Box,
  Cpu,
  Download,
  Flame,
  GraduationCap,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  SkipForward,
  Sparkles,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
  Waypoints,
  Zap,
} from "lucide-react";
import { playSirenPulse } from "@/lib/sim/audio";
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

const WIRE_COLORS = [
  { name: "Cyan", hex: "#22d3ee" },
  { name: "Red (+V)", hex: "#ef4444" },
  { name: "Ground", hex: "#475569" },
  { name: "Amber", hex: "#f59e0b" },
  { name: "Emerald", hex: "#10b981" },
  { name: "Violet", hex: "#8b5cf6" },
];

interface HistorySnapshot {
  components: CircuitComponent[];
  wires: CircuitWire[];
}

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

  // Undo / Redo Stacks
  const [past, setPast] = useState<HistorySnapshot[]>([]);
  const [future, setFuture] = useState<HistorySnapshot[]>([]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedWireId, setSelectedWireId] = useState<string | null>(null);
  const [wireMode, setWireMode] = useState(false);
  const [activeWireColor, setActiveWireColor] = useState<string>("#22d3ee");
  const [paletteSearch, setPaletteSearch] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  // Simulation controls & overlays
  const [isSimulating, setIsSimulating] = useState(true);
  const [simSpeed, setSimSpeed] = useState(1.0);
  const [simClockSec, setSimClockSec] = useState(0);
  const [showCurrentFlow, setShowCurrentFlow] = useState(true);
  const [showThermal, setShowThermal] = useState(false);
  const [showVoltages, setShowVoltages] = useState(false);
  const [showProbes, setShowProbes] = useState(true);

  const [env, setEnv] = useState<EnvironmentState>({
    ambientTempC: 25.0,
    lightLux: 640,
    soilMoisturePct: 32,
    tiltPitch: 4.2,
    tiltRoll: -1.8,
    batteryPct: 78,
    beamBlocked: false,
    beamBlockPct: 0,
    activePianoKey: null,
    trafficPhase: "GREEN",
    reactionGo: false,
    soundEnabled: false,
  });

  const [aiSnapshot, setAiSnapshot] = useState<{
    components: CircuitComponent[];
    wires: CircuitWire[];
    firmwareCpp: string;
  } | null>(null);

  const flashToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2400);
  }, []);

  const pushHistory = useCallback(() => {
    setPast((prev) => [...prev.slice(-24), { components, wires }]);
    setFuture([]);
  }, [components, wires]);

  const handleUndo = useCallback(() => {
    setPast((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setFuture((f) => [{ components, wires }, ...f.slice(0, 24)]);
      setComponents(last.components);
      setWires(last.wires);
      flashToast("Undid last circuit edit");
      return prev.slice(0, -1);
    });
  }, [components, wires, flashToast]);

  const handleRedo = useCallback(() => {
    setFuture((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[0];
      setPast((p) => [...p.slice(-24), { components, wires }]);
      setComponents(next.components);
      setWires(next.wires);
      flashToast("Redid circuit edit");
      return prev.slice(1);
    });
  }, [components, wires, flashToast]);

  const selectPreset = useCallback((newId: string) => {
    const next = CIRCUIT_PRESETS.find((p) => p.id === newId);
    if (!next) return;
    setPresetId(newId);
    setComponents(
      next.components.map((c) => ({ ...c, params: c.params ? { ...c.params } : undefined }))
    );
    setWires(next.wires.map((w) => ({ ...w })));
    setFirmwareCpp(next.firmwareCpp);
    setFirmwarePython(next.firmwarePython);
    setSelectedId(null);
    setSelectedWireId(null);
    setAiSnapshot(null);
    setPast([]);
    setFuture([]);
    setEnv((e) => ({
      ...e,
      beamBlocked: false,
      beamBlockPct: 0,
      activePianoKey: null,
      trafficPhase: "GREEN",
    }));
  }, []);

  // Main simulation animation clock
  useEffect(() => {
    if (!isSimulating) return;
    const id = window.setInterval(() => {
      setSimClockSec((prev) => prev + 0.04 * simSpeed);
    }, 45);
    return () => window.clearInterval(id);
  }, [isSimulating, simSpeed]);

  // Automatic real-time Traffic Light phase cycling
  useEffect(() => {
    if (!isSimulating || presetId !== "traffic-light-quest") return;
    const phases: ("GREEN" | "YELLOW" | "RED")[] = ["GREEN", "YELLOW", "RED"];
    let idx = 0;
    const id = window.setInterval(() => {
      idx = (idx + 1) % phases.length;
      setEnv((e) => ({ ...e, trafficPhase: phases[idx] }));
    }, 1800);
    return () => window.clearInterval(id);
  }, [isSimulating, presetId]);

  const telemetry = useMemo(
    () => runCircuitSimulation(components, wires, env, simClockSec),
    [components, wires, env, simClockSec]
  );

  // Real Web Audio Siren when sound is enabled and Laser Alarm buzzer triggers
  useEffect(() => {
    if (!env.soundEnabled || !isSimulating || telemetry.buzzerActiveHz <= 0) return;
    if (env.activePianoKey !== null) return; // Piano plays per key tap
    playSirenPulse();
    const id = window.setInterval(() => {
      playSirenPulse();
    }, 650);
    return () => window.clearInterval(id);
  }, [env.soundEnabled, isSimulating, telemetry.buzzerActiveHz, env.activePianoKey]);

  // Keyboard shortcuts (Space, W, Delete, Ctrl+Z, Ctrl+Y, Esc)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) {
        return;
      }
      if (e.key === " ") {
        e.preventDefault();
        setIsSimulating((s) => !s);
      } else if (e.key.toLowerCase() === "w" && !e.ctrlKey && !e.metaKey) {
        setWireMode((w) => !w);
      } else if (e.key === "Escape") {
        setSelectedId(null);
        setSelectedWireId(null);
        setWireMode(false);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
      } else if (e.key === "Delete" || e.key === "Backspace") {
        if (selectedId) {
          pushHistory();
          setComponents((prev) => prev.filter((c) => c.id !== selectedId));
          setWires((prev) => prev.filter((w) => w.fromComp !== selectedId && w.toComp !== selectedId));
          setSelectedId(null);
        } else if (selectedWireId) {
          pushHistory();
          setWires((prev) => prev.filter((w) => w.id !== selectedWireId));
          setSelectedWireId(null);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedId, selectedWireId, handleUndo, handleRedo, pushHistory]);

  const selectedComp = useMemo(
    () => components.find((c) => c.id === selectedId) ?? null,
    [components, selectedId]
  );

  const selectedWire = useMemo(
    () => wires.find((w) => w.id === selectedWireId) ?? null,
    [wires, selectedWireId]
  );

  const mcuComp = useMemo(() => components.find((c) => c.kind === "mcu"), [components]);
  const vsourceComp = useMemo(() => components.find((c) => c.kind === "vsource"), [components]);

  const handleAddComponent = (item: (typeof PALETTE_ITEMS)[number]) => {
    pushHistory();
    const id = `${item.kind}_${Date.now().toString().slice(-3)}`;
    const newComp: CircuitComponent = {
      id,
      kind: item.kind,
      label: `${item.label} (${item.defaultVal}${item.unit})`,
      x: 200 + ((components.length * 60) % 380),
      y: 120 + ((components.length * 40) % 160),
      schX: 180 + ((components.length * 55) % 340),
      schY: 120 + ((components.length * 42) % 180),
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
    setSelectedWireId(null);
    flashToast(`Added ${item.label} — drag to position or click a pin to wire`);
  };

  const handleConnectPins = (
    from: { compId: string; pin: string },
    to: { compId: string; pin: string }
  ) => {
    pushHistory();
    const newWire: CircuitWire = {
      id: `w_${Date.now().toString().slice(-4)}`,
      fromComp: from.compId,
      fromPin: from.pin,
      toComp: to.compId,
      toPin: to.pin,
      color: activeWireColor,
    };
    setWires((prev) => [...prev, newWire]);
    flashToast(`Connected ${from.compId}:${from.pin} → ${to.compId}:${to.pin}`);
  };

  const handleMoveComponent = (id: string, x: number, y: number) => {
    setComponents((prev) => prev.map((c) => (c.id === id ? { ...c, x, y } : c)));
  };

  const handleDeleteSelected = () => {
    if (selectedId) {
      pushHistory();
      setComponents((prev) => prev.filter((c) => c.id !== selectedId));
      setWires((prev) => prev.filter((w) => w.fromComp !== selectedId && w.toComp !== selectedId));
      setSelectedId(null);
    } else if (selectedWireId) {
      pushHistory();
      setWires((prev) => prev.filter((w) => w.id !== selectedWireId));
      setSelectedWireId(null);
    }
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

  const handleExportProjectJson = () => {
    const payload = {
      app: "FluxBench v1",
      name: activeProject.name,
      components,
      wires,
      firmwareCpp,
      firmwarePython,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeProject.id}.fluxbench.json`;
    a.click();
    URL.revokeObjectURL(url);
    flashToast("Exported circuit project JSON");
  };

  const handlePlaceDropZone = (compId: string) => {
    pushHistory();
    setComponents((prev) => prev.map((c) => (c.id === compId ? { ...c, placed: true } : c)));
    setIsSimulating(true);
    flashToast("Component snapped into Row 14!");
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
    flashToast("Accepted AI prototype changes");
  };

  const handleRevertAiDiff = () => {
    if (!aiSnapshot) return;
    setComponents(aiSnapshot.components);
    setWires(aiSnapshot.wires);
    setFirmwareCpp(aiSnapshot.firmwareCpp);
    setAiSnapshot(null);
    flashToast("Reverted AI prototype changes");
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
                v1.1
              </span>
            </div>
            <select
              value={presetId}
              onChange={(e) => selectPreset(e.target.value)}
              className={`text-xs truncate max-w-[200px] sm:max-w-[240px] bg-transparent focus:outline-none cursor-pointer ${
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

        {/* Right: Simulation Transport + Audio + Undo/Export */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <button
            onClick={() => setIsSimulating((s) => !s)}
            title="Play/Pause (Space)"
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

          <button
            onClick={() => setEnv((e) => ({ ...e, soundEnabled: !e.soundEnabled }))}
            title="Toggle Buzzer Audio"
            className={`p-1.5 rounded-xl border cursor-pointer ${
              env.soundEnabled
                ? "bg-cyan-500/20 border-cyan-500/40 text-cyan-400"
                : isKidsSurface
                ? "bg-white border-slate-200 text-slate-500"
                : "bg-[#171c28] border-[#262c3a] text-slate-400"
            }`}
          >
            {env.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <button
            onClick={handleUndo}
            disabled={past.length === 0}
            title="Undo (Ctrl+Z)"
            className={`p-1.5 rounded-xl border disabled:opacity-35 cursor-pointer ${
              isKidsSurface
                ? "bg-white border-slate-200 text-slate-700"
                : "bg-[#171c28] border-[#262c3a] text-slate-300"
            }`}
          >
            <Undo2 className="w-4 h-4" />
          </button>

          <button
            onClick={handleRedo}
            disabled={future.length === 0}
            title="Redo (Ctrl+Y)"
            className={`p-1.5 rounded-xl border disabled:opacity-35 cursor-pointer ${
              isKidsSurface
                ? "bg-white border-slate-200 text-slate-700"
                : "bg-[#171c28] border-[#262c3a] text-slate-300"
            }`}
          >
            <Redo2 className="w-4 h-4" />
          </button>

          <button
            onClick={handleExportProjectJson}
            title="Export Circuit JSON"
            className={`p-1.5 rounded-xl border cursor-pointer ${
              isKidsSurface
                ? "bg-white border-slate-200 text-slate-700"
                : "bg-[#171c28] border-[#262c3a] text-slate-300"
            }`}
          >
            <Download className="w-4 h-4" />
          </button>

          <button
            onClick={() => {
              selectPreset(presetId);
              flashToast("Circuit reset to preset defaults");
            }}
            title="Reset Preset"
            className={`p-1.5 rounded-xl border cursor-pointer ${
              isKidsSurface
                ? "bg-white border-slate-200 text-slate-700"
                : "bg-[#171c28] border-[#262c3a] text-slate-300"
            }`}
          >
            <RotateCcw className="w-4 h-4" />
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

      {/* Subtle Floating Toast Feedback */}
      {toast && (
        <div className="fixed bottom-4 right-4 z-50 px-4 py-2 rounded-xl bg-slate-900/95 border border-cyan-500/40 text-cyan-200 text-xs font-mono shadow-xl backdrop-blur">
          ✓ {toast}
        </div>
      )}

      {/* Main Content Area */}
      <main className="max-w-[1480px] mx-auto p-3 sm:p-5 space-y-4">
        {mode === "breadboard" && (
          <>
            {/* Overlay Controls, Wire Color Picker & Live Status Bar */}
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
                  onClick={() => setWireMode((w) => !w)}
                  title="Wire Tool (W)"
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border cursor-pointer ${
                    wireMode
                      ? "bg-amber-500 text-slate-950 border-amber-400 font-semibold"
                      : "bg-[#141821] border-[#262c3a] text-slate-300"
                  }`}
                >
                  <Waypoints className="w-3 h-3" />
                  {wireMode ? "Wiring Active (W)" : "Wire Tool (W)"}
                </button>

                {/* Wire Color Swatches */}
                <div className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#141821] border border-[#262c3a]">
                  {WIRE_COLORS.map((wc) => (
                    <button
                      key={wc.hex}
                      title={`Wire Color: ${wc.name}`}
                      onClick={() => {
                        setActiveWireColor(wc.hex);
                        if (selectedWireId) {
                          setWires((prev) =>
                            prev.map((w) => (w.id === selectedWireId ? { ...w, color: wc.hex } : w))
                          );
                        }
                      }}
                      className={`w-3.5 h-3.5 rounded-full transition cursor-pointer ${
                        activeWireColor === wc.hex ? "ring-2 ring-white scale-110" : "opacity-75 hover:opacity-100"
                      }`}
                      style={{ backgroundColor: wc.hex }}
                    />
                  ))}
                </div>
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

            {/* Workbench Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left Sidebar: Component Palette + Inspector */}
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

                {/* Live Inspector for Selected Component OR Selected Wire */}
                {selectedComp ? (
                  <div className="rounded-xl bg-[#0d1017] border border-cyan-500/40 p-3 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-cyan-300">{selectedComp.label}</span>
                      <button
                        onClick={handleDeleteSelected}
                        className="text-rose-400 hover:text-rose-300 p-1 cursor-pointer"
                        title="Remove component (Delete)"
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
                ) : selectedWire ? (
                  <div className="rounded-xl bg-[#0d1017] border border-cyan-500/40 p-3 space-y-2 text-xs font-mono">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-cyan-300">
                        Wire {selectedWire.netName ?? selectedWire.id}
                      </span>
                      <button
                        onClick={handleDeleteSelected}
                        className="text-rose-400 hover:text-rose-300 p-1 cursor-pointer"
                        title="Delete Wire (Delete)"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="text-slate-400">
                      {selectedWire.fromComp}:{selectedWire.fromPin} → {selectedWire.toComp}:
                      {selectedWire.toPin}
                    </div>
                    <div className="text-emerald-300">
                      Est. Current:{" "}
                      {((telemetry.wireCurrents[selectedWire.id]?.currentA ?? 0) * 1000).toFixed(1)} mA
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl bg-[#0d1017] border border-[#232938] p-3 text-xs text-slate-400 space-y-1">
                    <div>
                      <strong className="text-slate-200">Pro Tips:</strong> Drag any part smoothly
                      with grid snap, click pin dots to draw wires, or press{" "}
                      <kbd className="px-1 py-0.5 rounded bg-slate-800 text-cyan-300">Space</kbd> to
                      play/pause.
                    </div>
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
                  selectedWireId={selectedWireId}
                  onSelectComponent={setSelectedId}
                  onSelectWire={setSelectedWireId}
                  onMoveComponent={handleMoveComponent}
                  onPlaceDropZone={handlePlaceDropZone}
                  onConnectPins={handleConnectPins}
                  isSimulating={isSimulating}
                  showCurrentFlow={showCurrentFlow}
                  showThermal={showThermal}
                  showVoltages={showVoltages}
                  showProbes={showProbes}
                  wireMode={wireMode}
                  activeWireColor={activeWireColor}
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
            onChangePsuVoltage={(v) => {
              if (vsourceComp) handleUpdateCompValue(vsourceComp.id, v);
            }}
            onToggleSim={() => setIsSimulating((s) => !s)}
            onLaunchMcp={() => {
              selectPreset("smart-plant-mcp");
              setMode("mcp");
            }}
          />
        )}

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
