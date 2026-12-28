"use client";

import React, { useEffect, useState } from "react";
import { X } from "lucide-react";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  isAdmin?: boolean;
  themePreference?: "dark" | "light" | null;
}

interface AuthModalProps {
  open: boolean;
  initialTab?: "login" | "register";
  onClose: () => void;
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthModal({ open, initialTab = "login", onClose, onAuthenticated }: AuthModalProps) {
  const [tab, setTab] = useState(initialTab);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setError(null);
    }
  }, [open, initialTab]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/auth/${tab}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Authentication failed.");
        return;
      }
      onAuthenticated(data.user);
      setPassword("");
      onClose();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const field =
    "w-full rounded-xl bg-[#171614] border border-[#3b3935] px-3 py-2 text-slate-100 focus:outline-none focus:border-cyan-400";

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl bg-[#262523] border border-[#4a4741] shadow-2xl p-6 space-y-4 text-slate-100" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold">{tab === "register" ? "Create your ard-bench account" : "Sign in to ard-bench"}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="text-slate-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          {tab === "register" && (
            <input className={field} required minLength={2} maxLength={60} placeholder="Name" aria-label="Name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
          )}
          <input className={field} type="email" required placeholder="Email" aria-label="Email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input className={field} type="password" required minLength={tab === "register" ? 8 : undefined} maxLength={128} placeholder="Password" aria-label="Password" autoComplete={tab === "register" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
          {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-rose-300">{error}</div>}
          <button type="submit" disabled={loading} className="w-full py-2.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:opacity-50 text-slate-950 font-bold cursor-pointer">
            {loading ? "Please wait..." : tab === "register" ? "Create account" : "Sign in"}
          </button>
        </form>
        <button type="button" className="text-xs text-cyan-300 hover:underline cursor-pointer" onClick={() => { setTab(tab === "register" ? "login" : "register"); setError(null); }}>
          {tab === "register" ? "Already have an account? Sign in" : "New here? Create an account"}
        </button>
      </div>
    </div>
  );
}
