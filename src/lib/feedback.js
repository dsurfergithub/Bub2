// Sounds and vibration. Every sound is synthesised with Web Audio:
// no audio files to download, and it works offline.

let ctx = null
let master = null
let noiseBuf = null
const prefs = { sound: true, haptics: true }

export function configureFeedback({ sound, haptics }) {
  prefs.sound = sound !== false
  prefs.haptics = haptics !== false
}

function audio() {
  if (!prefs.sound) return null
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return null
    ctx = new AC()
    master = ctx.createGain()
    master.gain.value = 0.55
    const comp = ctx.createDynamicsCompressor()
    master.connect(comp).connect(ctx.destination)
  }
  if (ctx.state === 'suspended') ctx.resume()
  return ctx
}

/** Browsers only allow sound after a tap: call this on the first interaction. */
export function unlockAudio() {
  if (prefs.sound) audio()
}

function tone(c, { type = 'sine', f0, f1 = f0, t = 0, dur = 0.15, vol = 0.25, attack = 0.006 }) {
  const at = c.currentTime + t
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(f0, at)
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, at + dur)
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(vol, at + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  o.connect(g).connect(master)
  o.start(at)
  o.stop(at + dur + 0.03)
}

function noise(c, { t = 0, dur = 0.06, vol = 0.15, f0 = 2500, f1 = f0, q = 1.2 }) {
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate * 0.5, c.sampleRate)
    const d = noiseBuf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  const at = c.currentTime + t
  const src = c.createBufferSource()
  const bp = c.createBiquadFilter()
  const g = c.createGain()
  src.buffer = noiseBuf
  bp.type = 'bandpass'
  bp.Q.value = q
  bp.frequency.setValueAtTime(f0, at)
  if (f1 !== f0) bp.frequency.exponentialRampToValueAtTime(f1, at + dur)
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(vol, at + 0.005)
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  src.connect(bp).connect(g).connect(master)
  src.start(at)
  src.stop(at + dur + 0.03)
}

/** Soft bell: a fundamental plus inharmonic partials with a long decay. */
function bell(c, f, t = 0, vol = 0.18) {
  ;[[1, 1], [2.76, 0.35], [5.4, 0.15], [8.93, 0.06]].forEach(([m, v]) =>
    tone(c, { f0: f * m, t, dur: 1.4 / Math.sqrt(m), vol: vol * v, attack: 0.004 }))
}

const SOUNDS = {
  // Bubble pops: quick upward "bloop" + a click of air.
  pop: c => {
    tone(c, { f0: 320 + Math.random() * 80, f1: 1250, dur: 0.075, vol: 0.32 })
    noise(c, { dur: 0.035, vol: 0.12, f0: 3200 })
    tone(c, { f0: 1100, f1: 420, t: 0.06, dur: 0.09, vol: 0.08 })
  },
  // New bubble rises.
  create: c => {
    tone(c, { f0: 260, f1: 620, dur: 0.13, vol: 0.22 })
    tone(c, { f0: 480, f1: 980, t: 0.1, dur: 0.14, vol: 0.16 })
  },
  check: c => {
    tone(c, { type: 'triangle', f0: 1318.5, dur: 0.12, vol: 0.16 })
    tone(c, { type: 'triangle', f0: 1975.5, t: 0.07, dur: 0.22, vol: 0.13 })
  },
  magic: c => [784, 987.8, 1174.7, 1568, 1975.5].forEach((f, i) =>
    tone(c, { f0: f, t: i * 0.055, dur: 0.32, vol: 0.09 })),
  error: c => {
    tone(c, { type: 'triangle', f0: 233, dur: 0.12, vol: 0.14 })
    tone(c, { type: 'triangle', f0: 185, t: 0.13, dur: 0.18, vol: 0.14 })
  },
  trash: c => {
    tone(c, { f0: 520, f1: 150, dur: 0.24, vol: 0.18 })
    noise(c, { dur: 0.2, vol: 0.06, f0: 1800, f1: 300 })
  },
  undo: c => {
    tone(c, { f0: 880, f1: 660, dur: 0.09, vol: 0.12 })
    tone(c, { f0: 660, f1: 990, t: 0.08, dur: 0.13, vol: 0.12 })
  },
  whoosh: c => {
    noise(c, { dur: 0.28, vol: 0.12, f0: 400, f1: 3000, q: 2 })
    tone(c, { f0: 600, f1: 1200, t: 0.12, dur: 0.12, vol: 0.06 })
  },
  start: c => {
    tone(c, { f0: 659.3, dur: 0.1, vol: 0.16 })
    tone(c, { f0: 987.8, t: 0.08, dur: 0.2, vol: 0.16 })
  },
  pause: c => {
    tone(c, { f0: 987.8, dur: 0.1, vol: 0.13 })
    tone(c, { f0: 659.3, t: 0.08, dur: 0.18, vol: 0.13 })
  },
  tick: c => tone(c, { f0: 1760, dur: 0.035, vol: 0.07, attack: 0.002 }),
  timeUp: c => { bell(c, 880); bell(c, 1318.5, 0.28, 0.14) },
  fanfare: c => {
    ;[523.3, 659.3, 784, 1046.5].forEach((f, i) => tone(c, { type: 'triangle', f0: f, t: i * 0.09, dur: 0.25, vol: 0.12 }))
    ;[523.3, 659.3, 784, 1046.5].forEach(f => tone(c, { f0: f, t: 0.38, dur: 1.1, vol: 0.07 }))
    bell(c, 2093, 0.38, 0.06)
  },
  copy: c => tone(c, { type: 'triangle', f0: 1568, f1: 2093, dur: 0.1, vol: 0.1 }),
  open: c => tone(c, { f0: 540, f1: 760, dur: 0.07, vol: 0.06 }),
}

const VIBES = {
  pop: 30, create: 12, check: 10, trash: [20, 40, 20], undo: 12, error: [30, 50, 30],
  timeUp: [80, 60, 80], fanfare: [40, 40, 40, 40, 120], start: 15, whoosh: 10,
}

/** Plays a sound and/or vibration by name. Never throws. */
export function sfx(name) {
  try {
    const c = audio()
    if (c && SOUNDS[name]) SOUNDS[name](c)
  } catch { /* sound is optional */ }
  try {
    if (prefs.haptics && VIBES[name] && navigator.vibrate) navigator.vibrate(VIBES[name])
  } catch { /* vibration is optional */ }
}
