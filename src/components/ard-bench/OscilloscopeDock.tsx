"use client";

import React, { useEffect, useRef, useState } from "react";
import type { SimTelemetry } from "@/lib/sim/types";

interface OscilloscopeDockProps {
  telemetry: SimTelemetry;
  isSimulating: boolean;
  pwmDuty: number;
  pwmFreqHz: number;
}

export function OscilloscopeDock({
  telemetry,
  isSimulating,
  pwmDuty,
  pwmFreqHz,
}: OscilloscopeDockProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [timeDivMs, setTimeDivMs] = useState(1.0);
  const [voltsDiv, setVoltsDiv] = useState(2.0);
  const [showFft, setShowFft] = useState(false);
  const [channels, setChannels] = useState({ ch1: true, ch2: true, ch3: false, logic: true });

  useEffect(() => {
    const canvas = canvasRef.current;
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

    // Scope grid
    ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 8; i++) {
      const gx = (w / 8) * i;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
    }
    for (let j = 1; j < 4; j++) {
      const gy = (h / 4) * j;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }

    if (showFft) {
      // Frequency spectrum bars derived from PWM fundamental & harmonics
      const bars = 32;
      const barW = w / bars - 4;
      for (let i = 0; i < bars; i++) {
        const harmonic = i === 3 ? 0.92 : i === 9 ? 0.52 : i === 15 ? 0.31 : i === 21 ? 0.18 : 0.06;
        const barH = harmonic * (h - 24);
        ctx.fillStyle = i % 6 === 3 ? "#22d3ee" : "rgba(34, 211, 238, 0.28)";
        ctx.fillRect(i * (w / bars) + 2, h - barH - 8, Math.max(3, barW), barH);
      }
      ctx.restore();
      return;
    }

    const { ch1Pwm, ch2Analog, ch3Current, ch4Logic } = telemetry.waveforms;
    const scaleY = (v: number, baseline: number, ampPx: number) =>
      baseline - (v / Math.max(1, voltsDiv * 2.5)) * ampPx;

    const plotSeries = (
      values: number[],
      color: string,
      baseline: number,
      ampPx: number,
      lineWidth = 2
    ) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.beginPath();
      const count = values.length;
      const zoom = Math.max(0.4, Math.min(2.0, 1 / timeDivMs));
      for (let i = 0; i < count; i++) {
        const x = (i / (count - 1)) * w * zoom;
        if (x > w + 4) break;
        const y = scaleY(values[i], baseline, ampPx);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };

    if (channels.ch1) {
      plotSeries(ch1Pwm, "#22d3ee", h * 0.34, h * 0.28, 2.2);
    }
    if (channels.ch2) {
      plotSeries(ch2Analog, "#f59e0b", h * 0.64, h * 0.26, 2.2);
    }
    if (channels.ch3) {
      plotSeries(
        ch3Current.map((a) => a * 4),
        "#10b981",
        h * 0.64,
        h * 0.22,
        1.8
      );
    }
    if (channels.logic) {
      // Magenta I2C digital square pulses at bottom
      ctx.strokeStyle = "#e879f9";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      const n = ch4Logic.length;
      for (let i = 0; i < n; i++) {
        const x = (i / (n - 1)) * w;
        const y = ch4Logic[i] ? h * 0.78 : h * 0.93;
        if (i === 0) ctx.moveTo(x, y);
        else {
          const prevY = ch4Logic[i - 1] ? h * 0.78 : h * 0.93;
          if (prevY !== y) ctx.lineTo(x, prevY);
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
    }

    ctx.restore();
  }, [telemetry, timeDivMs, voltsDiv, showFft, channels]);

  return (
    <div className="rounded-2xl bg-[#262523] border border-[#3b3935] p-3 text-slate-200 space-y-2.5">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold tracking-wide text-slate-300 uppercase text-[11px]">
            Oscilloscope &amp; Logic Analyzer
          </span>
          <span
            className={`px-2 py-0.5 rounded-full font-mono text-[10px] ${
              isSimulating
                ? "bg-emerald-500/15 text-emerald-400"
                : "bg-amber-500/15 text-amber-400"
            }`}
          >
            {isSimulating ? "TRIG'D" : "HOLD"}
          </span>
        </div>

        {/* Channel Pills */}
        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
          <button
            onClick={() => setChannels((c) => ({ ...c, ch1: !c.ch1 }))}
            className={`px-2 py-0.5 rounded-md border cursor-pointer ${
              channels.ch1
                ? "bg-cyan-500/15 border-cyan-400/50 text-cyan-300"
                : "border-[#3b3935] text-slate-500"
            }`}
          >
            CH1 PWM
          </button>
          <button
            onClick={() => setChannels((c) => ({ ...c, ch2: !c.ch2 }))}
            className={`px-2 py-0.5 rounded-md border cursor-pointer ${
              channels.ch2
                ? "bg-amber-500/15 border-amber-400/50 text-amber-300"
                : "border-[#3b3935] text-slate-500"
            }`}
          >
            CH2 V_cap
          </button>
          <button
            onClick={() => setChannels((c) => ({ ...c, ch3: !c.ch3 }))}
            className={`px-2 py-0.5 rounded-md border cursor-pointer ${
              channels.ch3
                ? "bg-emerald-500/15 border-emerald-400/50 text-emerald-300"
                : "border-[#3b3935] text-slate-500"
            }`}
          >
            CH3 I_load
          </button>
          <button
            onClick={() => setChannels((c) => ({ ...c, logic: !c.logic }))}
            className={`px-2 py-0.5 rounded-md border cursor-pointer ${
              channels.logic
                ? "bg-fuchsia-500/15 border-fuchsia-400/50 text-fuchsia-300"
                : "border-[#3b3935] text-slate-500"
            }`}
          >
            I2C Logic
          </button>
          <button
            onClick={() => setShowFft((v) => !v)}
            className={`px-2 py-0.5 rounded-md border cursor-pointer ${
              showFft
                ? "bg-violet-500/20 border-violet-400/60 text-violet-300"
                : "border-[#3b3935] text-slate-400"
            }`}
          >
            FFT
          </button>
        </div>
      </div>

      {/* Main Scope Display + Right Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <div className="lg:col-span-9 relative rounded-xl bg-[#171614] border border-[#3b3935] overflow-hidden">
          <canvas ref={canvasRef} className="w-full block" style={{ height: "148px" }} />
          {/* Decoded I2C Bus Badges */}
          {!showFft && channels.logic && (
            <div className="absolute bottom-1.5 left-2 flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
              {telemetry.i2cDecoded.map((pkt) => (
                <span
                  key={pkt.addr}
                  className="px-1.5 py-0.5 rounded bg-fuchsia-950/90 border border-fuchsia-500/40 text-fuchsia-300"
                >
                  {pkt.addr} • {pkt.reg}: {pkt.data}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Digital Knobs & Live Metrics */}
        <div className="lg:col-span-3 rounded-xl bg-[#1c1b19] border border-[#3b3935] p-2.5 flex flex-col justify-between gap-2 text-xs font-mono">
          <div className="space-y-1.5">
            <label className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Time/Div</span>
              <span className="text-cyan-300">{timeDivMs.toFixed(1)} ms</span>
            </label>
            <input
              type="range"
              min="0.5"
              max="2.5"
              step="0.5"
              value={timeDivMs}
              onChange={(e) => setTimeDivMs(Number(e.target.value))}
              className="w-full accent-cyan-400 cursor-pointer"
            />
            <label className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Volts/Div</span>
              <span className="text-amber-300">{voltsDiv.toFixed(1)} V</span>
            </label>
            <input
              type="range"
              min="1"
              max="5"
              step="0.5"
              value={voltsDiv}
              onChange={(e) => setVoltsDiv(Number(e.target.value))}
              className="w-full accent-amber-400 cursor-pointer"
            />
          </div>
          <div className="grid grid-cols-3 gap-1 pt-1 border-t border-[#3b3935] text-[10px]">
            <div>
              <div className="text-slate-500">Freq</div>
              <div className="text-slate-100">{(pwmFreqHz / 1000).toFixed(2)}k</div>
            </div>
            <div>
              <div className="text-slate-500">Vpp</div>
              <div className="text-cyan-300">{telemetry.supplyVoltageV.toFixed(2)}V</div>
            </div>
            <div>
              <div className="text-slate-500">Duty</div>
              <div className="text-amber-300">{pwmDuty}%</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
