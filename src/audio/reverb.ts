/**
 * Builds a stereo impulse response for a ConvolverNode: decorrelated noise with an exponential decay
 * (RT60 = `decay` seconds), sparse early reflections, and high frequencies dying faster than lows, as
 * in a real room.
 */
export function createImpulseResponse(ctx: BaseAudioContext, decay: number): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(rate * Math.max(0.2, decay) * 1.1));
  const ir = ctx.createBuffer(2, length, rate);
  const k = 6.91 / Math.max(0.2, decay); // amplitude e^(-k t) reaches -60 dB at t = decay

  for (let ch = 0; ch < 2; ch++) {
    const data = ir.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / rate;
      // Low-pass that closes over time: the tail gets darker.
      const a = 0.9 * Math.exp(-t * (3 / decay)) + 0.08;
      lp += a * (Math.random() * 2 - 1 - lp);
      const fadeIn = Math.min(1, t / 0.004);
      data[i] = lp * Math.exp(-k * t) * fadeIn;
    }
    // Early reflections: a few discrete taps in the first 80 ms, different per side.
    for (let r = 0; r < 10; r++) {
      const t = 0.006 + Math.random() * 0.075;
      const i = Math.floor(t * rate);
      if (i < length) data[i] += (Math.random() < 0.5 ? -1 : 1) * 0.5 * Math.exp(-k * t) * (1 - r / 12);
    }
  }

  // Normalise so changing the decay doesn't change the loudness much.
  let energy = 0;
  for (let ch = 0; ch < 2; ch++) for (const v of ir.getChannelData(ch)) energy += v * v;
  const gain = (1 / Math.sqrt(energy / 2 || 1)) * 0.35;
  for (let ch = 0; ch < 2; ch++) {
    const data = ir.getChannelData(ch);
    for (let i = 0; i < data.length; i++) data[i] *= gain;
  }
  return ir;
}
