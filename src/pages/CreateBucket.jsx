import { useState } from 'react'
import PageHeader from '../components/PageHeader.jsx'
import { createBucket } from '../lib/firebase.js'
import { navigate } from '../lib/router.js'

export default function CreateBucket({ toast }) {
  const [title, setTitle] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setError('')
    if (password !== confirm) return setError('Passwords do not match')
    setBusy(true)
    try {
      const code = await createBucket(title, password)
      toast('🎄 Bucket created!')
      navigate(`/b/${code}/manage`)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <main className="page">
      <PageHeader
        back
        eyebrow="🪣 New bucket"
        title="Create your bucket"
        subtitle="Name it and protect it with a password. Only someone with the password can change it."
      />
      <div className="container page-body narrow">
        <section className="card">
          <form className="form" onSubmit={submit}>
            <label>
              <span>Bucket name</span>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Office Xmas Friend 2026"
                maxLength={60}
                required
                autoFocus
              />
            </label>
            <div className="form-row">
              <label>
                <span>Organizer password</span>
                <div className="pw">
                  <input
                    type={show ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="new-password"
                    minLength={4}
                    placeholder="At least 4 characters"
                    required
                  />
                  <button type="button" className="pw-toggle" onClick={() => setShow((s) => !s)}>
                    {show ? '🙈' : '👁️'}
                  </button>
                </div>
              </label>
              <label>
                <span>Confirm password</span>
                <input
                  type={show ? 'text' : 'password'}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  autoComplete="new-password"
                  required
                />
              </label>
            </div>
            <p className="note">
              🔐 Keep this password to yourself. Participants only need the bucket link to find
              their friend. The password is for adding names, settings and seeing the results.
            </p>
            {error && <p className="error">{error}</p>}
            <button className="btn btn-red btn-lg full" disabled={busy}>
              {busy ? 'Creating…' : 'Create Bucket'}
            </button>
          </form>
        </section>
      </div>
    </main>
  )
}
