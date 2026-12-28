"use client";

import React, { useState } from "react";

const field = "w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-slate-100";
const button = "rounded-xl px-3 py-2 font-semibold cursor-pointer bg-cyan-400 text-slate-950";

export function ProfileForms({ name: initialName, email }: { name: string; email: string }) {
  const [name, setName] = useState(initialName);
  const [currentPassword, setCurrent] = useState("");
  const [newPassword, setNext] = useState("");
  const [deletePassword, setDelete] = useState("");
  const [message, setMessage] = useState("");

  const send = async (method: "PATCH" | "DELETE", body: object, success: string) => {
    setMessage("");
    try {
      const res = await fetch("/api/account", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      setMessage(res.ok ? success : data?.error ?? "Something went wrong.");
      return res.ok;
    } catch {
      setMessage("Network error. Please try again.");
      return false;
    }
  };

  return (
    <main className="keep-dark min-h-screen bg-slate-950 text-slate-100 p-6">
      <div className="max-w-md mx-auto space-y-6 text-sm">
        <a href="/" className="text-cyan-300 hover:underline">← Back to the lab</a>
        <h1 className="text-xl font-bold">Your profile</h1>
        <p className="text-slate-400">{email}</p>
        {message && <p role="status" className="rounded-xl border border-slate-700 px-3 py-2">{message}</p>}

        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); send("PATCH", { name }, "Name updated."); }}>
          <h2 className="font-bold">Name</h2>
          <input className={field} aria-label="Name" required minLength={2} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          <button className={button}>Update name</button>
        </form>

        <form
          className="space-y-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await send("PATCH", { currentPassword, newPassword }, "Password changed.")) {
              setCurrent("");
              setNext("");
            }
          }}
        >
          <h2 className="font-bold">Change password</h2>
          <input className={field} type="password" required placeholder="Current password" aria-label="Current password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrent(e.target.value)} />
          <input className={field} type="password" required minLength={8} maxLength={128} placeholder="New password" aria-label="New password" autoComplete="new-password" value={newPassword} onChange={(e) => setNext(e.target.value)} />
          <button className={button}>Change password</button>
        </form>

        <form
          className="space-y-2 rounded-xl border border-rose-500/50 p-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!window.confirm("Delete your account, saved circuits and progress? This cannot be undone.")) return;
            if (await send("DELETE", { password: deletePassword }, "Account deleted.")) window.location.assign("/");
          }}
        >
          <h2 className="font-bold text-rose-300">Delete my account</h2>
          <input className={field} type="password" required placeholder="Your password" aria-label="Password to confirm deletion" value={deletePassword} onChange={(e) => setDelete(e.target.value)} />
          <button className="rounded-xl px-3 py-2 font-semibold cursor-pointer bg-rose-500 text-white">Delete my account</button>
        </form>
      </div>
    </main>
  );
}
