"use client";

import { useCallback, useEffect, useState } from "react";
import { feedback } from "@/lib/vibeFeedback";

export type ToastType = "success" | "error" | "info";

export interface ToastMessage {
  id: string;
  type: ToastType;
  message: string;
  duration?: number;
}

const EVENT_NAME = "flowreach:toast";

/** Trigger a non-blocking toast from any client component. */
export function showToast(message: string, type: ToastType = "info", duration = 3800) {
  if (typeof window === "undefined") return;
  if (type === "success") {
    feedback.playSuccess();
    feedback.triggerHaptic(10);
  } else if (type === "error") {
    feedback.playError();
    feedback.triggerHaptic([14, 40, 14]);
  } else {
    feedback.playPop();
    feedback.triggerHaptic(8);
  }
  window.dispatchEvent(
    new CustomEvent<Omit<ToastMessage, "id">>(EVENT_NAME, {
      detail: { message, type, duration },
    }),
  );
}

const ICONS: Record<ToastType, string> = {
  success: "✓",
  error: "✕",
  info: "i",
};

const BADGE_STYLES: Record<ToastType, string> = {
  success: "bg-emerald-500/15 text-emerald-400 border-emerald-400/30",
  error: "bg-rose-500/15 text-rose-400 border-rose-400/30",
  info: "bg-sky-500/15 text-sky-400 border-sky-400/30",
};

export default function ToastViewport() {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<Omit<ToastMessage, "id">>).detail;
      if (!detail?.message) return;
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const duration = detail.duration ?? 3800;
      setToasts((prev) => [...prev.slice(-3), { id, ...detail }]);
      if (duration > 0) {
        window.setTimeout(() => dismiss(id), duration);
      }
    };
    window.addEventListener(EVENT_NAME, handler);
    return () => window.removeEventListener(EVENT_NAME, handler);
  }, [dismiss]);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-20 right-4 z-50 flex max-w-sm flex-col gap-2 md:bottom-4"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className="pointer-events-auto flex items-center gap-3 rounded-xl border border-slate-700/80 bg-navy/95 px-4 py-3 text-white shadow-xl shadow-navy/25 backdrop-blur-md section-smooth"
        >
          <span
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${BADGE_STYLES[t.type]}`}
          >
            {ICONS[t.type]}
          </span>
          <p className="pr-2 text-xs font-medium leading-snug">{t.message}</p>
          <button
            type="button"
            onClick={() => dismiss(t.id)}
            className="ml-auto rounded-md p-1 text-xs text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
            aria-label="Dismiss notification"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}
