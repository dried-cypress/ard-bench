"use client";

import React, { useState } from "react";
import { playTone } from "@/lib/sim/audio";
import { KIDS_GALLERY_CARDS } from "@/lib/sim/presets";
import type {
  CircuitComponent,
  CircuitProject,
  CircuitWire,
  EnvironmentState,
  SimTelemetry,
} from "@/lib/sim/types";
import { BreadboardCanvas } from "./BreadboardCanvas";

interface KidsAcademyViewProps {
  activeProject: CircuitProject;
  components: CircuitComponent[];
  wires: CircuitWire[];
  telemetry: SimTelemetry;
  env: EnvironmentState;
  isSimulating: boolean;
  onSelectPreset: (presetId: string) => void;
  onPlaceDropZone: (compId: string) => void;
  onChangeEnv: (patch: Partial<EnvironmentState>) => void;
  onChangePsuVoltage: (v: number) => void;
  onToggleSim: () => void;
  onLaunchMcp: () => void;
  onOpenGuide: () => void;
}

const BANANA_KEYS = [
  { idx: 0, note: "C4", hz: 261.63, label: "Do" },
  { idx: 1, note: "E4", hz: 329.63, label: "Mi" },
  { idx: 2, note: "G4", hz: 392.0, label: "Sol" },
  { idx: 3, note: "C5", hz: 523.25, label: "Do!" },
];

