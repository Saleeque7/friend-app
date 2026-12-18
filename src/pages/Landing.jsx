import { useEffect, useState } from 'react'
import Snow from '../components/Snow.jsx'
import HeroArt from '../components/HeroArt.jsx'
import { navigate } from '../lib/router.js'
import { myBuckets, normalizeCode, watchSite } from '../lib/firebase.js'

const STEPS = [
  {
    icon: '🪣',
    title: 'Create a bucket',
    text: 'Give your group’s bucket a name and protect it with your own password.',
  },
  {
    icon: '🔗',
    title: 'Add names & share',
    text: 'Add everyone taking part, then share the bucket link or code with your group.',
  },
  {
    icon: '🎁',
    title: 'Shake & reveal',
    text: 'Each person opens the link on their phone, shakes the bucket and meets their Secret Friend.',
  },
]

const RULES = [
  'Every group gets its own private bucket',
  'Only the organizer’s password can edit a bucket',
  'You can never draw your own name',
  'Every name can be picked only once',
]

export default function Landing() {
  const [code, setCode] = useState('')
  const [site, setSite] = useState(null)
  const mine = myBuckets()

  useEffect(() => watchSite(setSite), [])
  useEffect(() => {
    if (site?.title) document.title = site.title
  }, [site?.title])

  const join = (e) => {
    e.preventDefault()
    const c = normalizeCode(code)
    if (c.length === 6) navigate(`/b/${c}`)
  }

  const scrollToHow = (e) => {
    e.preventDefault()
    document.getElementById('how')?.scrollIntoView({ behavior: 'smooth' })
  }

  return (
    <main className="landing">
      {/* HERO */}
      <section className="hero">
        <Snow count={34} />
        <div className="container hero-grid">
          <div className="hero-copy">
            <h1 className="hero-title">
              <span className="title-santa" aria-hidden>🎅</span>
              {site ? site.title : <span className="title-skeleton">&nbsp;</span>}
            </h1>
            {site?.tagline && <p className="hero-tagline">{site.tagline}</p>}
            <div className="hero-cta">
              <a href="#/create" className="btn btn-white btn-lg">Create a Bucket →</a>
              <a href="#how" className="btn btn-outline btn-lg" onClick={scrollToHow}>How it works</a>
            </div>
          </div>

          <HeroArt />
        </div>
      </section>

      {/* JOIN */}
      <div className="container">
        <section className="join-card">
          <div className="join-copy">
            <h2>Got a bucket code?</h2>
            <p className="muted">Enter the 6-character code your organizer shared to find your friend.</p>
          </div>
          <form className="join-form" onSubmit={join}>
            <input
              value={code}
              onChange={(e) => setCode(normalizeCode(e.target.value))}
              placeholder="e.g. K7XQ2M"
              aria-label="Bucket code"
              autoCapitalize="characters"
              spellCheck={false}
            />
            <button className="btn btn-red" disabled={normalizeCode(code).length !== 6}>
              Join
            </button>
          </form>
        </section>
      </div>

      {/* MY BUCKETS */}
      {mine.length > 0 && (
        <section className="container section tight">
          <div className="section-head left">
            <span className="kicker">On this device</span>
            <h2>Your buckets</h2>
          </div>
          <ul className="my-buckets">
            {mine.map((b) => (
              <li key={b.code}>
                <a href={`#/b/${b.code}/manage`} className="my-bucket" title={b.title}>
                  <span className="mb-top">
                    <span className="mb-icon">🪣</span>
                    <strong className="mb-title">{b.title}</strong>
                  </span>
                  <span className="mb-foot">
                    <span className="mb-code">{b.code}</span>
                    <span className="mb-go">
                      Manage <span className="mb-arrow">→</span>
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* HOW IT WORKS */}
      <section id="how" className="container section">
        <div className="section-head">
          <span className="kicker">How it works</span>
          <h2>Three simple steps to a happy Christmas</h2>
          <p>A fun, fair and secret way to swap gifts with your family, friends or team.</p>
        </div>
        <div className="steps">
          {STEPS.map((s, i) => (
            <article className="step" key={s.title}>
              <div className="step-top">
                <span className="step-icon">{s.icon}</span>
                <span className="step-no">0{i + 1}</span>
              </div>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </article>
          ))}
        </div>
      </section>

      {/* WHY */}
      <section className="container section">
        <div className="why">
          <div className="section-head left">
            <span className="kicker">Why Secret Friend?</span>
            <h2>Everyone gives one, everyone gets one</h2>
            <p>
              Nobody is left out and every gift is a surprise. The bucket takes care of the fairness,
              so you can focus on finding the perfect present.
            </p>
          </div>
          <ul className="why-list">
            {RULES.map((r) => (
              <li key={r}>
                <span className="tick">✓</span>
                {r}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="container section">
        <div className="cta-band">
          <div>
            <h2>Organizing a gift exchange?</h2>
            <p>Set up your group’s bucket in less than a minute. It’s free.</p>
          </div>
          <a href="#/create" className="btn btn-white btn-lg">Create a Bucket →</a>
        </div>
      </section>
    </main>
  )
}
