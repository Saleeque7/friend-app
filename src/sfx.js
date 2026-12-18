// Tiny Web Audio sound effects — no audio files needed.
export function createSfx() {
  let ctx
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)()
  } catch {
    return { whoosh() {}, drumroll() {}, swoosh() {}, fanfare() {}, stop() {} }
  }
  const master = ctx.createGain()
  master.gain.value = 0.5
  master.connect(ctx.destination)
  const nodes = new Set()

  const noiseBuf = (() => {
    const b = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate)
    const d = b.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    return b
  })()

  const track = (n) => {
    nodes.add(n)
    n.onended = () => nodes.delete(n)
    return n
  }

  function noise(t, dur, freq, gain, q = 1, type = 'bandpass') {
    const src = track(ctx.createBufferSource())
    src.buffer = noiseBuf
    src.loop = true
    const f = ctx.createBiquadFilter()
    f.type = type
    f.frequency.value = freq
    f.Q.value = q
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    src.connect(f).connect(g).connect(master)
    src.start(t)
    src.stop(t + dur + 0.05)
    return { f, g }
  }

  function tone(t, freq, dur, gain = 0.2, type = 'triangle') {
    const o = track(ctx.createOscillator())
    o.type = type
    o.frequency.value = freq
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(gain, t + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g).connect(master)
    o.start(t)
    o.stop(t + dur + 0.05)
  }

  const now = () => {
    if (ctx.state === 'suspended') ctx.resume()
    return ctx.currentTime
  }

  return {
    whoosh() {
      const t = now()
      const { f } = noise(t, 1.1, 300, 0.35, 0.8)
      f.frequency.exponentialRampToValueAtTime(2500, t + 1)
    },
    drumroll(seconds) {
      const t0 = now()
      let t = t0
      let gap = 0.075
      while (t < t0 + seconds) {
        const p = (t - t0) / seconds
        noise(t, 0.06, 180 + p * 120, 0.25 + p * 0.35, 0.7)
        // paper rustle on top
        if (Math.random() < 0.5) noise(t + 0.02, 0.05, 4000, 0.06, 1.5, 'highpass')
        gap = Math.max(0.035, 0.075 - p * 0.04)
        t += gap
      }
      // sleigh bells
      for (let i = 0; i < seconds * 6; i++) {
        tone(t0 + i / 6 + Math.random() * 0.03, 2600 + Math.random() * 600, 0.12, 0.03, 'sine')
      }
    },
    swoosh() {
      const t = now()
      const { f } = noise(t, 0.7, 600, 0.4, 1.2)
      f.frequency.exponentialRampToValueAtTime(5000, t + 0.6)
    },
    fanfare() {
      const t = now()
      noise(t, 0.5, 120, 0.7, 0.5, 'lowpass') // boom
      const notes = [523.25, 659.25, 783.99, 1046.5]
      notes.forEach((n, i) => tone(t + 0.08 + i * 0.11, n, 0.9, 0.18))
      ;[1046.5, 1318.5, 1568].forEach((n) => tone(t + 0.6, n, 1.6, 0.1, 'sine'))
      for (let i = 0; i < 10; i++) tone(t + 0.5 + i * 0.07, 2000 + Math.random() * 2000, 0.3, 0.04, 'sine')
    },
    stop() {
      nodes.forEach((n) => {
        try { n.stop() } catch {}
      })
      nodes.clear()
      setTimeout(() => ctx.close().catch(() => {}), 50)
    },
  }
}
