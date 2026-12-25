"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Circle, Sparkles, Volume2, VolumeX, X } from "lucide-react";
import { playStepSuccessChime } from "@/lib/sim/audio";
import type { GuideChapterId } from "@/lib/sim/knowledge";
import { isBatteryOrSource } from "@/lib/sim/solver";
import type { CircuitComponent, CircuitWire, ComponentKind, SimTelemetry } from "@/lib/sim/types";

interface BuildAlongCoachProps {
  components: CircuitComponent[];
  wires: CircuitWire[];
  telemetry: SimTelemetry;
  soundEnabled: boolean;
  onClearBoard: () => void;
  onQuickAdd: (kind: ComponentKind) => void;
  onOpenGuide: (chapter: GuideChapterId) => void;
  onClose: () => void;
}

export function BuildAlongCoach({
  components,
  wires,
  telemetry,
  soundEnabled,
  onClearBoard,
  onQuickAdd,
  onOpenGuide,
  onClose,
}: BuildAlongCoachProps) {
  const [playingAudio, setPlayingAudio] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const prevDoneCountRef = useRef<number>(0);

  const steps = useMemo(() => {
    const hasPower = components.some(
      (c) => c.placed !== false && isBatteryOrSource(c.kind)
    );
    const hasPowerWireToBoard = wires.some(
      (w) =>
        (w.fromComp === "__breadboard__" || w.toComp === "__breadboard__") &&
        components.some(
          (c) =>
            isBatteryOrSource(c.kind) &&
            (w.fromComp === c.id || w.toComp === c.id)
        )
    );
    const hasResistor = components.some((c) => c.placed !== false && c.kind === "resistor");
    const hasLed = components.some((c) => c.placed !== false && c.kind === "led");
    const ledLitSafely = components.some((c) => {
      if (c.kind !== "led" || c.placed === false) return false;
      const st = telemetry.componentStats[c.id];
      return Boolean(st && st.litIntensity > 0.2 && !st.smoking);
    });

    return [
      {
        id: "power",
        title: "Add a Battery or Power Supply",
        hint: "Drop a 9V, 4×AA, or Bench PSU to give electrons voltage pressure.",
        done: hasPower,
        audioSrc: "/audio/guide/02-power.mp3",
        chapter: "power" as GuideChapterId,
        quickAction: !hasPower ? { label: "+ Add 9V Battery", kind: "battery_9v" as ComponentKind } : null,
      },
      {
        id: "rails",
        title: "Wire Battery to Breadboard Rails",
        hint: "Click the red + terminal on your battery, then click a top Red + breadboard rail socket (and − to Blue − rail).",
        done: hasPowerWireToBoard || ledLitSafely,
        audioSrc: "/audio/guide/01-breadboard.mp3",
        chapter: "breadboard" as GuideChapterId,
        quickAction: null,
      },
      {
        id: "parts",
        title: "Seat a 330Ω Resistor & LED on the Board",
        hint: "Place both a Resistor and an LED onto the numbered breadboard columns so their pins auto-plug!",
        done: hasResistor && hasLed,
        audioSrc: "/audio/guide/03-resistors.mp3",
        chapter: "resistors" as GuideChapterId,
        quickAction: !hasResistor
          ? { label: "+ Add 330Ω Resistor", kind: "resistor" as ComponentKind }
          : !hasLed
          ? { label: "+ Add Green LED", kind: "led" as ComponentKind }
          : null,
      },
      {
        id: "lightup",
        title: "Complete the Loop & Light Up Safely!",
        hint: "Wire from Red + rail → Resistor → LED + → LED − → Blue − rail so current flows safely (~15-20 mA, no smoke!).",
        done: ledLitSafely,
        audioSrc: "/audio/guide/04-leds.mp3",
        chapter: "leds" as GuideChapterId,
        quickAction: null,
      },
    ];
  }, [components, wires, telemetry]);

  const doneCount = steps.filter((s) => s.done).length;
  const activeStep = steps.find((s) => !s.done) ?? steps[steps.length - 1];

  useEffect(() => {
    if (doneCount > prevDoneCountRef.current && soundEnabled) {
      playStepSuccessChime();
    }
    prevDoneCountRef.current = doneCount;
  }, [doneCount, soundEnabled]);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
    };
  }, []);

  const toggleVoice = () => {
    if (!audioRef.current) {
      audioRef.current = new Audio(activeStep.audioSrc);
      audioRef.current.onended = () => setPlayingAudio(false);
    }
    if (playingAudio) {
      audioRef.current.pause();
      setPlayingAudio(false);
      return;
    }
    if (!audioRef.current.src.endsWith(activeStep.audioSrc)) {
      audioRef.current.src = activeStep.audioSrc;
    }
    audioRef.current
      .play()
      .then(() => setPlayingAudio(true))
      .catch(() => setPlayingAudio(false));
  };

  return (
    <div className="rounded-2xl bg-gradient-to-br from-[#141927] to-[#111520] border border-violet-500/45 p-3.5 shadow-xl space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-violet-400" />
          <span className="text-xs font-bold text-violet-200">
            Interactive Build-Along Coach ({doneCount}/{steps.length})
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-[11px]">
          <button
            onClick={toggleVoice}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border font-semibold cursor-pointer ${
              playingAudio
                ? "bg-violet-500 text-white border-violet-400"
                : "bg-violet-500/15 hover:bg-violet-500/25 text-violet-200 border-violet-400/40"
            }`}
          >
            {playingAudio ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
            <span>{playingAudio ? "Stop Voice" : "Play Step Voice"}</span>
          </button>
          <button
            onClick={onClearBoard}
            className="px-2 py-1 rounded-lg bg-[#1a2133] hover:bg-[#232d45] text-slate-300 border border-[#2c3650] cursor-pointer"
            title="Start with a fresh blank breadboard"
          >
            Start Blank
          </button>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
            title="Close Coach"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-violet-400 to-emerald-400 transition-all duration-300"
          style={{ width: `${(doneCount / steps.length) * 100}%` }}
        />
      </div>

      {/* Step Checklist */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
        {steps.map((s, idx) => {
          const isCurrent = s.id === activeStep.id && !s.done;
          return (
            <div
              key={s.id}
              className={`rounded-xl p-2.5 border transition space-y-1.5 ${
                s.done
                  ? "bg-emerald-500/10 border-emerald-500/35"
                  : isCurrent
                  ? "bg-violet-500/15 border-violet-400/60"
                  : "bg-[#0d1017] border-[#232938] opacity-75"
              }`}
            >
              <div className="flex items-start gap-1.5">
                {s.done ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <Circle className="w-4 h-4 text-violet-400 shrink-0 mt-0.5" />
                )}
                <div className="font-semibold text-[11px] leading-snug text-slate-100">
                  {idx + 1}. {s.title}
                </div>
              </div>
              <p className="text-[10px] text-slate-400 leading-relaxed">{s.hint}</p>
              <div className="flex items-center gap-1.5 pt-0.5">
                {s.quickAction && (
                  <button
                    onClick={() => onQuickAdd(s.quickAction!.kind)}
                    className="px-2 py-0.5 rounded-md bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-300 text-[10px] font-semibold cursor-pointer"
                  >
                    {s.quickAction.label}
                  </button>
                )}
                {isCurrent && (
                  <button
                    onClick={() => onOpenGuide(s.chapter)}
                    className="text-[10px] text-violet-300 hover:underline cursor-pointer"
                  >
                    See Visual →
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {doneCount === steps.length && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/45 px-3 py-2 text-xs text-emerald-200 font-semibold flex items-center justify-between">
          <span>🎉 Mission Complete! Your breadboard circuit is powered and glowing safely!</span>
          <span className="font-mono text-[10px] text-emerald-300">Try dragging the Multimeter probes next!</span>
        </div>
      )}
    </div>
  );
}
