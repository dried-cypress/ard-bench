"use client";

import React, { useState } from "react";
import { Check, Moon, Sparkles, Sun } from "lucide-react";

interface ThemeOnboardingModalProps {
  open: boolean;
  userName: string;
  currentTheme: "dark" | "light";
  onSelectTheme: (theme: "dark" | "light") => Promise<void>;
}

export function ThemeOnboardingModal({
  open,
  userName,
  currentTheme,
  onSelectTheme,
}: ThemeOnboardingModalProps) {
  const [picked, setPicked] = useState<"dark" | "light">(currentTheme);
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const handleConfirm = async () => {
    setSaving(true);
    try {
      await onSelectTheme(picked);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-3xl bg-[#131823] border border-[#2a3346] shadow-2xl p-6 space-y-5 text-slate-100">
        <div className="space-y-1.5 text-center">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Welcome to FluxBench, {userName}!</span>
          </div>
          <h2 className="text-lg font-extrabold tracking-tight">
            Pick Your Default Workbench Theme
          </h2>
          <p className="text-xs text-slate-400">
            We&apos;ll save your preference to your account in MongoDB. You can switch between Dark
            and Light anytime from the top toolbar.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {/* Dark Studio Option */}
          <button
            type="button"
            onClick={() => setPicked("dark")}
            className={`group text-left rounded-2xl p-4 border-2 transition cursor-pointer space-y-3 ${
              picked === "dark"
                ? "border-cyan-400 ring-2 ring-cyan-400/30 bg-[#0d111a]"
                : "border-[#262f42] hover:border-slate-500 bg-[#0d111a]"
            }`}
          >
            {/* Mini Preview */}
            <div className="keep-dark rounded-xl p-3 border border-slate-700/70 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex gap-1">
                  <span className="w-2 h-2 rounded-full bg-cyan-400" />
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  <span className="w-2 h-2 rounded-full bg-amber-400" />
                </div>
                <span className="text-[9px] font-mono text-cyan-300">DARK</span>
              </div>
              <div className="h-10 rounded-lg bg-slate-800/90 border border-slate-700 flex items-center justify-center gap-2">
                <span className="w-3 h-3 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
                <span className="h-1 w-10 rounded bg-cyan-400" />
                <span className="w-3 h-3 rounded-full bg-rose-400" />
              </div>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Moon className="w-4 h-4 text-cyan-400" />
                <span className="font-bold text-sm">Dark Studio</span>
              </div>
              {picked === "dark" && (
                <span className="w-5 h-5 rounded-full bg-cyan-500 text-slate-950 flex items-center justify-center">
                  <Check className="w-3.5 h-3.5" />
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              High-contrast neon probes, glowing LEDs, and crisp oscilloscopes for long lab sessions.
            </p>
          </button>

          {/* Light Lab Option */}
          <button
            type="button"
            onClick={() => setPicked("light")}
            className={`group text-left rounded-2xl p-4 border-2 transition cursor-pointer space-y-3 ${
              picked === "light"
                ? "border-amber-400 ring-2 ring-amber-400/30 bg-white text-slate-900"
                : "border-[#262f42] hover:border-slate-500 bg-slate-50 text-slate-900"
            }`}
          >
            {/* Mini Preview */}
            <div className="rounded-xl p-3 bg-slate-100 border border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex gap-1">
                  <span className="w-2 h-2 rounded-full bg-teal-500" />
                  <span className="w-2 h-2 rounded-full bg-sky-500" />
                  <span className="w-2 h-2 rounded-full bg-amber-500" />
                </div>
                <span className="text-[9px] font-mono text-teal-700 font-bold">LIGHT</span>
              </div>
              <div className="h-10 rounded-lg bg-white border border-slate-200 flex items-center justify-center gap-2">
                <span className="w-3 h-3 rounded-full bg-emerald-500" />
                <span className="h-1 w-10 rounded bg-sky-500" />
                <span className="w-3 h-3 rounded-full bg-rose-500" />
              </div>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sun className="w-4 h-4 text-amber-500" />
                <span className="font-bold text-sm text-slate-900">Light Lab</span>
              </div>
              {picked === "light" && (
                <span className="w-5 h-5 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center">
                  <Check className="w-3.5 h-3.5" />
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Bright, classroom-friendly daylight workspace ideal for sunny desks and clear printing.
            </p>
          </button>
        </div>

        <button
          type="button"
          onClick={handleConfirm}
          disabled={saving}
          className="w-full py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-extrabold text-xs shadow transition cursor-pointer"
        >
          {saving
            ? "Saving preference..."
            : `Continue with ${picked === "dark" ? "Dark Studio" : "Light Lab"} Mode`}
        </button>
      </div>
    </div>
  );
}
