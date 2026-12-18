import { useEffect, useRef, useState } from 'react'
import PageHeader from '../components/PageHeader.jsx'
import { navigate } from '../lib/router.js'
import {
  changePassword, deleteBucket, isOrganizer, lockBucket, resetDraws, saveMembers, sealBucket,
  unlockBucket, updateBucket, watchBucket,
} from '../lib/firebase.js'

const lower = (s) => s.trim().toLowerCase()

export default function Manage({ code, toast }) {
  const [status, setStatus] = useState('checking') // checking | locked | open
  useEffect(() => {
    let alive = true
    isOrganizer(code)
      .then((ok) => alive && setStatus(ok ? 'open' : 'locked'))
      .catch(() => alive && setStatus('locked'))
    return () => { alive = false }
  }, [code])

  if (status === 'checking') {
    return (
      <main className="page">
        <PageHeader eyebrow={`Bucket ${code}`} title="Checking access…" />
        <div className="container page-body narrow">
          <section className="card loading-card"><div className="spinner" /></section>
        </div>
      </main>
    )
  }
  if (status === 'locked') return <Unlock code={code} onOpen={() => setStatus('open')} />
  return <Dashboard code={code} toast={toast} onLock={() => setStatus('locked')} />
}

/* ---------------- unlock ---------------- */
function Unlock({ code, onOpen }) {
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [shake, setShake] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await unlockBucket(code, password)
      onOpen()
    } catch (err) {
      setError(err.message)
      setShake(true)
      setTimeout(() => setShake(false), 500)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="page">
      <PageHeader back eyebrow={`🔐 Bucket ${code}`} title="Organizer access" subtitle="Enter the bucket password to manage it." />
      <div className="container page-body">
        <section className={`card login-card ${shake ? 'shake-x' : ''}`}>
          <div className="login-icon">🔐</div>
          <form onSubmit={submit} className="form">
            <label>
              <span>Bucket password</span>
              <div className="pw">
                <input
                  type={show ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  autoFocus
                />
                <button type="button" className="pw-toggle" onClick={() => setShow((s) => !s)}>
                  {show ? '🙈' : '👁️'}
                </button>
              </div>
            </label>
            {error && <p className="error">{error}</p>}
            <button className="btn btn-red btn-lg full" disabled={busy}>
              {busy ? 'Checking…' : 'Unlock bucket'}
            </button>
            <a href={`#/b/${code}`} className="center muted small">Just want to find your friend? Go to the bucket →</a>
          </form>
        </section>
      </div>
    </main>
  )
}

