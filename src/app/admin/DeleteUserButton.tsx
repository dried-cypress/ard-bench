"use client";

import { useRouter } from "next/navigation";

export function DeleteUserButton({ id, email }: { id: string; email: string }) {
  const router = useRouter();
  const remove = async () => {
    if (!window.confirm(`Delete ${email} and all their circuits and progress? This cannot be undone.`)) return;
    const res = await fetch(`/api/admin/users/${id}`, { method: "DELETE" }).catch(() => null);
    if (res?.ok) router.refresh();
    else window.alert("Could not delete that account.");
  };
  return (
    <button onClick={remove} className="text-rose-400 hover:underline cursor-pointer">
      Delete
    </button>
  );
}
