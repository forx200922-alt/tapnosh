export type SfxKind = "eat" | "shoot" | "hit" | "level" | "over" | "jump" | "merge" | "flip" | "win" | "drop";

let sharedCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  try {
    if (sharedCtx === null || sharedCtx.state === "closed") {
      sharedCtx = new AudioContext();
    }
    if (sharedCtx.state === "suspended") {
      void sharedCtx.resume().catch(() => undefined);
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

function tone(ctx: AudioContext, freq: number, endFreq: number, duration: number, type: OscillatorType, gainVal: number, delay = 0): void {
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq !== freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), start + duration);
  }
  gain.gain.setValueAtTime(gainVal, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration);
}

/** Play a lightweight procedural Web Audio sound effect when sound is enabled. */
export function playSfx(enabled: boolean, kind: SfxKind): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    switch (kind) {
      case "eat":
        tone(ctx, 480, 760, 0.08, "sine", 0.12);
        break;
      case "shoot":
        tone(ctx, 680, 240, 0.06, "triangle", 0.08);
        break;
      case "hit":
        tone(ctx, 220, 70, 0.11, "sawtooth", 0.11);
        break;
      case "jump":
        tone(ctx, 300, 580, 0.1, "sine", 0.1);
        break;
      case "merge":
        tone(ctx, 420, 840, 0.12, "triangle", 0.12);
        break;
      case "drop":
        tone(ctx, 280, 140, 0.07, "sine", 0.1);
        break;
      case "flip":
        tone(ctx, 520, 620, 0.05, "sine", 0.07);
        break;
      case "level":
        tone(ctx, 523, 523, 0.08, "triangle", 0.12, 0);
        tone(ctx, 659, 659, 0.08, "triangle", 0.12, 0.08);
        tone(ctx, 784, 988, 0.14, "triangle", 0.14, 0.16);
        break;
      case "win":
        tone(ctx, 523, 523, 0.09, "sine", 0.12, 0);
        tone(ctx, 659, 659, 0.09, "sine", 0.12, 0.09);
        tone(ctx, 784, 784, 0.09, "sine", 0.12, 0.18);
        tone(ctx, 1046, 1046, 0.2, "sine", 0.14, 0.27);
        break;
      case "over":
        tone(ctx, 340, 180, 0.16, "sawtooth", 0.12, 0);
        tone(ctx, 180, 95, 0.24, "sawtooth", 0.12, 0.15);
        break;
    }
  } catch {
    /* Audio is optional. */
  }
}
