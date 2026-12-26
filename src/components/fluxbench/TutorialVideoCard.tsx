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
  { timeSec: 86, label: "Kids Academy Quests", badge: "1:26" },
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
  const isLight = theme === "light";

  const jumpTo = (idx: number, sec: number) => {
    setActiveChapter(idx);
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
      <div className="relative bg-black aspect-video w-full">
        <video
          ref={videoRef}
          controls
          preload="metadata"
          playsInline
          poster="/videos/fluxbench-getting-started-poster.jpg"
          onTimeUpdate={handleTimeUpdate}
          className="w-full h-full object-cover"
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
