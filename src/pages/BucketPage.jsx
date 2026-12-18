import { useEffect, useState } from 'react'
import DrawStage from '../components/DrawStage.jsx'
import PageHeader from '../components/PageHeader.jsx'
import BucketArt from '../components/BucketArt.jsx'
import { drawFriend, myDraw, watchBucket } from '../lib/firebase.js'

const lower = (s) => s.toLowerCase()

/**
 * This device's own draw in the bucket. `checked` stays false until the server
 * has answered, so the page never flashes the draw screen before switching.
 */
function useMyDraw(code) {
  const [state, setState] = useState({ code, checked: false, mine: null })
  useEffect(() => {
    let alive = true
    myDraw(code).then((mine) => alive && setState({ code, checked: true, mine }))
    return () => { alive = false }
  }, [code])
  const current = state.code === code ? state : { code, checked: false, mine: null }
  const setMine = (mine) => setState({ code, checked: true, mine })
  return [current.mine, setMine, current.checked]
}

export default function BucketPage({ code, toast }) {
  const [bucket, setBucket] = useState(null)
  const [error, setError] = useState('')
  const [shaker, setShaker] = useState('')
  const [busy, setBusy] = useState(false)
  const [drawing, setDrawing] = useState(null)
  const [mine, setMine, checked] = useMyDraw(code)
  const [peek, setPeek] = useState(false)
  const [confirming, setConfirming] = useState(false) // inline "Are you X?" step

  useEffect(
    () =>
      watchBucket(
        code,
        (b) => {
          setBucket(b)
          setError('')
        },
        (e) => setError(e.message)
      ),
    [code]
  )

  useEffect(() => {
    if (bucket?.title) document.title = bucket.title
  }, [bucket?.title])

  if (error && !bucket) {
    return (
      <main className="page">
        <PageHeader back eyebrow={`Code ${code}`} title="Bucket not found" />
        <div className="container page-body narrow">
          <section className="card all-done">
            <div className="big-emoji">🔍</div>
            <h2>We couldn’t open this bucket</h2>
            <p className="muted">{error}. Check the code or link with your organizer.</p>
            <a href="#/" className="btn btn-ghost">← Back home</a>
          </section>
        </div>
      </main>
    )
  }

  if (!bucket || !checked) {
    return (
      <main className="page">
        <PageHeader back eyebrow={`Code ${code}`} title="Opening bucket…" />
        <div className="container page-body narrow">
          <section className="card loading-card"><div className="spinner" /></section>
        </div>
      </main>
    )
  }

  const drawn = new Set(bucket.drawnShakers.map(lower))
  const waiting = bucket.members.filter((m) => !drawn.has(lower(m)))
  const poolCount = bucket.members.length - bucket.drawnShakers.length
  const ready = bucket.members.length >= 2 && bucket.sealed
  const allDone = ready && waiting.length === 0
  const validShaker = waiting.includes(shaker) ? shaker : ''

  async function startDraw() {
    if (!validShaker || busy) return
    setConfirming(false)
    setBusy(true)
    try {
      const result = await drawFriend(code, validShaker)
      setDrawing(result)
    } catch (e) {
      toast(e.message)
    } finally {
      setBusy(false)
    }
  }

  function pickShaker(name) {
    setShaker(name)
    setConfirming(false)
  }

  function finishDraw() {
    setMine(drawing)
    setPeek(false)
    setDrawing(null)
    setShaker('')
  }

  const prettyDate = bucket.eventDate
    ? new Date(bucket.eventDate + 'T00:00:00').toLocaleDateString(undefined, {
        weekday: 'short', day: 'numeric', month: 'long', year: 'numeric',
      })
    : null

  return (
    <main className="page">
      <PageHeader back eyebrow={`🎁 Bucket ${code}`} title={bucket.title} subtitle={bucket.tagline} />

      <div className="container page-body narrow">
        {mine && (
          <section className="card mine-card">
            <h3>Your Secret Friend</h3>
            <ul className="mine-list">
              <li>
                <span><strong>{mine.shaker}</strong>’s friend</span>
                <button className="btn btn-ghost sm" onClick={() => setPeek((s) => !s)}>
                  {peek ? `🎁 ${mine.friend}` : '👀 Tap to see'}
                </button>
              </li>
            </ul>
            <p className="muted small">Keep it secret! 🤫</p>
          </section>
        )}

        <section className="card draw-card">
          {mine && !allDone ? (
            <div className="all-done">
              <div className="big-emoji">✅</div>
              <h2>You’ve found your friend!</h2>
              <p className="muted">
                {waiting.length} still to draw.
              </p>
            </div>
          ) : !ready ? (
            <div className="all-done">
              <div className="big-emoji">⏳</div>
              <h2>The bucket isn’t ready yet</h2>
              <p className="muted">The organizer is still adding names. This page updates by itself.</p>
            </div>
          ) : allDone ? (
            <div className="all-done">
              <div className="big-emoji">🎉</div>
              <h2>Everyone has a Secret Friend!</h2>
              <p className="muted">The bucket is empty. Merry Christmas! 🎄</p>
            </div>
          ) : (
            <>
              <div className="bucket-visual">
                <BucketArt size={150} slips={Math.min(poolCount, 6)} />
                <p>
                  <strong>{poolCount}</strong> name{poolCount !== 1 && 's'} left in the bucket
                </p>
              </div>

              <p className="note once-note">
                ☝️ Pick your own name. You can draw only once.
              </p>

              <label className="field-label" htmlFor="shaker">Who is shaking the bucket?</label>
              <div className="shaker-grid" id="shaker" role="radiogroup">
                {waiting.map((w) => (
                  <button
                    key={w}
                    role="radio"
                    aria-checked={validShaker === w}
                    className={`shaker ${validShaker === w ? 'selected' : ''}`}
                    onClick={() => pickShaker(w)}
                  >
                    <span className="avatar">{w[0]?.toUpperCase()}</span>
                    {w}
                  </button>
                ))}
              </div>

              {confirming && validShaker && !busy ? (
                <div className="confirm-box" role="alertdialog" aria-labelledby="confirm-title">
                  <p id="confirm-title">
                    Are you <strong>{validShaker}</strong>? You can draw only once.
                  </p>
                  <div className="confirm-actions">
                    <button className="btn btn-ghost" onClick={() => setConfirming(false)}>
                      No, go back
                    </button>
                    <button className="btn btn-red" onClick={startDraw} autoFocus>
                      🎄 Yes, draw
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  className="btn btn-red btn-xl find-btn"
                  disabled={!validShaker || busy}
                  onClick={() => setConfirming(true)}
                >
                  {busy ? 'Shaking…' : validShaker ? `🎄 Find ${validShaker}'s Friend` : 'Select your name first'}
                </button>
              )}
              <p className="muted center small">
                {bucket.drawnShakers.length} of {bucket.members.length} people have found their friend
              </p>
            </>
          )}
        </section>

        {(prettyDate || bucket.budget || bucket.note) && (
          <section className="details compact">
            {prettyDate && (
              <div className="detail">
                <span className="d-icon">📅</span>
                <small>Gift exchange</small>
                <strong>{prettyDate}</strong>
              </div>
            )}
            {bucket.budget && (
              <div className="detail">
                <span className="d-icon">💰</span>
                <small>Gift budget</small>
                <strong>{bucket.budget}</strong>
              </div>
            )}
            {bucket.note && (
              <div className="detail">
                <span className="d-icon">📝</span>
                <small>From the organizer</small>
                <strong className="pre">{bucket.note}</strong>
              </div>
            )}
          </section>
        )}

        <p className="center organizer-link">
          <a href={`#/b/${code}/manage`}>Organizer? Manage this bucket →</a>
        </p>
      </div>

      {drawing && (
        <DrawStage
          shaker={drawing.shaker}
          friend={drawing.friend}
          names={bucket.members.filter((n) => lower(n) !== lower(drawing.shaker))}
          onDone={finishDraw}
        />
      )}
    </main>
  )
}
