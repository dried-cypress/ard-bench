"use client";

import React from "react";
import type {
  CircuitComponent,
  CircuitWire,
  EnvironmentState,
  SimTelemetry,
} from "@/lib/sim/types";
import { BreadboardCanvas } from "./BreadboardCanvas";

interface AnalysisLabViewProps {
  components: CircuitComponent[];
  wires: CircuitWire[];
  telemetry: SimTelemetry;
  env: EnvironmentState;
  selectedId: string | null;
  onSelectComponent: (id: string | null) => void;
  isSimulating: boolean;
  psuVoltage: number;
  psuCurrentLimit: number;
  onChangePsuVoltage: (v: number) => void;
  onChangePsuCurrentLimit: (a: number) => void;
}

export function AnalysisLabView({
  components,
  wires,
  telemetry,
  env,
  selectedId,
  onSelectComponent,
  isSimulating,
  psuVoltage,
  psuCurrentLimit,
  onChangePsuVoltage,
  onChangePsuCurrentLimit,
}: AnalysisLabViewProps) {
  const isCcMode = telemetry.totalCurrentA >= psuCurrentLimit * 0.96;

  // Build SVG path for Bode magnitude & phase
  const bodeW = 320;
  const bodeH = 128;
  const mapX = (idx: number, total: number) => 28 + (idx / Math.max(1, total - 1)) * (bodeW - 40);
  const mapDbY = (db: number) => 16 + ((10 - Math.max(-40, Math.min(10, db))) / 50) * (bodeH - 32);
  const mapPhaseY = (deg: number) => 16 + ((0 - Math.max(-90, Math.min(0, deg))) / 90) * (bodeH - 32);

  const magPath = telemetry.bodeData
    .map((pt, i) => `${i === 0 ? "M" : "L"} ${mapX(i, telemetry.bodeData.length).toFixed(1)} ${mapDbY(pt.gainDb).toFixed(1)}`)
    .join(" ");

  const phasePath = telemetry.bodeData
    .map((pt, i) => `${i === 0 ? "M" : "L"} ${mapX(i, telemetry.bodeData.length).toFixed(1)} ${mapPhaseY(pt.phaseDeg).toFixed(1)}`)
    .join(" ");

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Left/Center: Thermal Camera Breadboard */}
      <section className="lg:col-span-8 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300 font-semibold">
              🌡️ Thermal Simulation Active
            </span>
            <span className="font-mono text-slate-400">
              P_total: {telemetry.totalPowerW.toFixed(2)} W • Ambient: {env.ambientTempC.toFixed(0)} °C
            </span>
          </div>
          <span className="font-mono text-slate-400">
            SOA Warnings: {telemetry.drcIssues.length}
          </span>
        </div>

        <BreadboardCanvas
          components={components}
          wires={wires}
          telemetry={telemetry}
          env={env}
          selectedId={selectedId}
          onSelectComponent={onSelectComponent}
          isSimulating={isSimulating}
          showCurrentFlow={false}
          showThermal={true}
          showVoltages={false}
          showProbes={false}
        />
      </section>

      {/* Right Sidebar: Bode Plot + Monte Carlo + Virtual CC/CV Bench PSU */}
      <aside className="lg:col-span-4 space-y-3">
        {/* Card 1: AC Bode Plot */}
        <div className="rounded-2xl bg-[#141821] border border-[#262c3a] p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-100">AC Bode Plot (Gain &amp; Phase)</span>
            <span className="font-mono text-cyan-300">
              -3 dB @ {telemetry.cutoffFreqHz >= 1000
                ? `${(telemetry.cutoffFreqHz / 1000).toFixed(1)} kHz`
                : `${telemetry.cutoffFreqHz} Hz`}
            </span>
          </div>
          <div className="rounded-xl bg-[#0a0d13] border border-[#232938] p-2">
            <svg viewBox={`0 0 ${bodeW} ${bodeH}`} className="w-full h-32">
              {[24, 52, 80, 108].map((gy) => (
                <line key={gy} x1="28" y1={gy} x2={bodeW - 10} y2={gy} stroke="#1e293b" strokeWidth="1" />
              ))}
              <path d={magPath} fill="none" stroke="#22d3ee" strokeWidth="2.2" />
              <path d={phasePath} fill="none" stroke="#f59e0b" strokeWidth="1.6" strokeDasharray="4 3" />
              <text x="6" y="22" fill="#64748b" fontSize="8" fontFamily="monospace">0dB</text>
              <text x="2" y="108" fill="#64748b" fontSize="8" fontFamily="monospace">-40</text>
              <text x="30" y="124" fill="#64748b" fontSize="8" fontFamily="monospace">10 Hz</text>
              <text x="155" y="124" fill="#64748b" fontSize="8" fontFamily="monospace">10 kHz</text>
              <text x="275" y="124" fill="#64748b" fontSize="8" fontFamily="monospace">1 MHz</text>
            </svg>
          </div>
        </div>

        {/* Card 2: Monte Carlo 10% Tolerance Sweep */}
        <div className="rounded-2xl bg-[#141821] border border-[#262c3a] p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-100">Monte Carlo Sweep (10% Tol.)</span>
            <span className="font-mono text-slate-400">N = 100 runs</span>
          </div>
          <div className="rounded-xl bg-[#0a0d13] border border-[#232938] p-2">
            <svg viewBox={`0 0 ${bodeW} ${bodeH}`} className="w-full h-28">
              {[24, 60, 96].map((gy) => (
                <line key={gy} x1="28" y1={gy} x2={bodeW - 10} y2={gy} stroke="#1e293b" strokeWidth="1" />
              ))}
              {telemetry.monteCarloCurves.map((curve, idx) => {
                const path = curve
                  .map((db, i) => `${i === 0 ? "M" : "L"} ${mapX(i, curve.length).toFixed(1)} ${mapDbY(db).toFixed(1)}`)
                  .join(" ");
                return (
                  <path
                    key={idx}
                    d={path}
                    fill="none"
                    stroke={idx === 4 || idx === 5 ? "#22d3ee" : "#38bdf8"}
                    strokeWidth={idx === 4 ? 1.8 : 1.1}
                    opacity={idx === 4 ? 0.95 : 0.35}
                  />
                );
              })}
            </svg>
          </div>
        </div>

        {/* Card 3: Interactive Virtual Bench Power Supply */}
        <div className="rounded-2xl bg-[#141821] border border-[#262c3a] p-3.5 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-100">Virtual Bench Power Supply</span>
            <span
              className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${
                isCcMode
                  ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                  : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
              }`}
            >
              {isCcMode ? "CC LIMIT" : "CV MODE"}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 font-mono text-center">
            <div className="rounded-xl bg-[#090c11] border border-[#232938] p-2">
              <div className="text-lg font-bold text-cyan-400">{psuVoltage.toFixed(2)}</div>
              <div className="text-[10px] text-slate-500">VOLTS</div>
            </div>
            <div className="rounded-xl bg-[#090c11] border border-[#232938] p-2">
              <div className="text-lg font-bold text-amber-400">
                {Math.min(psuCurrentLimit, telemetry.totalCurrentA).toFixed(2)}
              </div>
              <div className="text-[10px] text-slate-500">AMPS</div>
            </div>
            <div className="rounded-xl bg-[#090c11] border border-[#232938] p-2">
              <div className="text-lg font-bold text-slate-200">{telemetry.totalPowerW.toFixed(2)}</div>
              <div className="text-[10px] text-slate-500">WATTS</div>
            </div>
          </div>

          <div className="space-y-2 text-xs font-mono">
            <label className="block space-y-1">
              <div className="flex justify-between text-slate-400">
                <span>Output Voltage</span>
                <span className="text-cyan-300">{psuVoltage.toFixed(1)} V</span>
              </div>
              <input
                type="range"
                min="3.0"
                max="20.0"
                step="0.5"
                value={psuVoltage}
                onChange={(e) => onChangePsuVoltage(Number(e.target.value))}
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between text-slate-400">
                <span>Current Limit</span>
                <span className="text-amber-300">{psuCurrentLimit.toFixed(2)} A</span>
              </div>
              <input
                type="range"
                min="0.2"
                max="3.0"
                step="0.1"
                value={psuCurrentLimit}
                onChange={(e) => onChangePsuCurrentLimit(Number(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </label>
          </div>
        </div>
      </aside>
    </div>
  );
}
