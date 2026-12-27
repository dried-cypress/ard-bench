"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Lock, Mail, MailCheck, RefreshCw, User, X } from "lucide-react";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  themePreference?: "dark" | "light" | null;
}

interface AuthModalProps {
  open: boolean;
  initialTab?: "login" | "register";
  onClose: () => void;
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthModal({
  open,
  initialTab = "login",
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const [tab, setTab] = useState<"login" | "register">(initialTab);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [needsResend, setNeedsResend] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setError(null);
      setPendingEmail(null);
      setNeedsResend(false);
      setResendMessage(null);
    }
  }, [open, initialTab]);

  if (!open) return null;

  const handleResend = async (targetEmail: string) => {
    setResending(true);
    setResendMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Could not resend confirmation email.");
        return;
      }
      setResendMessage(data?.message ?? "Confirmation email sent!");
    } catch {
      setError("Network error while resending email.");
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResendMessage(null);
    setNeedsResend(false);
    setLoading(true);
    try {
      const endpoint = tab === "register" ? "/api/auth/register" : "/api/auth/login";
      const payload =
        tab === "register" ? { name, email, password } : { email, password };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Authentication failed.");
        if (data?.needsVerification) {
          setNeedsResend(true);
          if (data?.email) setEmail(data.email);
        }
        return;
      }
      if (data?.pendingVerification) {
        setPendingEmail(data.email ?? email);
        setPassword("");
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

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#131823] border border-[#2a3346] shadow-2xl p-6 space-y-5 text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <img
                src="/logo.png"
                alt="FluxBench"
                className="w-7 h-7 rounded-lg shadow-sm object-cover ring-1 ring-cyan-400/30"
              />
              <h2 className="text-base font-bold">
                {pendingEmail
                  ? "Check Your Inbox!"
                  : tab === "register"
                  ? "Create Your FluxBench Account"
                  : "Sign In to FluxBench"}
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              {pendingEmail
                ? "One quick click to verify your email and keep FluxBench bot-free."
                : "Save, organize, and reload your circuit simulations in MongoDB from anywhere."}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {pendingEmail ? (
          <div className="space-y-4 text-center py-2">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-cyan-500/20 to-teal-500/20 border border-cyan-400/40 flex items-center justify-center text-cyan-300">
              <MailCheck className="w-8 h-8" />
            </div>
            <div className="space-y-1.5">
              <p className="text-sm font-bold text-white">
                We sent a welcome email to:
              </p>
              <p className="text-xs font-mono text-cyan-300 bg-[#0b0f17] border border-[#232b3b] rounded-xl px-3 py-2 inline-block">
                {pendingEmail}
              </p>
              <p className="text-xs text-slate-400 leading-relaxed pt-1">
                Click the big <strong className="text-emerald-300">Confirm My Email</strong> button
                inside to activate your account and jump right into the lab! (Check spam/junk if it
                takes a minute.)
              </p>
            </div>

            {resendMessage && (
              <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/40 px-3 py-2 text-xs text-emerald-300 flex items-center justify-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>{resendMessage}</span>
              </div>
            )}

            {error && (
              <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-xs text-rose-300">
                {error}
              </div>
            )}

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                disabled={resending}
                onClick={() => handleResend(pendingEmail)}
                className="w-full py-2.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-200 font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${resending ? "animate-spin" : ""}`} />
                <span>{resending ? "Sending..." : "Resend Confirmation Email"}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPendingEmail(null);
                  setTab("login");
                  setError(null);
                  setResendMessage(null);
                }}
                className="w-full py-2 rounded-xl text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Back to Sign In
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Mode Switcher */}
            <div className="grid grid-cols-2 rounded-xl bg-[#0b0f17] border border-[#232b3b] p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setTab("login");
                  setError(null);
                  setNeedsResend(false);
                  setResendMessage(null);
                }}
                className={`py-1.5 rounded-lg transition cursor-pointer ${
                  tab === "login"
                    ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab("register");
                  setError(null);
                  setNeedsResend(false);
                  setResendMessage(null);
                }}
                className={`py-1.5 rounded-lg transition cursor-pointer ${
                  tab === "register"
                    ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3 text-xs">
              {tab === "register" && (
                <label className="block space-y-1">
                  <span className="text-slate-300 font-medium">Display Name</span>
                  <div className="relative">
                    <User className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={60}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Alex Maker"
                      className="w-full rounded-xl bg-[#0b0f17] border border-[#262f42] pl-9 pr-3 py-2 text-slate-100 focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                </label>
              )}

              <label className="block space-y-1">
                <span className="text-slate-300 font-medium">Email</span>
                <div className="relative">
                  <Mail className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl bg-[#0b0f17] border border-[#262f42] pl-9 pr-3 py-2 text-slate-100 focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </label>

              <label className="block space-y-1">
                <span className="text-slate-300 font-medium">Password</span>
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full rounded-xl bg-[#0b0f17] border border-[#262f42] pl-9 pr-3 py-2 text-slate-100 focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </label>

              {resendMessage && (
                <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/40 px-3 py-2 text-emerald-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{resendMessage}</span>
                </div>
              )}

              {error && (
                <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-rose-300 space-y-2">
                  <div>{error}</div>
                  {needsResend && email && (
                    <button
                      type="button"
                      disabled={resending}
                      onClick={() => handleResend(email)}
                      className="px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3 h-3 ${resending ? "animate-spin" : ""}`} />
                      <span>{resending ? "Sending..." : "Resend Confirmation Email"}</span>
                    </button>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-bold text-xs shadow transition cursor-pointer"
              >
                {loading
                  ? "Please wait..."
                  : tab === "register"
                  ? "Create Account & Send Confirmation"
                  : "Sign In"}
              </button>

              {tab === "login" && (
                <div className="pt-2 border-t border-[#232b3b] flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-400">
                    Want to explore first? Try the public demo:
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setEmail("demo@fluxbench.dev");
                      setPassword("FluxDemo2026!");
                      setError(null);
                      setNeedsResend(false);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/40 text-violet-200 font-semibold cursor-pointer shrink-0"
                  >
                    Use Demo Login
                  </button>
                </div>
              )}
            </form>
          </>
        )}
      </div>
    </div>
  );
}
