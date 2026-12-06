interface PageLoaderProps {
  label?: string;
  compact?: boolean;
}

/**
 * Branded, lightweight WhatsApp-bubble loading animation with bouncing typing dots.
 * Pure CSS (zero client JS) and respects prefers-reduced-motion.
 */
export default function PageLoader({ label = "Loading FlowReach AI…", compact = false }: PageLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-col items-center justify-center text-center ${compact ? "py-10" : "min-h-[55vh] py-16"}`}
    >
      <div className="relative flex items-center justify-center">
        {/* Soft halo ring */}
        <span
          aria-hidden="true"
          className="absolute h-16 w-16 rounded-full bg-wa/20 blur-md animate-pulse"
        />
        {/* Cute floating chat bubble */}
        <div className="animate-cute-float relative flex h-14 w-16 items-center justify-center gap-1.5 rounded-2xl rounded-bl-sm bg-navy shadow-lg shadow-navy/20 ring-4 ring-white">
          <span className="h-2.5 w-2.5 rounded-full bg-wa animate-cute-dot" style={{ animationDelay: "0ms" }} />
          <span className="h-2.5 w-2.5 rounded-full bg-brand animate-cute-dot" style={{ animationDelay: "160ms" }} />
          <span className="h-2.5 w-2.5 rounded-full bg-accent animate-cute-dot" style={{ animationDelay: "320ms" }} />
        </div>
      </div>

      <p className="mt-4 text-sm font-bold text-navy">{label}</p>
      <p className="mt-0.5 text-xs text-slate-400">Just a moment…</p>
    </div>
  );
}
