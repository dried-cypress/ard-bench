"use client";

import React from "react";
import { CIRCUIT_PRESETS } from "@/lib/sim/presets";

interface WelcomeHomeViewProps {
  theme: "dark" | "light";
  onOpenStudio: () => void;
  onOpenAcademy: () => void;
  onOpenAcademyCourse: (presetId: string) => void;
}

export function WelcomeHomeView({ theme, onOpenStudio, onOpenAcademy, onOpenAcademyCourse }: WelcomeHomeViewProps) {
  const light = theme === "light";
  const line = light ? "border-[#dedbd2]" : "border-[#3b3935]";
  const hover = light ? "hover:bg-[#f1efea]" : "hover:bg-[#262523]";

  return (
    <div className="max-w-3xl mx-auto px-4 py-12 sm:py-20 space-y-10">
      <div className="space-y-3">
        <h1 className="text-4xl sm:text-5xl">What will you build today?</h1>
        <p className="text-slate-400 max-w-xl">Wire up a circuit in your browser, run it, and see what happens before you touch a real part.</p>
      </div>

      <div className="flex flex-wrap gap-3">
        <button onClick={onOpenStudio} className="rounded-lg bg-violet-600 hover:bg-violet-700 text-white px-4 py-2.5 font-medium cursor-pointer">
          Open the breadboard
        </button>
        <button onClick={onOpenAcademy} className={`rounded-lg border ${line} ${hover} px-4 py-2.5 font-medium cursor-pointer`}>
          Go to Learning Academy
        </button>
      </div>

      <section className="space-y-2">
        <h2 className="text-xl">Start with a project</h2>
        <ul className={`border-t ${line}`}>
          {CIRCUIT_PRESETS.slice(0, 6).map((p) => (
            <li key={p.id} className={`border-b ${line}`}>
              <button onClick={() => onOpenAcademyCourse(p.id)} className={`w-full text-left px-2 py-3 ${hover} cursor-pointer`}>
                <span className="block font-medium">{p.name}</span>
                <span className="block text-sm text-slate-400">{p.subtitle}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
