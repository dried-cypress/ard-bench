"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw, Volume2, X } from "lucide-react";
import { playContinuityBeep } from "@/lib/sim/audio";
import { findPluggedBreadboardHole, getPinOffset } from "@/lib/sim/breadboard";
import type { CircuitComponent, SimTelemetry } from "@/lib/sim/types";

type DmmMode = "VDC" | "MA" | "OHM" | "CONT";

interface ProbeReading {
  label: string;
  voltageV: number;
  netId: string | null;
  comp: CircuitComponent | null;
  pin: string | null;
}

function sampleProbePoint(
  pt: { x: number; y: number },
  components: CircuitComponent[],
  telemetry: SimTelemetry
): ProbeReading {
  // 1. Check nearest component pin within 16px
  let bestDist = 16;
  let bestPin: { comp: CircuitComponent; pin: string; idx: number } | null = null;
  for (const c of components) {
    if (c.placed === false) continue;
    for (let idx = 0; idx < c.pins.length; idx++) {
      const pin = c.pins[idx];
      const off = getPinOffset(c, pin);
      const d = Math.hypot(c.x + off.dx - pt.x, c.y + off.dy - pt.y);
      if (d < bestDist) {
        bestDist = d;
        bestPin = { comp: c, pin, idx };
      }
    }
  }

  if (bestPin) {
    const { comp, pin, idx } = bestPin;
    const st = telemetry.componentStats[comp.id];
    const isNeg = pin === "-" || pin === "GND" || pin === "K" || pin === "S" || pin === "E" || idx === 1;
    const v =
      comp.kind === "ground"
        ? 0
        : st
        ? isNeg && comp.pins.length >= 2
          ? st.nodeVNeg
          : st.nodeVPos
        : 0;
    const off = getPinOffset(comp, pin);
    const hole = findPluggedBreadboardHole(comp.x + off.dx, comp.y + off.dy, 10, 10);
    const netId = hole
      ? telemetry.stripNetIds[hole.strip] ?? hole.strip
      : `${comp.id}:${pin}`;
    return {
      label: `${comp.label.split(" ")[0]}:${pin}`,
      voltageV: v,
      netId,
      comp,
      pin,
    };
  }

  // 2. Check breadboard strip / rail hole
  const hole = findPluggedBreadboardHole(pt.x, pt.y, 13, 11);
  if (hole) {
    const v = telemetry.stripVoltages[hole.strip] ?? 0;
    const netId = telemetry.stripNetIds[hole.strip] ?? hole.strip;
    const prettyStrip = hole.strip
      .replace("RAIL_TOP_POS", "Top + Rail")
      .replace("RAIL_TOP_NEG", "Top − Rail")
      .replace("RAIL_BOT_POS", "Bot + Rail")
      .replace("RAIL_BOT_NEG", "Bot − Rail")
      .replace(/^COL_(\d+)_(TOP|BOT)$/, (_, col, half) => `Col ${Number(col) + 1} (${half === "TOP" ? "a-e" : "f-j"})`);
    return {
      label: prettyStrip,
      voltageV: v,
      netId,
      comp: null,
      pin: null,
    };
  }

  return { label: "Air (Drag tip to pin/hole)", voltageV: 0, netId: null, comp: null, pin: null };
}

interface MultimeterPanelProps {
  components: CircuitComponent[];
  telemetry: SimTelemetry;
  probes: { red: { x: number; y: number }; black: { x: number; y: number } };
  soundEnabled: boolean;
  onResetProbes: () => void;
  onClose: () => void;
}