export function KidsAcademyView({
  activeProject,
  components,
  wires,
  telemetry,
  env,
  isSimulating,
  onSelectPreset,
  onPlaceDropZone,
  onChangeEnv,
  onChangePsuVoltage,
  onToggleSim,
  onLaunchMcp,
  onOpenGuide,
}: KidsAcademyViewProps) {
  const [subView, setSubView] = useState<"hub" | "quest">("hub");
  const [filter, setFilter] = useState<string>("All");
  const [codeTab, setCodeTab] = useState<"blocks" | "python">("blocks");
  const [pianoPlayed, setPianoPlayed] = useState(false);
  const [thresholdVal, setThresholdVal] = useState<number>(
    activeProject.blocks.thresholdValue ?? 300
  );

  const startQuest = (presetId: string) => {
    onSelectPreset(presetId);
    setSubView("quest");
  };

  const questSteps = activeProject.questSteps ?? [
    { id: "q1", title: "1. Explore the Circuit", hint: "Click components to inspect them!", checkType: "alwaysDone" as const },
    { id: "q2", title: "2. Run the Simulation", hint: "Click Test Circuit to see electricity flow!", checkType: "simRunning" as const },
  ];

  const hottestTemp = Math.max(
    ...Object.values(telemetry.componentStats).map((s) => s.tempC),
    env.ambientTempC
  );

  const isStepDone = (step: (typeof questSteps)[number]) => {
    if (step.checkType === "alwaysDone") return true;
    if (step.checkType === "simRunning") return isSimulating;
    if (step.checkType === "beamBlocked") return env.beamBlocked || env.beamBlockPct >= 50;
    if (step.checkType === "pianoPlayed") return pianoPlayed;
    if (step.checkType === "soilWatered") return env.soilMoisturePct >= 55;
    if (step.checkType === "coolMosfet") return hottestTemp < 70;
    if (step.checkType === "placed" && step.targetComponentId) {
      const c = components.find((x) => x.id === step.targetComponentId);
      return c ? c.placed !== false : true;
    }
    return false;
  };

  const completedCount = questSteps.filter(isStepDone).length;
  const pct = Math.round((completedCount / Math.max(1, questSteps.length)) * 100);

  const triggerBananaKey = (idx: number, hz: number) => {
    setPianoPlayed(true);
    onChangeEnv({ activePianoKey: idx });
    playTone(hz, 280, "triangle");
    setTimeout(() => {
      onChangeEnv({ activePianoKey: null });
    }, 300);
  };

  if (subView === "hub") {
    const filters = ["All", "Starter", "Beginner", "Intermediate"];
    const cards =
      filter === "All"
        ? KIDS_GALLERY_CARDS
        : KIDS_GALLERY_CARDS.filter((c) => c.difficulty === filter);

    return (
      <div className="space-y-5 text-slate-900">
        {/* Hero Banner */}
        <div className="rounded-3xl bg-gradient-to-r from-teal-500 via-sky-500 to-violet-500 p-6 sm:p-8 text-white shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-3 max-w-xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 backdrop-blur text-xs font-semibold">
              <span>⚡ FluxBench Academy</span>
              <span>•</span>
              <span>Level 6 Maker • {1240 + completedCount * 100} XP</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Build Something Awesome Today!
            </h2>
            <p className="text-sm text-white/90 leading-relaxed">
              Play real synthesized notes on a Banana Piano, build a Laser Tripwire Alarm with
              glowing drop-zones, switch between Visual Blocks and Python, or invent new circuits
              with AI via MCP.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <button
                onClick={onOpenGuide}
                className="px-4 py-2.5 rounded-xl bg-white text-teal-800 hover:bg-teal-50 font-bold text-sm shadow cursor-pointer"
              >
                🎧 Beginner Guide (Voiceover)
              </button>
              <button
                onClick={() => startQuest("laser-tripwire-quest")}
                className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm shadow cursor-pointer"
              >
                ▶ Start Laser Alarm Quest
              </button>
              <button
                onClick={() => startQuest("banana-piano-quest")}
                className="px-4 py-2.5 rounded-xl bg-white/20 hover:bg-white/30 border border-white/40 text-white font-semibold text-sm cursor-pointer"
              >
                🍌 Play Banana Piano
              </button>
              <button
                onClick={onLaunchMcp}
                className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/40 text-white font-semibold text-sm cursor-pointer"
              >
                ✨ Invent with AI (MCP)
              </button>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-3 bg-white/15 border border-white/25 rounded-2xl p-4 backdrop-blur text-3xl">
            <span>🤖</span>
            <span>🍌</span>
            <span>🚦</span>
            <span>🚨</span>
          </div>
        </div>

        {/* Filter Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            {filters.map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                  filter === f
                    ? "bg-teal-600 text-white shadow-sm"
                    : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {f === "All" ? "All Projects" : f}
              </button>
            ))}
          </div>
          <button
            onClick={() => setSubView("quest")}
            className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
          >
            Resume Active Quest →
          </button>
        </div>

        {/* Fun Starter Project Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {cards.map((card) => (
            <div
              key={card.id}
              onClick={() => startQuest(card.presetId)}
              className="group rounded-2xl bg-white border border-slate-200 hover:border-teal-400 hover:shadow-lg transition p-4 flex flex-col justify-between gap-3 cursor-pointer"
            >
              <div
                className={`h-28 rounded-xl bg-gradient-to-br ${card.accent} border flex items-center justify-center text-5xl group-hover:scale-[1.02] transition`}
              >
                {card.emoji}
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-[11px] font-semibold">
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                    {card.difficulty} • {card.time}
                  </span>
                </div>
                <h3 className="font-bold text-base text-slate-900">{card.title}</h3>
                <p className="text-xs text-slate-500">{card.hardware}</p>
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-xs font-semibold text-teal-600 group-hover:translate-x-0.5 transition">
                  Start Quest →
                </span>
                <span className="text-[11px] font-mono text-slate-400">+250 XP</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const hasLdr = components.some((c) => c.kind === "ldr");
  const isBananaPiano = activeProject.id === "banana-piano-quest";
  const isSmartPlant = activeProject.id === "smart-plant-mcp";
  const isTraffic = activeProject.id === "traffic-light-quest";
  const isThermalQuest = activeProject.id === "buck-thermal-lab";

  const dynamicPython = activeProject.firmwarePython.replace(
    /300|35/g,
    String(thresholdVal)
  );

  return (
    <div className="space-y-4 text-slate-900">
      {/* Quest Header Bar */}
      <div className="rounded-2xl bg-white border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setSubView("hub")}
            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            ← All Quests
          </button>
          <div>
            <div className="font-bold text-sm">{activeProject.name}</div>
            <div className="text-xs text-slate-500">{activeProject.subtitle}</div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-xs">
            <div className="w-28 h-2.5 rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="font-mono font-bold text-emerald-700">{pct}%</span>
          </div>
          <button
            onClick={onToggleSim}
            className={`px-4 py-2 rounded-xl text-xs font-bold text-white shadow-sm cursor-pointer ${
              isSimulating
                ? "bg-rose-500 hover:bg-rose-600"
                : "bg-emerald-500 hover:bg-emerald-600"
            }`}
          >
            {isSimulating ? "■ Stop Test" : "▶ Test My Circuit!"}
          </button>
        </div>
      </div>

      {/* Main Quest Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Mission Checklist + Kid-Friendly Explainer */}
        <aside className="lg:col-span-4 space-y-3">
          <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm">Mission Steps</h3>
              <span className="text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold">
                {pct === 100 ? "🎉 QUEST COMPLETE!" : "+250 XP"}
              </span>
            </div>

            {questSteps.map((step) => {
              const done = isStepDone(step);
              return (
                <div
                  key={step.id}
                  className={`p-2.5 rounded-xl border text-xs space-y-1 transition ${
                    done
                      ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                      : "bg-sky-50 border-sky-300 text-slate-800"
                  }`}
                >
                  <div className="font-semibold flex items-center gap-2">
                    <span>{done ? "✅" : "👉"}</span>
                    <span className={done ? "line-through opacity-75" : ""}>{step.title}</span>
                  </div>
                  <p className="text-[11px] text-slate-600 pl-6">{step.hint}</p>
                  {!done && step.checkType === "placed" && step.targetComponentId && (
                    <button
                      onClick={() => onPlaceDropZone(step.targetComponentId!)}
                      className="ml-6 mt-1 px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-semibold cursor-pointer"
                    >
                      Snap Component Now
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2 shadow-sm">
            <div className="text-xs font-bold text-sky-600">💡 HOW IT WORKS!</div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {activeProject.kidExplainer ??
                "Watch the glowing dots show electricity flowing from + power through your components back to GND!"}
            </p>
            <div className="grid grid-cols-2 gap-2 pt-1 text-xs font-mono">
              <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[10px] text-slate-500">Current Flow</div>
                <div className="font-bold text-teal-700">
                  {(telemetry.totalCurrentA * 1000).toFixed(1)} mA
                </div>
              </div>
              <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[10px] text-slate-500">Safety Check</div>
                <div className="font-bold text-emerald-600">
                  {telemetry.drcIssues.length === 0 ? "KID-SAFE ✓" : `${hottestTemp.toFixed(0)}°C HOT!`}
                </div>
              </div>
            </div>
          </div>
        </aside>

        {/* Right: Friendly Interactive Breadboard + Project Toy Controls + Blocks ⇄ Python */}
        <section className="lg:col-span-8 space-y-4">
          <div className="rounded-2xl bg-white border border-slate-200 p-3 space-y-2.5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-700">Interactive Breadboard Playground</span>

              {hasLdr && (
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-600">🖐️ Intruder Hand:</span>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={env.beamBlockPct}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      onChangeEnv({ beamBlockPct: val, beamBlocked: val >= 50 });
                    }}
                    className="w-28 sm:w-36 accent-rose-500 cursor-pointer"
                  />
                  <span
                    className={`px-2 py-0.5 rounded-full font-mono text-[11px] font-bold ${
                      env.beamBlockPct >= 50
                        ? "bg-rose-100 text-rose-700"
                        : "bg-emerald-100 text-emerald-700"
                    }`}
                  >
                    {env.beamBlockPct >= 50 ? "ALARM!" : "CLEAR"}
                  </span>
                </div>
              )}

              {isSmartPlant && (
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-600">💧 Water Plant:</span>
                  <input
                    type="range"
                    min="10"
                    max="90"
                    value={env.soilMoisturePct}
                    onChange={(e) => onChangeEnv({ soilMoisturePct: Number(e.target.value) })}
                    className="w-32 accent-teal-600 cursor-pointer"
                  />
                  <span className="font-mono font-bold text-teal-700">
                    {Math.round(env.soilMoisturePct)}%
                  </span>
                </div>
              )}

              {isTraffic && (
                <div className="flex items-center gap-2 font-mono text-xs">
                  <span className="px-2.5 py-1 rounded-full bg-slate-100 font-bold">
                    Phase: {env.trafficPhase === "GREEN" ? "🟢 GREEN" : env.trafficPhase === "YELLOW" ? "🟡 YELLOW" : "🔴 RED"}
                  </span>
                </div>
              )}

              {isThermalQuest && (
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-600">⚡ Voltage:</span>
                  <input
                    type="range"
                    min="5"
                    max="14"
                    step="0.5"
                    value={telemetry.supplyVoltageV}
                    onChange={(e) => onChangePsuVoltage(Number(e.target.value))}
                    className="w-32 accent-amber-500 cursor-pointer"
                  />
                  <span className="font-mono font-bold text-amber-700">
                    {telemetry.supplyVoltageV.toFixed(1)}V • {hottestTemp.toFixed(0)}°C
                  </span>
                </div>
              )}
            </div>

            <BreadboardCanvas
              components={components}
              wires={wires}
              telemetry={telemetry}
              env={env}
              selectedId={null}
              onSelectComponent={() => {}}
              onPlaceDropZone={onPlaceDropZone}
              isSimulating={isSimulating}
              showCurrentFlow={true}
              showThermal={isThermalQuest}
              showVoltages={false}
              showProbes={true}
              kidsTheme={true}
            />

            {/* Interactive 4-Key Musical Banana Piano Deck */}
            {isBananaPiano && (
              <div className="grid grid-cols-4 gap-2 pt-1">
                {BANANA_KEYS.map((k) => {
                  const pressed = env.activePianoKey === k.idx;
                  return (
                    <button
                      key={k.note}
                      onClick={() => triggerBananaKey(k.idx, k.hz)}
                      className={`py-3 rounded-xl border-2 font-bold text-sm transition flex flex-col items-center gap-1 cursor-pointer ${
                        pressed
                          ? "bg-amber-400 border-amber-600 text-slate-950 scale-95 shadow-inner"
                          : "bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-950 shadow-sm"
                      }`}
                    >
                      <span className="text-2xl">🍌</span>
                      <span>
                        {k.note} ({k.label})
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Interactive Visual Blocks ⇄ Live MicroPython Drawer */}
          <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-sm">Interactive Code Blocks ⇄ Real Python</span>
              <div className="inline-flex rounded-xl bg-slate-100 p-0.5 text-xs">
                <button
                  onClick={() => setCodeTab("blocks")}
                  className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                    codeTab === "blocks" ? "bg-teal-600 text-white" : "text-slate-600"
                  }`}
                >
                  🧩 Visual Blocks
                </button>
                <button
                  onClick={() => setCodeTab("python")}
                  className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                    codeTab === "python" ? "bg-teal-600 text-white" : "text-slate-600"
                  }`}
                >
                  🐍 MicroPython
                </button>
              </div>
            </div>

            {codeTab === "blocks" ? (
              <div className="space-y-1.5 text-xs font-bold text-white">
                <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-500 shadow-sm">
                  <span>🔁</span>
                  <span>{activeProject.blocks.trigger}</span>
                </div>
                <div className="pl-5 space-y-1.5">
                  <div className="inline-flex flex-wrap items-center gap-2 px-3 py-2 rounded-xl bg-sky-500 shadow-sm">
                    <span>⚡</span>
                    <span>{activeProject.blocks.condition}</span>
                    {activeProject.blocks.thresholdValue !== undefined && (
                      <input
                        type="number"
                        value={thresholdVal}
                        onChange={(e) => setThresholdVal(Number(e.target.value))}
                        className="w-16 px-1.5 py-0.5 rounded-md bg-white text-slate-900 font-mono text-xs text-center focus:outline-none"
                      />
                    )}
                  </div>
                  <div className="pl-5 flex flex-wrap gap-2">
                    {activeProject.blocks.actions.map((act, idx) => (
                      <div
                        key={idx}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl ${act.color} shadow-sm`}
                      >
                        <span>{act.icon}</span>
                        <span>{act.text}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <pre className="rounded-xl bg-slate-900 text-cyan-300 p-3 text-xs font-mono overflow-x-auto leading-relaxed">
                {dynamicPython}
              </pre>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
