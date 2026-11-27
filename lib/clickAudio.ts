/** One metronome blip on a Web Audio clock: a short percussive sine, higher for the accent. */
export function scheduleClickBlip(ctx: AudioContext, startSec: number, accent: boolean): { osc: OscillatorNode; gain: GainNode } {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = accent ? 1000 : 700;
  gain.gain.setValueAtTime(0.0001, startSec);
  gain.gain.exponentialRampToValueAtTime(accent ? 0.5 : 0.3, startSec + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.0001, startSec + 0.02);
  osc.connect(gain).connect(ctx.destination);
  osc.start(startSec);
  osc.stop(startSec + 0.03);
  return { osc, gain };
}