/* ---------------- dashboard ---------------- */
function Dashboard({ code, toast, onLock }) {
  const [tab, setTab] = useState('names')
  const [bucket, setBucket] = useState(null)
  const [error, setError] = useState('')
  const sealing = useRef(false)

  useEffect(() => watchBucket(code, setBucket, (e) => setError(e.message)), [code])

  // Buckets from before sealed draws (or never sealed): pre-draw them now.
  const needsSeal = bucket && !bucket.sealed && bucket.members.length >= 2
  useEffect(() => {
    if (!needsSeal || sealing.current) return
    sealing.current = true
    sealBucket(code)
      .catch((e) => toast(e.message))
      .finally(() => { sealing.current = false })
  }, [needsSeal, code, toast])

  useEffect(() => {
    if (bucket?.title) document.title = `${bucket.title} · Manage`
  }, [bucket?.title])

  async function lock() {
    await lockBucket(code)
    toast('🔒 Bucket locked on this device')
    onLock()
  }

  if (!bucket) {
    return (
      <main className="page">
        <PageHeader back eyebrow={`Bucket ${code}`} title={error ? 'Bucket not found' : 'Loading…'} />
        <div className="container page-body narrow">
          <section className="card loading-card">{error ? <p className="muted">{error}</p> : <div className="spinner" />}</section>
        </div>
      </main>
    )
  }

  return (
    <main className="page">
      <PageHeader
        align="left"
        eyebrow={`Organizer · Bucket ${code}`}
        title={bucket.title}
        actions={
          <>
            <a href="#/" className="btn btn-outline sm">Home</a>
            <button className="btn btn-outline sm" onClick={lock}>Lock</button>
          </>
        }
      />
      <div className="container page-body">
        <SharePanel code={code} toast={toast} />

        <nav className="tabs" role="tablist">
          <button className={tab === 'names' ? 'active' : ''} onClick={() => setTab('names')}>
            🪣 Names <span className="pill">{bucket.members.length}</span>
          </button>
          <button className={tab === 'results' ? 'active' : ''} onClick={() => setTab('results')}>
            🎁 Progress <span className="pill">{bucket.drawnShakers.length}</span>
          </button>
          <button className={tab === 'settings' ? 'active' : ''} onClick={() => setTab('settings')}>
            ⚙️ Settings
          </button>
        </nav>

        {tab === 'names' && <NamesPanel code={code} bucket={bucket} toast={toast} />}
        {tab === 'results' && <ResultsPanel code={code} bucket={bucket} toast={toast} />}
        {tab === 'settings' && <SettingsPanel key={bucket.title} code={code} bucket={bucket} toast={toast} />}
      </div>
      {bucket.members.length >= 2 && <DrawFab code={code} />}
    </main>
  )
}

/** Floating "Open draw" button, bottom-right. Hides while the page is scrolling. */
function DrawFab({ code }) {
  const [scrolling, setScrolling] = useState(false)
  useEffect(() => {
    let timer
    const onScroll = () => {
      setScrolling(true)
      clearTimeout(timer)
      timer = setTimeout(() => setScrolling(false), 400)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      clearTimeout(timer)
    }
  }, [])
  return (
    <a
      href={`#/b/${code}`}
      className={`draw-fab ${scrolling ? 'hidden' : ''}`}
      aria-label="Open the draw"
      tabIndex={scrolling ? -1 : 0}
    >
      <span className="draw-fab-icon">🎄</span>
      <span>Open draw</span>
      <span className="draw-fab-arrow" aria-hidden="true">→</span>
    </a>
  )
}

const bucketLink = (code) => `${window.location.origin}${window.location.pathname}#/b/${code}`

function SharePanel({ code, toast }) {
  const link = bucketLink(code)
  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      toast('🔗 Link copied!')
    } catch {
      toast('Copy failed, select the link and copy it manually')
    }
  }
  async function share() {
    try {
      await navigator.share({ title: 'Xmas Friend Finder', text: 'Find your Secret Friend! 🎁', url: link })
    } catch {}
  }
  return (
    <section className="card share-card">
      <div className="share-code">
        <small>Bucket code</small>
        <strong>{code}</strong>
      </div>
      <div className="share-link">
        <small>Share this link with your group</small>
        <div className="share-row">
          <input readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Bucket link" />
          <button className="btn btn-red" onClick={copy}>Copy</button>
          {typeof navigator.share === 'function' && (
            <button className="btn btn-ghost" onClick={share}>Share</button>
          )}
        </div>
      </div>
    </section>
  )
}

