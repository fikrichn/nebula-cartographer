// Tiny WebAudio blips for Nebula Cartographer: no audio files, just
// short oscillator tones for jumps, surveys, missions, damage and docking.

let audioContext = null;
let muted = false;

/** Create (or reuse) the audio context after a user gesture. */
export function ensureAudioContext() {
  if (!audioContext) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    audioContext = new AudioContextClass();
  }
  if (audioContext.state === 'suspended') audioContext.resume();
  return audioContext;
}

/** Mute or unmute every blip. Returns the new muted state. */
export function toggleMuted() {
  muted = !muted;
  return muted;
}

/** Is sound muted right now? */
export function isMuted() {
  return muted;
}

function playTone(frequency, durationSeconds, type, gainValue) {
  if (muted) return;
  const ctx = ensureAudioContext();
  if (!ctx) return;
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = type || 'sine';
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(gainValue || 0.08, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationSeconds);
  oscillator.connect(gain);
  gain.connect(ctx.destination);
  oscillator.start();
  oscillator.stop(ctx.currentTime + durationSeconds);
}

/** Two rising notes: the jump drive engaging. */
export function playJumpSound() {
  playTone(320, 0.18, 'sine', 0.09);
  setTimeout(() => playTone(520, 0.22, 'sine', 0.09), 90);
}

/** A soft chime: a survey finished and the log gained an entry. */
export function playSurveySound() {
  playTone(660, 0.15, 'triangle', 0.08);
  setTimeout(() => playTone(880, 0.2, 'triangle', 0.08), 110);
}

/** A bright arpeggio: a mission completed. */
export function playMissionSound() {
  playTone(523, 0.12, 'triangle', 0.08);
  setTimeout(() => playTone(659, 0.12, 'triangle', 0.08), 100);
  setTimeout(() => playTone(784, 0.2, 'triangle', 0.08), 200);
}

/** A low thud: the hull took a hit. */
export function playDamageSound() {
  playTone(110, 0.2, 'sawtooth', 0.1);
}

/** A warm two-note welcome: docked at Halcyon Base. */
export function playDockSound() {
  playTone(440, 0.15, 'sine', 0.08);
  setTimeout(() => playTone(554, 0.25, 'sine', 0.08), 120);
}

/** A descending alarm: the rescue drone is on its way. */
export function playRescueSound() {
  playTone(392, 0.2, 'square', 0.06);
  setTimeout(() => playTone(311, 0.3, 'square', 0.06), 160);
}
