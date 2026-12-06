/**
 * Subtle, non-intrusive Web Audio & haptic feedback for tactile UI actions.
 * Respects prefers-reduced-motion and fails silently if autoplay is blocked.
 */
class VibeFeedback {
  private ctx: AudioContext | null = null;

  private reducedMotion(): boolean {
    return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  }

  private getAudioContext(): AudioContext | null {
    if (typeof window === "undefined" || this.reducedMotion()) return null;
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) this.ctx = new AudioCtx();
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => undefined);
    return this.ctx;
  }

  private tone(startHz: number, endHz: number, durationSec = 0.055, gainPeak = 0.045) {
    try {
      const ctx = this.getAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(startHz, now);
      osc.frequency.exponentialRampToValueAtTime(endHz, now + durationSec);
      gain.gain.setValueAtTime(gainPeak, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + durationSec);
    } catch {
      // Autoplay policy fallback
    }
  }

  playPop() {
    this.tone(480, 760, 0.045, 0.04);
  }

  playSuccess() {
    this.tone(520, 880, 0.065, 0.045);
  }

  playError() {
    this.tone(320, 200, 0.08, 0.05);
  }

  triggerHaptic(pattern: number | number[] = 10) {
    if (this.reducedMotion()) return;
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate(pattern);
    }
  }
}

export const feedback = new VibeFeedback();