function NamesPanel({ code, bucket, toast }) {
  const { members } = bucket
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const drawStarted = bucket.drawnShakers.length > 0
  const hasDrawn = new Set(bucket.drawnShakers.map(lower))

  const inputRef = useRef(null)

  async function save(next) {
    setBusy(true)
    try {
      await saveMembers(code, next)
      return true
    } catch (e) {
      toast(e.message)
      return false
    } finally {
      setBusy(false)
    }
  }

  async function addNames(e) {
    e?.preventDefault()
    if (busy) return
    const names = input.split(/[\n,]+/).map((s) => s.trim().replace(/\s+/g, ' ')).filter(Boolean)
    if (!names.length) return
    const existing = new Set(members.map(lower))
    const added = []
    const dupes = []
    for (const n of names) {
      if (n.length > 60) dupes.push(n.slice(0, 20) + '… (too long)')
      else if (existing.has(lower(n))) dupes.push(n)
      else {
        existing.add(lower(n))
        added.push(n)
      }
    }
    setError(dupes.length ? `Skipped: ${dupes.join(', ')}` : '')
    if (!added.length) return
    if (await save([...members, ...added])) {
      setInput('')
      inputRef.current?.focus() // ready for the next name
      const total = members.length + added.length
      toast(
        `🎄 Added ${added.length} name${added.length > 1 ? 's' : ''}` +
          (total >= 2 ? '. Next: share the link with your group!' : '. Add at least one more.')
      )
    }
  }

  return (
    <section className="card">
      <div className="card-head">
        <h2>Names in the bucket</h2>
        <p className="muted">Add everyone taking part. Separate several names with commas or new lines.</p>
      </div>

      <form className="add-row" onSubmit={addNames}>
        <textarea
          id="add-names"
          rows={1}
          value={input}
          placeholder="e.g. Anna, Rahul, Maria"
          ref={inputRef}
          disabled={drawStarted}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) addNames(e)
          }}
        />
        <button className="btn btn-red" disabled={drawStarted || busy || !input.trim()}>+ Add</button>
      </form>
      {error && <p className="error">{error}</p>}
      {drawStarted && (
        <p className="note">🔒 The draw has started, so names are locked. Reset the draw (Results tab) to edit them.</p>
      )}

      {members.length === 0 ? (
        <div className="empty">
          <div className="empty-bucket">🪣</div>
          <p>The bucket is empty. Add some names to begin!</p>
        </div>
      ) : (
        <ul className="chips">
          {members.map((m) => {
            const drew = hasDrawn.has(lower(m))
            return (
              <li key={m} className={`chip ${drew ? 'taken' : ''}`}>
                <span className="avatar">{m[0]?.toUpperCase()}</span>
                <span className="chip-name">{m}</span>
                {drew && <span className="tag">✓ has drawn</span>}
                {!drawStarted && (
                  <button
                    className="x"
                    aria-label={`Remove ${m}`}
                    disabled={busy}
                    onClick={() => save(members.filter((x) => x !== m))}
                  >
                    ×
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {members.length === 1 && <p className="note">Add at least 2 names to open the draw.</p>}
    </section>
  )
}

function ResultsPanel({ code, bucket, toast }) {
  const drawn = new Set(bucket.drawnShakers.map(lower))
  const waiting = bucket.members.filter((m) => !drawn.has(lower(m)))

  async function reset() {
    if (!confirm('Reset all draws? Every name goes back into the bucket and everyone draws again.')) return
    try {
      await resetDraws(code)
      toast('🔄 Draw reset, bucket refilled')
    } catch (e) {
      toast(e.message)
    }
  }

  async function remove() {
    if (!confirm(`Delete the bucket "${bucket.title}" forever? This cannot be undone.`)) return
    try {
      await deleteBucket(code)
      toast('🗑️ Bucket deleted')
      navigate('/')
    } catch (e) {
      toast(e.message)
    }
  }

  return (
    <section className="card">
      <div className="card-head">
        <h2>Draw progress</h2>
        <p className="muted">
          {bucket.drawnShakers.length} of {bucket.members.length} people have drawn. Pairs stay secret, even
          from you. Draw yourself to see your own friend.
        </p>
      </div>

      {bucket.members.length === 0 ? (
        <div className="empty">
          <div className="empty-bucket">🎁</div>
          <p>No names in the bucket yet.</p>
        </div>
      ) : (
        <>
          <h3 className="progress-label">✅ Drawn ({bucket.drawnShakers.length})</h3>
          {bucket.drawnShakers.length ? (
            <ul className="chips">
              {bucket.drawnShakers.map((m) => (
                <li key={m} className="chip done">
                  <span className="avatar">{m[0]?.toUpperCase()}</span>
                  <span className="chip-name">{m}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted small">No one yet.</p>
          )}
          <h3 className="progress-label">⏳ Still to draw ({waiting.length})</h3>
          {waiting.length ? (
            <ul className="chips">
              {waiting.map((m) => (
                <li key={m} className="chip">
                  <span className="avatar">{m[0]?.toUpperCase()}</span>
                  <span className="chip-name">{m}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted small">Everyone has drawn! 🎉</p>
          )}
        </>
      )}

      <div className="card-foot">
        <button className="btn btn-ghost" onClick={reset} disabled={!bucket.drawnShakers.length}>🔄 Reset draw</button>
        <button className="btn btn-ghost danger" onClick={remove}>🗑️ Delete bucket</button>
      </div>
    </section>
  )
}

function SettingsPanel({ code, bucket, toast }) {
  const pick = (b) => ({
    title: b.title, tagline: b.tagline || '', eventDate: b.eventDate || '', budget: b.budget || '', note: b.note || '',
  })
  const [form, setForm] = useState(() => pick(bucket))
  const [busy, setBusy] = useState(false)
  const [pw, setPw] = useState({ next: '', confirm: '' })
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const dirty = JSON.stringify(form) !== JSON.stringify(pick(bucket))

  async function save(e) {
    e.preventDefault()
    if (!form.title.trim()) return toast('Title can’t be empty')
    setBusy(true)
    try {
      await updateBucket(code, { ...form, title: form.title.trim() })
      toast('✅ Settings saved')
    } catch (err) {
      toast(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function savePassword(e) {
    e.preventDefault()
    if (pw.next !== pw.confirm) return toast('Passwords do not match')
    try {
      await changePassword(code, pw.next)
      setPw({ next: '', confirm: '' })
      toast('🔐 Password changed')
    } catch (err) {
      toast(err.message)
    }
  }

  return (
    <>
      <section className="card">
        <div className="card-head">
          <h2>Event settings</h2>
          <p className="muted">Shown to everyone who opens this bucket.</p>
        </div>
        <form className="form" onSubmit={save}>
          <label>
            <span>Bucket title</span>
            <input value={form.title} onChange={set('title')} maxLength={60} />
          </label>
          <label>
            <span>Tagline</span>
            <textarea rows={2} value={form.tagline} onChange={set('tagline')} maxLength={180} />
          </label>
          <div className="form-row">
            <label>
              <span>Gift exchange date</span>
              <input type="date" value={form.eventDate} onChange={set('eventDate')} />
            </label>
            <label>
              <span>Gift budget</span>
              <input value={form.budget} onChange={set('budget')} placeholder="e.g. ₹500" maxLength={40} />
            </label>
          </div>
          <label>
            <span>Note for participants</span>
            <textarea rows={3} value={form.note} onChange={set('note')} maxLength={400} placeholder="e.g. Bring your gift wrapped to the party at 6 PM!" />
          </label>
          <div className="card-foot">
            <button className="btn btn-red btn-lg" disabled={!dirty || busy}>{busy ? 'Saving…' : 'Save settings'}</button>
            <button type="button" className="btn btn-ghost" disabled={!dirty} onClick={() => setForm(pick(bucket))}>Discard</button>
          </div>
        </form>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Change password</h2>
          <p className="muted">Devices that are already unlocked stay unlocked.</p>
        </div>
        <form className="form" onSubmit={savePassword}>
          <div className="form-row">
            <label>
              <span>New password</span>
              <input type="password" minLength={4} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} autoComplete="new-password" required />
            </label>
            <label>
              <span>Confirm new password</span>
              <input type="password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} autoComplete="new-password" required />
            </label>
          </div>
          <div className="card-foot">
            <button className="btn btn-red">Change password</button>
          </div>
        </form>
      </section>
    </>
  )
}
