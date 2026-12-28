"use client";

import React, { useRef, useState } from "react";
import { Play, Sparkles, Volume2 } from "lucide-react";

export interface VideoChapter {
  timeSec: number;
  label: string;
  badge: string;
}

export const TUTORIAL_CHAPTERS: VideoChapter[] = [
  { timeSec: 0, label: "Welcome", badge: "0:00" },
  { timeSec: 5, label: "Electricity = Water", badge: "0:05" },
  { timeSec: 33, label: "Inside a Breadboard", badge: "0:33" },
  { timeSec: 48, label: "Why You Must Wire", badge: "0:48" },
  { timeSec: 65, label: "Light Your First LED", badge: "1:05" },
  { timeSec: 86, label: "Learning Academy Quests", badge: "1:26" },
];

interface TutorialVideoCardProps {
  theme?: "dark" | "light";
  compact?: boolean;
  onStartBuilding?: () => void;
  onOpenAcademy?: () => void;
}

export function TutorialVideoCard({
  theme = "dark",
  compact = false,
  onStartBuilding,
  onOpenAcademy,
}: TutorialVideoCardProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [activeChapter, setActiveChapter] = useState(0);
  const [hasStarted, setHasStarted] = useState(false);
  const isLight = theme === "light";

  const startPlayback = () => {
    setHasStarted(true);
    const v = videoRef.current;
    if (!v) return;
    v.play().catch(() => {});
  };

  const jumpTo = (idx: number, sec: number) => {
    setActiveChapter(idx);
    setHasStarted(true);
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = sec;
    v.play().catch(() => {});
  };

  const handleTimeUpdate = () => {
    const v = videoRef.current;
    if (!v) return;
    const t = v.currentTime;
    let found = 0;
    for (let i = 0; i < TUTORIAL_CHAPTERS.length; i++) {
      if (t >= TUTORIAL_CHAPTERS[i].timeSec - 0.3) found = i;
    }
    if (found !== activeChapter) setActiveChapter(found);
  };

  return (
    <div
      className={`rounded-3xl border overflow-hidden shadow-2xl ${
        isLight
          ? "bg-white border-slate-200 shadow-slate-200/70"
          : "bg-[#111621] border-[#263044] shadow-black/50"
      }`}
    >
      {/* Video header bar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b ${
          isLight ? "bg-slate-50 border-slate-200" : "bg-[#0d111a] border-[#232b3d]"
        }`}
      >
        <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-500 border border-cyan-500/30 text-[11px]">
            <Volume2 className="w-3 h-3" /> Narrated Tutorial
          </span>
          <span className={isLight ? "text-slate-900" : "text-slate-100"}>
            {compact
              ? "New to circuits? Watch how breadboards, wiring & electricity work!"
              : "First-Time Guide: Water Analogy, Breadboard & Your First LED"}
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] font-mono text-slate-400">
          <Sparkles className="w-3 h-3 text-amber-400" />
          <span>Real Live Capture • Captions Included</span>
        </div>
      </div>

      {/* Responsive 16:9 video frame */}
      <div className="relative bg-black aspect-video w-full overflow-hidden">
        <video
          ref={videoRef}
          controls={hasStarted}
          preload="metadata"
          playsInline
          poster="/videos/fluxbench-getting-started-poster.jpg"
          onPlay={() => setHasStarted(true)}
          onEnded={() => setHasStarted(false)}
          onTimeUpdate={handleTimeUpdate}
          className={`w-full h-full object-cover transition duration-500 ${
            hasStarted ? "scale-100 brightness-100" : "scale-[1.01] brightness-75"
          }`}
        >
          <source src="/videos/fluxbench-getting-started.mp4" type="video/mp4" />
          <track
            kind="captions"
            src="/videos/fluxbench-getting-started.vtt"
            srcLang="en"
            label="English"
            default
          />
          Your browser does not support HTML5 video.
        </video>

        {/* Shadowed scrim + large centered Play button before playback */}
        {!hasStarted && (
          <button
            type="button"
            onClick={startPlayback}
            aria-label="Play FluxBench tutorial video"
            className="group absolute inset-0 flex flex-col items-center justify-center gap-4 bg-gradient-to-t from-slate-950/80 via-slate-950/55 to-slate-950/45 backdrop-blur-[1.5px] transition hover:via-slate-950/45 cursor-pointer"
          >
            {/* Large glowing play circle */}
            <span className="relative flex items-center justify-center">
              <span className="absolute w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-cyan-400/25 blur-md animate-pulse" />
              <span className="absolute w-20 h-20 sm:w-24 sm:h-24 rounded-full border-2 border-cyan-300/60 group-hover:scale-110 transition-transform duration-300" />
              <span className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-cyan-500 group-hover:bg-cyan-400 text-slate-950 flex items-center justify-center shadow-2xl shadow-cyan-500/50 group-hover:scale-105 transition-all duration-200">
                <Play className="w-9 h-9 sm:w-11 sm:h-11 fill-slate-950 translate-x-0.5" />
              </span>
            </span>

            {/* Crisp video label pill */}
            <span className="flex flex-col items-center gap-1 px-4 py-2 rounded-2xl bg-slate-950/80 border border-white/15 shadow-xl backdrop-blur">
              <span className="text-sm sm:text-base font-extrabold text-white tracking-tight">
                Play Tutorial Video{" "}
                <span className="ml-1.5 font-mono text-xs px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-400/30">
                  1:36
                </span>
              </span>
              <span className="text-[11px] sm:text-xs text-slate-300">
                Water Analogy • Breadboard Basics • Wiring Your First LED
              </span>
            </span>
          </button>
        )}
      </div>

      {/* Chapter jump pills */}
      <div
        className={`px-4 sm:px-5 py-3 border-t flex flex-wrap items-center justify-between gap-2 ${
          isLight ? "bg-slate-50 border-slate-200" : "bg-[#0d111a] border-[#232b3d]"
        }`}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {TUTORIAL_CHAPTERS.map((ch, idx) => {
            const active = activeChapter === idx;
            return (
              <button
                key={ch.label}
                type="button"
                onClick={() => jumpTo(idx, ch.timeSec)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                  active
                    ? "bg-cyan-500 text-slate-950 shadow-sm"
                    : isLight
                    ? "bg-white border border-slate-200 text-slate-700 hover:border-cyan-400"
                    : "bg-[#151c29] border border-[#2a3448] text-slate-300 hover:border-cyan-400/60 hover:text-cyan-200"
                }`}
              >
                <Play className="w-2.5 h-2.5 fill-current" />
                <span>{ch.label}</span>
                <span className={active ? "text-slate-900/80 font-mono" : "text-slate-400 font-mono"}>
                  {ch.badge}
                </span>
              </button>
            );
          })}
        </div>

        {(onStartBuilding || onOpenAcademy) && (
          <div className="flex items-center gap-2">
            {onStartBuilding && (
              <button
                type="button"
                onClick={onStartBuilding}
                className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
              >
                Try It Live →
              </button>
            )}
            {onOpenAcademy && (
              <button
                type="button"
                onClick={onOpenAcademy}
                className="px-3 py-1 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-bold text-xs cursor-pointer"
              >
                Open Academy
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
