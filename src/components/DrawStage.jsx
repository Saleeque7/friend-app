import { useEffect, useRef, useState } from 'react'
import Confetti from './Confetti.jsx'
import { createSfx } from '../sfx.js'

// Timeline (ms)
const T_SHAKE = 1500
const T_PULL = 5200
const T_REVEAL = 6600

export default function DrawStage({ shaker, friend, names: namesProp, onDone }) {
  const [names] = useState(namesProp) // freeze for the whole animation
  const [phase, setPhase] = useState('intro') // intro → shake → pull → reveal
  const [reelName, setReelName] = useState('')
  const [muted, setMuted] = useState(() => localStorage.getItem('xff-muted') === '1')
  const sfx = useRef(null)
  const mutedRef = useRef(muted)
  mutedRef.current = muted

  // phase timeline
  useEffect(() => {
    sfx.current = createSfx()
    const timers = [
      setTimeout(() => setPhase('shake'), T_SHAKE),
      setTimeout(() => setPhase('pull'), T_PULL),
      setTimeout(() => setPhase('reveal'), T_REVEAL),
    ]
    document.body.style.overflow = 'hidden'
    return () => {
      timers.forEach(clearTimeout)
      sfx.current?.stop()
      document.body.style.overflow = ''
    }
  }, [])

  // sounds per phase
  useEffect(() => {
    const s = sfx.current
    if (!s || mutedRef.current) return
    if (phase === 'intro') s.whoosh()
    if (phase === 'shake') s.drumroll((T_PULL - T_SHAKE) / 1000)
    if (phase === 'pull') s.swoosh()
    if (phase === 'reveal') s.fanfare()
  }, [phase])

  useEffect(() => {
    localStorage.setItem('xff-muted', muted ? '1' : '0')
    if (muted) sfx.current?.stop()
  }, [muted])

  // slot-machine style name shuffle that slows down
  useEffect(() => {
    if (phase !== 'shake' || names.length === 0) return
    let delay = 55
    let t
    let i = Math.floor(Math.random() * names.length)
    const tick = () => {
      i = (i + 1 + Math.floor(Math.random() * Math.max(1, names.length - 1))) % names.length
      setReelName(names[i])
      delay = Math.min(delay * 1.07, 260)
      t = setTimeout(tick, delay)
    }
    tick()
    return () => clearTimeout(t)
  }, [phase, names])

  // Escape / Enter closes after reveal
  useEffect(() => {
    if (phase !== 'reveal') return
    const onKey = (e) => {
      if (e.key === 'Escape' || e.key === 'Enter') onDone()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, onDone])

  return (
    <div className={`stage phase-${phase}`} role="dialog" aria-modal="true" aria-label="Finding your friend">
      <div className="stage-bg" />
      <div className="rays" aria-hidden />
      <div className="vignette" aria-hidden />
      <div className="letterbox top" aria-hidden />
      <div className="letterbox bottom" aria-hidden />

      <button
        className="mute"
        onClick={() => setMuted((m) => !m)}
        aria-label={muted ? 'Unmute' : 'Mute'}
      >
        {muted ? '🔇' : '🔊'}
      </button>

      {/* INTRO title */}
      <div className="stage-title">
        <span className="kicker">Christmas Friend Draw</span>
        <h2>
          <span className="shaker-name">{shaker}</span>
          <br />
          is shaking the bucket…
        </h2>
      </div>

      {/* BUCKET */}
      <div className="scene">
        <div className="bucket-wrap">
          <div className="flying-slips" aria-hidden>
            {Array.from({ length: 10 }).map((_, i) => (
              <span key={i} style={{ '--i': i, '--r': `${(i * 37) % 360}deg` }} />
            ))}
          </div>
          <div className="big-bucket">
            <div className="bucket-rim" />
            <div className="bucket-body">
              <div className="bucket-band" />
              <div className="bucket-star">★</div>
            </div>
          </div>
          <div className="bucket-shadow" />
        </div>

        <div className="reel" aria-live="off">
          <span key={reelName}>{reelName || '…'}</span>
        </div>
      </div>

      {/* PULLED SLIP */}
      <div className="pulled-slip" aria-hidden>
        <div className="slip-paper">?</div>
      </div>

      {/* REVEAL */}
      {phase === 'reveal' && (
        <>
          <Confetti />
          <div className="reveal">
            <div className="reveal-card">
              <div className="card-ribbon-v" aria-hidden />
              <div className="card-ribbon-h" aria-hidden />
              <div className="reveal-inner">
                <p className="reveal-kicker">
                  <strong>{shaker}</strong>, your Secret Friend is
                </p>
                <h1 className="reveal-name" aria-live="assertive">
                  {friend.split('').map((ch, i) => (
                    <span key={i} style={{ '--d': `${0.5 + i * 0.06}s` }}>
                      {ch === ' ' ? ' ' : ch}
                    </span>
                  ))}
                </h1>
                <p className="reveal-sub">🎄 Keep it a secret until Christmas! 🤫</p>
                <button className="btn btn-red btn-lg" onClick={onDone} autoFocus>
                  Got it! Next person →
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
