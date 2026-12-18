import { useEffect, useState } from 'react'
import PageHeader from '../components/PageHeader.jsx'
import {
  adminDeleteBucket, adminListBuckets, adminLogin, adminLogout, currentAdminEmail,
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
        title="All buckets"
        actions={
          <>
            <a href="#/" className="btn btn-outline sm">Home</a>
            <button className="btn btn-white sm" onClick={load}>Refresh</button>
            <button className="btn btn-outline sm" onClick={onLogout}>Logout</button>
          </>
        }
      />
      <div className="container page-body">
        <section className="card">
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