export function MultimeterPanel({
  components,
  telemetry,
  probes,
  soundEnabled,
  onResetProbes,
  onClose,
}: MultimeterPanelProps) {
  const [dmmMode, setDmmMode] = useState<DmmMode>("VDC");
  const lastBeepRef = useRef<number>(0);

  const redReading = useMemo(
    () => sampleProbePoint(probes.red, components, telemetry),
    [probes.red, components, telemetry]
  );
  const blackReading = useMemo(
    () => sampleProbePoint(probes.black, components, telemetry),
    [probes.black, components, telemetry]
  );

  const sameNet = Boolean(
    redReading.netId && blackReading.netId && redReading.netId === blackReading.netId
  );

  const deltaV = redReading.voltageV - blackReading.voltageV;

  const probedComp = redReading.comp ?? blackReading.comp;
  const probedStat = probedComp ? telemetry.componentStats[probedComp.id] : null;

  // Continuity beep when in CONT mode and both probes touch the same electrical net
  useEffect(() => {
    if (dmmMode !== "CONT" || !sameNet || !soundEnabled) return;
    const now = Date.now();
    if (now - lastBeepRef.current > 550) {
      lastBeepRef.current = now;
      playContinuityBeep();
    }
  }, [dmmMode, sameNet, soundEnabled, probes.red.x, probes.red.y, probes.black.x, probes.black.y]);

  const readout = useMemo(() => {
    if (dmmMode === "VDC") {
      return {
        value: `${deltaV >= 0 ? "" : "−"}${Math.abs(deltaV).toFixed(2)}`,
        unit: "V DC",
        sub: `RED ${redReading.voltageV.toFixed(2)}V  •  COM ${blackReading.voltageV.toFixed(2)}V`,
        tone: "text-emerald-300",
      };
    }
    if (dmmMode === "MA") {
      const ma = probedStat ? probedStat.currentA * 1000 : telemetry.totalCurrentA * 1000;
      return {
        value: ma.toFixed(1),
        unit: "mA",
        sub: probedComp ? `Through ${probedComp.label}` : "Total Circuit Supply Draw",
        tone: "text-cyan-300",
      };
    }
    if (dmmMode === "OHM") {
      if (sameNet) {
        return { value: "0.1", unit: "Ω", sub: "Direct Short / Shared Strip", tone: "text-emerald-300" };
      }
      if (probedComp?.kind === "resistor") {
        return {
          value: probedComp.value >= 1000 ? (probedComp.value / 1000).toFixed(2) : String(probedComp.value),
          unit: probedComp.value >= 1000 ? "kΩ" : "Ω",
          sub: `Measured across ${probedComp.label}`,
          tone: "text-amber-300",
        };
      }
      if (probedComp?.kind === "potentiometer") {
        const eff = Math.round(((probedComp.params?.wiperPct ?? 50) / 100) * probedComp.value);
        return {
          value: (eff / 1000).toFixed(2),
          unit: "kΩ",
          sub: `Wiper @ ${probedComp.params?.wiperPct ?? 50}%`,
          tone: "text-amber-300",
        };
      }
      if (probedComp?.kind === "fuse") {
        const blown = Boolean(probedComp.params?.fuseBlown || probedStat?.fuseTripped);
        return {
          value: blown ? "OL" : "0.2",
          unit: blown ? "" : "Ω",
          sub: blown ? "Open Circuit (Fuse Blown!)" : "Fuse Intact",
          tone: blown ? "text-rose-400" : "text-emerald-300",
        };
      }
      if (probedStat && probedStat.currentA > 0.0005) {
        const rEst = Math.abs(probedStat.voltageDrop) / probedStat.currentA;
        return {
          value: rEst >= 1000 ? (rEst / 1000).toFixed(2) : rEst.toFixed(0),
          unit: rEst >= 1000 ? "kΩ" : "Ω",
          sub: `Effective Load (${probedComp?.label ?? "Branch"})`,
          tone: "text-amber-300",
        };
      }
      return { value: "OL", unit: "MΩ", sub: "Open Loop — touch both probes to pins", tone: "text-slate-400" };
    }

    // CONT mode
    return sameNet
      ? {
          value: "BEEP!",
          unit: "0.0 Ω",
          sub: "Connected! Both probes share one electrical net",
          tone: "text-emerald-300",
        }
      : {
          value: "OPEN",
          unit: "∞ Ω",
          sub: "No direct continuity between Red & Black tips",
          tone: "text-slate-400",
        };
  }, [dmmMode, deltaV, redReading, blackReading, probedStat, probedComp, sameNet, telemetry.totalCurrentA]);

  return (
    <div className="rounded-2xl bg-[#111722] border-2 border-amber-500/50 p-3 shadow-2xl space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 font-black text-[10px] font-mono">
            DMM
          </span>
          <span className="text-xs font-bold text-slate-100">Virtual Digital Multimeter</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={onResetProbes}
            title="Reset Probe Positions"
            className="p-1 rounded-lg bg-[#1a2232] hover:bg-[#243046] text-slate-300 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onClose}
            title="Hide Multimeter"
            className="p-1 rounded-lg bg-[#1a2232] hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Backlit LCD Display */}
      <div className="keep-dark rounded-xl bg-[#091214] border border-emerald-500/35 px-3 py-2 font-mono">
        <div className="flex items-baseline justify-between gap-2">
          <span className={`text-2xl font-black tracking-tight ${readout.tone}`}>
            {readout.value}
          </span>
          <span className="text-xs font-bold text-slate-300">{readout.unit}</span>
        </div>
        <div className="text-[10px] text-slate-400 truncate mt-0.5">{readout.sub}</div>
      </div>

      {/* Mode Dial Buttons */}
      <div className="grid grid-cols-4 gap-1 text-[11px] font-mono">
        {(
          [
            ["VDC", "V DC"],
            ["MA", "mA"],
            ["OHM", "Ω"],
            ["CONT", "🔊 Cont"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setDmmMode(id)}
            className={`py-1 rounded-lg border font-bold transition cursor-pointer ${
              dmmMode === id
                ? "bg-amber-500 text-slate-950 border-amber-400"
                : "bg-[#0d1017] text-slate-300 border-[#262c3a] hover:border-slate-500"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Live Probe Contact Readout */}
      <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono">
        <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-2 py-1 truncate">
          <span className="text-rose-400 font-bold">RED +: </span>
          <span className="text-slate-200">{redReading.label}</span>
        </div>
        <div className="rounded-lg bg-slate-800/70 border border-slate-600/50 px-2 py-1 truncate">
          <span className="text-slate-400 font-bold">BLK −: </span>
          <span className="text-slate-200">{blackReading.label}</span>
        </div>
      </div>

      {dmmMode === "CONT" && !soundEnabled && (
        <div className="flex items-center gap-1.5 text-[10px] text-amber-300">
          <Volume2 className="w-3 h-3 shrink-0" />
          <span>Tip: Enable sound in the top bar to hear continuity beeps!</span>
        </div>
      )}
    </div>
  );
}
