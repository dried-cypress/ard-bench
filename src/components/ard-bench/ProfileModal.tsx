"use client";

import React, { useState } from "react";
import { Modal } from "./Modal";

const field = "w-full rounded-xl bg-[#1c1b19] border border-[#4a4741] px-3 py-2 text-slate-100";
const button = "rounded-xl px-3 py-2 font-semibold cursor-pointer bg-violet-600 text-white";

interface ProfileModalProps {
  name: string;
  email: string;
  onClose: () => void;
  onRenamed: (name: string) => void;
  onDeleted: () => void;
}

export function ProfileModal({ name: initialName, email, onClose, onRenamed, onDeleted }: ProfileModalProps) {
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
    <Modal title="Your profile" onClose={onClose}>
      <div className="space-y-6">
        <p className="text-slate-400">{email}</p>
        {message && <p role="status" className="rounded-xl border border-slate-700 px-3 py-2">{message}</p>}

        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); send("PATCH", { name }, "Name updated.").then((ok) => ok && onRenamed(name.trim())); }}>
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
            if (await send("DELETE", { password: deletePassword }, "Account deleted.")) onDeleted();
          }}
        >
          <h2 className="font-bold text-rose-300">Delete my account</h2>
          <input className={field} type="password" required placeholder="Your password" aria-label="Password to confirm deletion" value={deletePassword} onChange={(e) => setDelete(e.target.value)} />
          <button className="rounded-xl px-3 py-2 font-semibold cursor-pointer bg-rose-500 text-white">Delete my account</button>
        </form>
      </div>
    </Modal>
  );
}
