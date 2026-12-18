import { useEffect, useState } from 'react'

// Hero illustration: a wrapped gift whose tag keeps changing names → "who is my Secret Friend?"
const NAMES = ['Anna', 'Rahul', 'Maria', 'John', 'Fathima', 'Alex']
const FRIENDS = [
  { l: 'A', x: '6%', y: '20%', d: '0s' },
  { l: 'R', x: '84%', y: '10%', d: '-1.2s' },
  { l: 'M', x: '92%', y: '58%', d: '-2.4s' },
  { l: 'J', x: '2%', y: '68%', d: '-3.1s' },
  { l: 'F', x: '70%', y: '88%', d: '-1.8s' },
]

export default function HeroArt() {
  const [i, setI] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setI((n) => (n + 1) % (NAMES.length + 1)), 1100)
    return () => clearInterval(t)
  }, [])
  const label = i === NAMES.length ? '???' : NAMES[i]
  const secret = i === NAMES.length

  return (
    <div className="hero-art" aria-hidden>
      <div className="hero-plate" />

      {FRIENDS.map((f) => (
        <span key={f.l} className="friend-bubble" style={{ left: f.x, top: f.y, animationDelay: f.d }}>
          {f.l}
        </span>
      ))}

      <div className="gift">
        <div className="gift-bow">
          <span className="loop left" />
          <span className="loop right" />
          <span className="knot" />
        </div>
        <div className="gift-lid" />
        <div className="gift-box" />

        <div className="gift-tag">
          <span className="tag-hole" />
          <small>To:</small>
          <strong key={label} className={secret ? 'secret' : ''}>{label}</strong>
        </div>
      </div>

      <span className="sparkle s1">✦</span>
      <span className="sparkle s2">✦</span>
      <span className="sparkle s3">✧</span>
    </div>
  )
}
