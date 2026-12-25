"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import {
  COMPONENT_KNOWLEDGE,
  GUIDE_CHAPTERS,
  type GuideChapterId,
} from "@/lib/sim/knowledge";
import type { ComponentKind } from "@/lib/sim/types";
import { ComponentThumbnail } from "./ComponentThumbnail";

interface InteractiveGuideModalProps {
  open: boolean;
  initialChapter?: GuideChapterId;
  focusComponentKind?: ComponentKind | null;
  onClose: () => void;
}

export function InteractiveGuideModal({
  open,
  initialChapter = "breadboard",
  focusComponentKind = null,
  onClose,
}: InteractiveGuideModalProps) {
  const [chapterId, setChapterId] = useState<GuideChapterId>(initialChapter);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [audioSource, setAudioSource] = useState<"elevenlabs" | "browser">("elevenlabs");

  // Interactive mini-sandbox states inside the animated guide!
  const [bbHighlight, setBbHighlight] = useState<"rails" | "cols" | "trench">("rails");
  const [demoOhms, setDemoOhms] = useState(330);
  const [ledReversed, setLedReversed] = useState(false);
  const [switchClosed, setSwitchClosed] = useState(true);
  const [pwmDuty, setPwmDuty] = useState(65);
  const [batType, setBatType] = useState<"1.5V" | "3.0V" | "3.7V" | "9.0V">("9.0V");

  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (open) {
      setChapterId(initialChapter);
    }
  }, [open, initialChapter]);

  const chapterIdx = Math.max(
    0,
    GUIDE_CHAPTERS.findIndex((c) => c.id === chapterId)
  );
  const chapter = GUIDE_CHAPTERS[chapterIdx] ?? GUIDE_CHAPTERS[0];
  const compInfo = focusComponentKind ? COMPONENT_KNOWLEDGE[focusComponentKind] : null;

  // Cycle breadboard highlight automatically during Chapter 1
  useEffect(() => {
    if (!open || chapterId !== "breadboard") return;
    const seq: ("rails" | "cols" | "trench")[] = ["rails", "cols", "trench"];
    let i = 0;
    const id = window.setInterval(() => {
      i = (i + 1) % seq.length;
      setBbHighlight(seq[i]);
    }, 3400);
    return () => window.clearInterval(id);
  }, [open, chapterId]);

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsPlaying(false);
    setProgress(0);
  };

  // Stop audio when modal closes or chapter changes
  useEffect(() => {
    stopAudio();
    return () => stopAudio();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapterId, open]);

  const playVoiceover = () => {
    if (isPlaying) {
      if (audioRef.current) audioRef.current.pause();
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      setIsPlaying(false);
      return;
    }

    const audio = new Audio(chapter.audioPath);
    audioRef.current = audio;
    setAudioSource("elevenlabs");

    audio.ontimeupdate = () => {
      if (audio.duration > 0) {
        setProgress((audio.currentTime / audio.duration) * 100);
      }
    };
    audio.onended = () => {
      setIsPlaying(false);
      setProgress(100);
    };
    audio.onerror = () => {
      // Seamless fallback to Web Speech API if static clip unavailable
      setAudioSource("browser");
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        const utter = new SpeechSynthesisUtterance(chapter.transcript);
        utter.rate = 0.98;
        utter.onend = () => {
          setIsPlaying(false);
          setProgress(100);
        };
        setIsPlaying(true);
        window.speechSynthesis.speak(utter);
      } else {
        setIsPlaying(false);
      }
    };

    setIsPlaying(true);
    audio.play().catch(() => {
      audio.onerror?.(new Event("error"));
    });
  };

  if (!open) return null;

  const demoMa = ledReversed ? 0 : Math.max(1, ((9 - 2) / Math.max(50, demoOhms)) * 1000);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-3xl bg-[#121621] border border-[#2a3245] shadow-2xl text-slate-100 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="px-5 py-4 border-b border-[#232a3b] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center text-cyan-300">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-bold text-base">Interactive Electronics &amp; Breadboard Guide</h2>
                <span className="px-2 py-0.5 rounded-full bg-violet-500/20 border border-violet-400/40 text-violet-300 text-[10px] font-mono">
                  ElevenLabs Voiceover
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Animated visual lessons — click inside each board to experiment while listening
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              stopAudio();
              onClose();
            }}
            className="p-2 rounded-xl bg-[#1a2030] hover:bg-[#242c40] text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Focused Component Deep-Dive Banner (when opened via "Learn More" from a clicked part!) */}
        {compInfo && focusComponentKind && (
          <div className="mx-5 mt-4 rounded-2xl bg-gradient-to-r from-cyan-500/12 via-sky-500/10 to-violet-500/12 border border-cyan-500/35 p-4 flex flex-col sm:flex-row items-start sm:items-center gap-4">
            <div className="w-20 h-16 rounded-xl bg-[#0b0e14] border border-[#262c3a] flex items-center justify-center shrink-0">
              <ComponentThumbnail kind={focusComponentKind} className="w-16 h-12" />
            </div>
            <div className="space-y-1 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-sm text-cyan-200">{compInfo.title}</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300">
                  {compInfo.typicalSpec}
                </span>
              </div>
              <p className="text-xs text-slate-200 leading-relaxed">{compInfo.summary}</p>
              <p className="text-xs text-slate-400">
                <strong className="text-amber-300">Analogy:</strong> {compInfo.analogy} •{" "}
                <strong className="text-emerald-300">How to wire:</strong> {compInfo.howToUse}
              </p>
            </div>
          </div>
        )}

        {/* Chapter Pill Navigation */}
        <div className="px-5 pt-4 flex items-center gap-1.5 overflow-x-auto">
          {GUIDE_CHAPTERS.map((ch) => {
            const active = ch.id === chapterId;
            return (
              <button
                key={ch.id}
                onClick={() => setChapterId(ch.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                  active
                    ? "bg-cyan-500 text-slate-950 shadow-sm"
                    : "bg-[#191f2e] hover:bg-[#232b3e] text-slate-300 border border-[#262e42]"
                }`}
              >
                {ch.number}. {ch.shortTitle}
              </button>
            );
          })}
        </div>

        {/* Main 2-Column Interactive Stage */}
        <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Live Animated Interactive SVG Board */}
          <div className="lg:col-span-7 rounded-2xl bg-[#0a0d13] border border-[#232a3b] p-4 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-cyan-300">
                Chapter {chapter.number}: {chapter.title}
              </span>
              <span className="font-mono text-[10px] text-slate-400">Interactive Animation</span>
            </div>

            {/* Chapter-Specific Live Interactive SVG */}
            <div className="rounded-xl bg-[#0d111a] border border-[#1f2636] p-2 overflow-hidden">
              <svg viewBox="0 0 540 260" className="w-full h-auto select-none">
                <defs>
                  <style>{`
                    @keyframes guideFlow { to { stroke-dashoffset: -28; } }
                    .g-flow { stroke-dasharray: 5 9; animation: guideFlow 0.7s linear infinite; }
                    @keyframes guidePulse { 0%,100% { opacity: 0.95; } 50% { opacity: 0.35; } }
                    .g-pulse { animation: guidePulse 1.3s ease-in-out infinite; }
                  `}</style>
                </defs>

                {/* CHAPTER 1: BREADBOARD X-RAY */}
                {chapterId === "breadboard" && (
                  <g>
                    <rect x="40" y="25" width="460" height="210" rx="16" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="2" />
                    {/* Horizontal Power Rails */}
                    <rect
                      x="58"
                      y="38"
                      width="424"
                      height="14"
                      rx="7"
                      fill={bbHighlight === "rails" ? "#ef4444" : "#fca5a5"}
                      opacity={bbHighlight === "rails" ? 0.95 : 0.4}
                      className={bbHighlight === "rails" ? "g-pulse" : ""}
                    />
                    <rect
                      x="58"
                      y="208"
                      width="424"
                      height="14"
                      rx="7"
                      fill={bbHighlight === "rails" ? "#3b82f6" : "#93c5fd"}
                      opacity={bbHighlight === "rails" ? 0.95 : 0.4}
                      className={bbHighlight === "rails" ? "g-pulse" : ""}
                    />
                    <text x="270" y="49" textAnchor="middle" fill="#ffffff" fontSize="9.5" fontWeight="800" fontFamily="monospace">
                      TOP RED (+) RAIL — CONNECTED HORIZONTALLY ACROSS →
                    </text>
                    <text x="270" y="219" textAnchor="middle" fill="#ffffff" fontSize="9.5" fontWeight="800" fontFamily="monospace">
                      BOTTOM BLUE (−) GROUND RAIL — CONNECTED HORIZONTALLY →
                    </text>

                    {/* Center Trench */}
                    <rect
                      x="58"
                      y="122"
                      width="424"
                      height="16"
                      rx="4"
                      fill={bbHighlight === "trench" ? "#f59e0b" : "#cbd5e1"}
                      opacity={bbHighlight === "trench" ? 0.95 : 0.9}
                    />
                    <text x="270" y="133" textAnchor="middle" fill={bbHighlight === "trench" ? "#0f172a" : "#475569"} fontSize="9" fontWeight="800" fontFamily="monospace">
                      CENTER TRENCH — SEPARATES TOP (a–e) FROM BOTTOM (f–j)
                    </text>

                    {/* Vertical 5-Hole Copper Strips */}
                    {Array.from({ length: 12 }).map((_, col) => {
                      const cx = 78 + col * 34;
                      const lit = bbHighlight === "cols" && (col === 2 || col === 5 || col === 8);
                      return (
                        <g key={col}>
                          <rect
                            x={cx - 8}
                            y="62"
                            width="16"
                            height="54"
                            rx="6"
                            fill={lit ? "#10b981" : "#cbd5e1"}
                            opacity={lit ? 0.9 : 0.45}
                            className={lit ? "g-pulse" : ""}
                          />
                          <rect
                            x={cx - 8}
                            y="144"
                            width="16"
                            height="54"
                            rx="6"
                            fill={lit ? "#10b981" : "#cbd5e1"}
                            opacity={lit ? 0.9 : 0.45}
                            className={lit ? "g-pulse" : ""}
                          />
                          {[70, 82, 94, 106, 152, 164, 176, 188].map((hy) => (
                            <circle key={hy} cx={cx} cy={hy} r="3" fill={lit ? "#ffffff" : "#475569"} />
                          ))}
                        </g>
                      );
                    })}
                  </g>
                )}

                {/* CHAPTER 2: BATTERIES & CLOSED LOOP */}
                {chapterId === "batteries" && (
                  <g>
                    {/* Battery Block */}
                    <rect x="42" y="75" width="90" height="110" rx="12" fill="#0f172a" stroke="#eab308" strokeWidth="2.5" />
                    <rect x="42" y="75" width="90" height="28" rx="10" fill="#ca8a04" />
                    <text x="87" y="94" textAnchor="middle" fill="#0f172a" fontSize="11" fontWeight="900" fontFamily="monospace">
                      BATTERY
                    </text>
                    <text x="87" y="138" textAnchor="middle" fill="#fef08a" fontSize="20" fontWeight="900" fontFamily="monospace">
                      {batType}
                    </text>
                    <circle cx="65" cy="70" r="8" fill="#ef4444" />
                    <text x="65" y="74" textAnchor="middle" fill="#fff" fontSize="11" fontWeight="900">+</text>
                    <circle cx="109" cy="70" r="8" fill="#3b82f6" />
                    <text x="109" y="74" textAnchor="middle" fill="#fff" fontSize="11" fontWeight="900">−</text>

                    {/* Closed Loop Wire Path */}
                    <path d="M 65 62 L 65 36 L 440 36 L 440 120" fill="none" stroke="#ef4444" strokeWidth="4" />
                    <path d="M 440 148 L 440 220 L 109 220 L 109 78" fill="none" stroke="#3b82f6" strokeWidth="4" />
                    <path d="M 65 62 L 65 36 L 440 36 L 440 220 L 109 220 L 109 78" fill="none" stroke="#67e8f9" strokeWidth="2.5" className="g-flow" />

                    {/* Glowing Lamp Load */}
                    <circle cx="440" cy="134" r="34" fill="#10b981" opacity="0.26" />
                    <circle cx="440" cy="134" r="20" fill="#10b981" stroke="#ffffff" strokeWidth="2" />
                    <text x="275" y="128" textAnchor="middle" fill="#e2e8f0" fontSize="12" fontWeight="700">
                      Complete Closed Loop = Current Flows!
                    </text>
                    <text x="275" y="148" textAnchor="middle" fill="#94a3b8" fontSize="10.5" fontFamily="monospace">
                      Red (+) Rail → Load → Blue (−) Return
                    </text>
                  </g>
                )}

                {/* CHAPTER 3: RESISTORS & OHM'S LAW */}
                {chapterId === "resistors" && (
                  <g>
                    <path d="M 45 130 L 175 130" stroke="#ef4444" strokeWidth="6" />
                    <path d="M 325 130 L 420 130" stroke="#22d3ee" strokeWidth="6" />
                    <path d="M 45 130 L 420 130" stroke="#ffffff" strokeWidth="3" className="g-flow" style={{ animationDuration: `${Math.max(0.3, demoOhms / 450)}s` }} />
                    {/* Giant Resistor Body */}
                    <rect x="175" y="96" width="150" height="68" rx="22" fill="#e6cfa5" stroke="#92400e" strokeWidth="3" />
                    <rect x="200" y="96" width="14" height="68" fill={demoOhms >= 1000 ? "#78350f" : "#f97316"} />
                    <rect x="230" y="96" width="14" height="68" fill={demoOhms >= 1000 ? "#1e293b" : "#f97316"} />
                    <rect x="260" y="96" width="14" height="68" fill={demoOhms >= 1000 ? "#dc2626" : "#78350f"} />
                    <rect x="292" y="96" width="10" height="68" fill="#eab308" />
                    {/* LED */}
                    <circle cx="455" cy="130" r={22 + Math.min(20, demoMa)} fill="#10b981" opacity={Math.min(0.55, demoMa / 40)} />
                    <circle cx="455" cy="130" r="18" fill="#10b981" opacity={Math.min(1, 0.25 + demoMa / 24)} stroke="#fff" strokeWidth="2" />
                    <text x="270" y="54" textAnchor="middle" fill="#67e8f9" fontSize="14" fontWeight="800" fontFamily="monospace">
                      R = {demoOhms} Ω  →  I = {demoMa.toFixed(1)} mA
                    </text>
                    <text x="270" y="216" textAnchor="middle" fill="#94a3b8" fontSize="11">
                      Higher Resistance (Ω) = Narrower Pipe = Safer, Gentler Current
                    </text>
                  </g>
                )}

                {/* CHAPTER 4: LEDS & POLARITY */}
                {chapterId === "leds" && (
                  <g>
                    <line x1="60" y1="130" x2="480" y2="130" stroke={ledReversed ? "#475569" : "#22d3ee"} strokeWidth="5" />
                    {!ledReversed && <line x1="60" y1="130" x2="480" y2="130" stroke="#ffffff" strokeWidth="2.5" className="g-flow" />}
                    <g transform="translate(270, 130)">
                      {!ledReversed && <circle r="46" fill="#10b981" opacity="0.3" />}
                      <polygon
                        points={ledReversed ? "28,-32 28,32 -28,0" : "-28,-32 -28,32 28,0"}
                        fill={ledReversed ? "#1e293b" : "#10b981"}
                        stroke={ledReversed ? "#f43f5e" : "#6ee7b7"}
                        strokeWidth="3"
                      />
                      <line x1={ledReversed ? -28 : 28} y1="-34" x2={ledReversed ? -28 : 28} y2="34" stroke="#ffffff" strokeWidth="4" />
                    </g>
                    <text x="90" y="108" fill="#ef4444" fontSize="13" fontWeight="800" fontFamily="monospace">+5V</text>
                    <text x="445" y="108" fill="#3b82f6" fontSize="13" fontWeight="800" fontFamily="monospace">GND</text>
                    <text x="270" y="218" textAnchor="middle" fill={ledReversed ? "#fb7185" : "#34d399"} fontSize="13" fontWeight="800">
                      {ledReversed ? "⛔ REVERSED — One-Way Valve Blocked (0.0 mA)" : "✅ FORWARD BIASED — Glowing Brightly!"}
                    </text>
                  </g>
                )}

                {/* CHAPTER 5: SWITCHES & SENSORS */}
                {chapterId === "sensors" && (
                  <g>
                    <line x1="60" y1="130" x2="210" y2="130" stroke="#ef4444" strokeWidth="5" />
                    <line x1="310" y1="130" x2="465" y2="130" stroke={switchClosed ? "#10b981" : "#475569"} strokeWidth="5" />
                    {switchClosed && <line x1="60" y1="130" x2="465" y2="130" stroke="#fff" strokeWidth="2.5" className="g-flow" />}
                    <circle cx="215" cy="130" r="8" fill="#22d3ee" />
                    <circle cx="305" cy="130" r="8" fill="#22d3ee" />
                    <line
                      x1="215"
                      y1="130"
                      x2="305"
                      y2={switchClosed ? 130 : 84}
                      stroke="#f59e0b"
                      strokeWidth="6"
                      strokeLinecap="round"
                    />
                    <circle cx="465" cy="130" r="22" fill={switchClosed ? "#22d3ee" : "#1e293b"} stroke="#fff" strokeWidth="2" />
                    <text x="270" y="215" textAnchor="middle" fill={switchClosed ? "#34d399" : "#fbbf24"} fontSize="13" fontWeight="800">
                      {switchClosed ? "Switch CLOSED → Path Complete (Load ON)" : "Switch OPEN → Path Broken (Load OFF)"}
                    </text>
                  </g>
                )}

                {/* CHAPTER 6: MCUS & PWM MOSFET */}
                {chapterId === "mcus" && (
                  <g>
                    <rect x="45" y="65" width="120" height="130" rx="12" fill="#065f46" stroke="#10b981" strokeWidth="2.5" />
                    <text x="105" y="122" textAnchor="middle" fill="#a7f3d0" fontSize="13" fontWeight="800" fontFamily="monospace">Pi Pico</text>
                    <text x="105" y="142" textAnchor="middle" fill="#67e8f9" fontSize="11" fontFamily="monospace">PWM {pwmDuty}%</text>
                    {/* Live PWM waveform */}
                    <path
                      d={`M 175 130 L 195 130 L 195 95 L ${195 + pwmDuty * 0.7} 95 L ${195 + pwmDuty * 0.7} 130 L 290 130`}
                      fill="none"
                      stroke="#22d3ee"
                      strokeWidth="3.5"
                    />
                    <rect x="295" y="95" width="70" height="70" rx="10" fill="#1e293b" stroke="#f59e0b" strokeWidth="2.2" />
                    <text x="330" y="135" textAnchor="middle" fill="#fde047" fontSize="11" fontWeight="800" fontFamily="monospace">MOSFET</text>
                    <line x1="365" y1="130" x2="430" y2="130" stroke="#f59e0b" strokeWidth="4" />
                    <circle cx="465" cy="130" r="30" fill="#475569" stroke="#cbd5e1" strokeWidth="2.5" />
                    <text x="465" y="134" textAnchor="middle" fill="#22d3ee" fontSize="11" fontWeight="800" fontFamily="monospace">
                      {Math.round((pwmDuty / 100) * 2400)} RPM
                    </text>
                    <text x="270" y="228" textAnchor="middle" fill="#94a3b8" fontSize="11">
                      Tiny 3.3V PWM Signal Controls Heavy 12V Motor Speed via MOSFET!
                    </text>
                  </g>
                )}
              </svg>
            </div>

            {/* Interactive Controls Below Each Chapter Animation */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              {chapterId === "breadboard" && (
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ["rails", "1. Power Rails (+) (−)"],
                      ["cols", "2. Vertical Columns"],
                      ["trench", "3. Center Trench"],
                    ] as const
                  ).map(([id, lbl]) => (
                    <button
                      key={id}
                      onClick={() => setBbHighlight(id)}
                      className={`px-2.5 py-1 rounded-lg border cursor-pointer ${
                        bbHighlight === id
                          ? "bg-emerald-500/20 border-emerald-400 text-emerald-300 font-semibold"
                          : "bg-[#151a26] border-[#262e42] text-slate-300"
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              )}

              {chapterId === "batteries" && (
                <div className="flex flex-wrap gap-1.5 font-mono">
                  {(["1.5V", "3.0V", "3.7V", "9.0V"] as const).map((v) => (
                    <button
                      key={v}
                      onClick={() => setBatType(v)}
                      className={`px-2.5 py-1 rounded-lg border cursor-pointer ${
                        batType === v
                          ? "bg-amber-500/20 border-amber-400 text-amber-300 font-bold"
                          : "bg-[#151a26] border-[#262e42] text-slate-300"
                      }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              )}

              {chapterId === "resistors" && (
                <label className="flex items-center gap-3 w-full font-mono text-slate-300">
                  <span>Slide Resistance:</span>
                  <input
                    type="range"
                    min="100"
                    max="2000"
                    step="10"
                    value={demoOhms}
                    onChange={(e) => setDemoOhms(Number(e.target.value))}
                    className="flex-1 accent-cyan-400 cursor-pointer"
                  />
                  <span className="text-cyan-300 font-bold">{demoOhms} Ω</span>
                </label>
              )}

              {chapterId === "leds" && (
                <button
                  onClick={() => setLedReversed((r) => !r)}
                  className="px-3.5 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-200 font-semibold cursor-pointer"
                >
                  ⇄ Flip LED Polarity ({ledReversed ? "Currently Reversed" : "Currently Forward"})
                </button>
              )}

              {chapterId === "sensors" && (
                <button
                  onClick={() => setSwitchClosed((s) => !s)}
                  className={`px-3.5 py-1.5 rounded-xl font-semibold cursor-pointer ${
                    switchClosed ? "bg-emerald-500 text-slate-950" : "bg-amber-500 text-slate-950"
                  }`}
                >
                  Toggle Switch ({switchClosed ? "CLOSED / ON" : "OPEN / OFF"})
                </button>
              )}

              {chapterId === "mcus" && (
                <label className="flex items-center gap-3 w-full font-mono text-slate-300">
                  <span>PWM Duty Cycle:</span>
                  <input
                    type="range"
                    min="10"
                    max="95"
                    value={pwmDuty}
                    onChange={(e) => setPwmDuty(Number(e.target.value))}
                    className="flex-1 accent-cyan-400 cursor-pointer"
                  />
                  <span className="text-cyan-300 font-bold">{pwmDuty}%</span>
                </label>
              )}
            </div>
          </div>

          {/* Right: ElevenLabs Voiceover Player + Transcript + Key Takeaways */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              {/* Studio Voiceover Player Card */}
              <div className="rounded-2xl bg-[#181e2c] border border-violet-500/40 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold text-violet-200">
                    <Volume2 className="w-4 h-4 text-violet-400" />
                    <span>Narrated Guide</span>
                  </div>
                  <span className="text-[10px] font-mono text-slate-400">
                    {audioSource === "elevenlabs" ? "ElevenLabs • Truman" : "Browser Speech"}
                  </span>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    onClick={playVoiceover}
                    className="px-4 py-2 rounded-xl bg-violet-500 hover:bg-violet-400 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow cursor-pointer"
                  >
                    {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{isPlaying ? "Pause Voiceover" : "Play Voiceover"}</span>
                  </button>
                  <button
                    onClick={() => {
                      stopAudio();
                      setTimeout(playVoiceover, 50);
                    }}
                    className="p-2 rounded-xl bg-[#0f131d] border border-[#2a3347] text-slate-300 hover:text-white cursor-pointer"
                    title="Replay"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <div className="flex-1 h-2 rounded-full bg-[#0d1018] overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-cyan-400 to-violet-400 transition-all duration-150"
                      style={{ width: `${Math.min(100, progress)}%` }}
                    />
                  </div>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed bg-[#0f131c] rounded-xl p-3 border border-[#242c3e]">
                  &ldquo;{chapter.transcript}&rdquo;
                </p>
              </div>

              {/* Key Takeaways */}
              <div className="rounded-2xl bg-[#161b28] border border-[#252d3f] p-4 space-y-2">
                <div className="text-xs font-semibold text-cyan-300 uppercase tracking-wider">
                  Key Takeaways
                </div>
                <ul className="space-y-1.5 text-xs text-slate-300">
                  {chapter.keyTakeaways.map((tip, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-emerald-400 font-bold">✓</span>
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
                <div className="pt-2 mt-2 border-t border-[#232b3d] flex items-center gap-2 text-xs text-amber-300">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>{chapter.tryItTip}</span>
                </div>
              </div>
            </div>

            {/* Prev / Next Chapter Footer */}
            <div className="flex items-center justify-between pt-2">
              <button
                onClick={() =>
                  setChapterId(GUIDE_CHAPTERS[Math.max(0, chapterIdx - 1)].id)
                }
                disabled={chapterIdx === 0}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#191f2e] border border-[#273045] text-xs text-slate-200 disabled:opacity-35 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Previous
              </button>
              <span className="text-xs font-mono text-slate-400">
                {chapterIdx + 1} / {GUIDE_CHAPTERS.length}
              </span>
              <button
                onClick={() =>
                  setChapterId(
                    GUIDE_CHAPTERS[Math.min(GUIDE_CHAPTERS.length - 1, chapterIdx + 1)].id
                  )
                }
                disabled={chapterIdx === GUIDE_CHAPTERS.length - 1}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold disabled:opacity-35 cursor-pointer"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
