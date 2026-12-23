import { writable } from 'svelte/store';

export const mats = ['Astral Court', 'Arcane Sanctum', "Dragon’s Forge", 'Emerald Grove', 'Celestial Temple', 'Minimal'];
const selected = localStorage.getItem('deck-tester:mat');
export const mat = writable(selected && mats.includes(selected) ? selected : mats[0]!);
export const sound = writable(localStorage.getItem('deck-tester:sound') === 'on');

let audio: AudioContext | undefined;
let enabled = false;
sound.subscribe((on) => {
  enabled = on;
  if (!on && audio) {
    void audio.close().catch(() => {});
    audio = undefined;
  }
});

// Called from a user gesture so mobile browsers can unlock audio.
export function unlockAudio() {
  if (!enabled || typeof AudioContext === 'undefined') return;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume().catch(() => {});
  } catch { /* Keep the game playable if audio is unavailable. */ }
}

const notes = {
  turn: [392, 523], spell: [659, 988], hit: [147, 98], heal: [523, 784],
  victory: [392, 494, 587, 784], defeat: [330, 294, 220, 165], draw: [330, 392, 330],
};
let last = -Infinity;
export function chime(cue: keyof typeof notes) {
  const ctx = audio;
  if (!enabled || !ctx || ctx.state === 'closed' || document.hidden) return;
  const end = cue === 'victory' || cue === 'defeat' || cue === 'draw';
  if (!end && performance.now() - last < 120) return;
  last = performance.now();
  for (const [i, hz] of notes[cue].entries()) {
    const tone = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = ctx.currentTime + i * (end ? .14 : .065);
    const stop = start + (end ? .58 : .24);
    tone.type = cue === 'hit' ? 'triangle' : 'sine';
    tone.frequency.value = hz;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(.065, start + .012);
    gain.gain.exponentialRampToValueAtTime(.0001, stop);
    tone.connect(gain).connect(ctx.destination);
    tone.start(start);
    tone.stop(stop);
  }
}
