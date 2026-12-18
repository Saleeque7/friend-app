import { useEffect, useState } from 'react'
import PageHeader from '../components/PageHeader.jsx'
import {
  adminDeleteBucket, adminListBuckets, adminLogin, adminLogout, currentAdminEmail,
  DEFAULT_SITE, saveSite, watchSite,
} from '../lib/firebase.js'

// Super admin: sees and deletes every bucket. Reached only via #/admin.
export default function Admin({ toast }) {
  const [email, setEmail] = useState(undefined) // undefined = checking
  useEffect(() => {
    currentAdminEmail().then(setEmail).catch(() => setEmail(null))
  }, [])

  if (email === undefined) {
    return (
      <main className="page">
        <PageHeader eyebrow="Admin" title="Loading…" />
        <div className="container page-body"><section className="card loading-card"><div className="spinner" /></section></div>
      </main>
    )
  }
  if (!email) return <Login onLogin={setEmail} />
  return (
    <Dashboard
      email={email}
      toast={toast}
      onLogout={async () => {
        await adminLogout()
        setEmail(null)
      }}
    />
  )
}

function Login({ onLogin }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await adminLogin(email, password)
      onLogin(email.trim())
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="page">
      <PageHeader eyebrow="🔐 Admin" title="Admin Login" subtitle="Site administrator access." />
      <div className="container page-body">
        <section className="card login-card">
          <div className="login-icon">🛡️</div>
          <form onSubmit={submit} className="form">
            <label>
              <span>Email</span>
              <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </label>
            <label>
              <span>Password</span>
              <div className="pw">
                <input type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                <button type="button" className="pw-toggle" onClick={() => setShow((s) => !s)}>{show ? '🙈' : '👁️'}</button>
              </div>
            </label>
            {error && <p className="error">{error}</p>}
            <button className="btn btn-red btn-lg full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          </form>
        </section>
      </div>
    </main>
  )
}

function SiteSettings({ toast }) {
  const [saved, setSaved] = useState(null)
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(
    () =>
      watchSite((s) => {
        setSaved(s)
        setForm((f) => f ?? { title: s.title, tagline: s.tagline })
      }),
    []
  )

  if (!form) return null
  const dirty = form.title !== saved.title || form.tagline !== saved.tagline

  async function save(e) {
    e.preventDefault()
    setBusy(true)
    try {
      await saveSite(form)
      toast('✅ Home page updated')
    } catch (err) {
      toast(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card">
      <div className="card-head">
        <h2>Home page title</h2>
        <p className="muted">The big title and text everyone sees on the home page.</p>
      </div>
      <div className="title-preview" aria-hidden>
        <span>{form.title || DEFAULT_SITE.title}</span>
      </div>
      <form className="form" onSubmit={save}>
        <label>
          <span>Title</span>
          <input
            value={form.title}
            maxLength={60}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder={DEFAULT_SITE.title}
          />
        </label>
        <label>
          <span>Tagline</span>
          <textarea
            rows={2}
            maxLength={220}
            value={form.tagline}
            onChange={(e) => setForm({ ...form, tagline: e.target.value })}
          />
        </label>
        <div className="card-foot">
          <button className="btn btn-red btn-lg" disabled={!dirty || busy}>
            {busy ? 'Saving…' : 'Save'}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={!dirty}
            onClick={() => setForm({ title: saved.title, tagline: saved.tagline })}
          >
            Discard
          </button>
        </div>
      </form>
    </section>
  )
}

function Dashboard({ email, toast, onLogout }) {
  const [buckets, setBuckets] = useState(null)
  const [error, setError] = useState('')

  const load = () =>
    adminListBuckets()
      .then((b) => {
        setBuckets(b)
        setError('')
      })
      .catch((e) => setError(e.message))

  useEffect(() => {
    load()
  }, [])

  async function remove(b) {
    if (!confirm(`Delete "${b.title}" (${b.code}) forever?`)) return
    try {
      await adminDeleteBucket(b.code)
      toast('🗑️ Bucket deleted')
      load()
    } catch (e) {
      toast(e.message)
    }
  }

  return (
    <main className="page">
      <PageHeader
        align="left"
        eyebrow={`Admin · ${email}`}
        title="Dashboard"
        actions={
          <>
            <a href="#/" className="btn btn-outline sm">Home</a>
            <button className="btn btn-white sm" onClick={load}>Refresh</button>
            <button className="btn btn-outline sm" onClick={onLogout}>Logout</button>
          </>
        }
      />
      <div className="container page-body">
        <SiteSettings toast={toast} />

        <section className="card">
          <div className="card-head">
            <h2>Buckets</h2>
            <p className="muted">Every bucket created on the site.</p>
          </div>
          {error ? (
            <p className="error">{error}</p>
          ) : !buckets ? (
            <div className="loading-card"><div className="spinner" /></div>
          ) : buckets.length === 0 ? (
            <div className="empty"><div className="empty-bucket">🪣</div><p>No buckets yet.</p></div>
          ) : (
            <div className="table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Bucket</th>
                    <th>Code</th>
                    <th>Names</th>
                    <th>Drawn</th>
                    <th>Created</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {buckets.map((b) => (
                    <tr key={b.code}>
                      <td data-label="Bucket"><strong>{b.title}</strong></td>
                      <td data-label="Code"><a href={`#/b/${b.code}`}>{b.code}</a></td>
                      <td data-label="Names">{b.members?.length ?? 0}</td>
                      <td data-label="Drawn">{b.drawnShakers?.length ?? 0}</td>
                      <td data-label="Created">{b.createdAt?.toDate?.().toLocaleDateString() ?? '—'}</td>
                      <td><button className="btn btn-ghost sm danger" onClick={() => remove(b)}>Delete</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
