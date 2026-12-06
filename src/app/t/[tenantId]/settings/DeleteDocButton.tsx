"use client";

import { useState } from "react";
import { showToast } from "@/components/Toast";

export default function DeleteDocButton({ action, title }: { action: () => Promise<void>; title: string }) {
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="rounded-lg px-2 py-1 text-xs font-semibold text-red-700 transition-all duration-150 hover:bg-red-50 active:scale-95"
      >
        Delete
      </button>
    );
  }

  return (
    <form
      action={async () => {
        await action();
        showToast(`Deleted "${title}".`, "info");
      }}
      className="inline-flex items-center gap-1"
    >
      <button
        type="submit"
        className="rounded-lg bg-red-600 px-2 py-1 text-xs font-semibold text-white transition-all duration-150 hover:bg-red-700 active:scale-95"
      >
        Confirm
      </button>
      <button
        type="button"
        onClick={() => setConfirming(false)}
        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-600 transition-all duration-150 hover:bg-slate-50 active:scale-95"
      >
        Cancel
      </button>
    </form>
  );
}
