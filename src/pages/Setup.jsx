import PageHeader from '../components/PageHeader.jsx'

export default function Setup() {
  return (
    <main className="page">
      <PageHeader back eyebrow="⚙️ Setup needed" title="Connect Firebase" subtitle="The database isn’t configured yet." />
      <div className="container page-body narrow">
        <section className="card">
          <h2>Almost there!</h2>
          <p className="muted">
            Copy <code>.env.example</code> to <code>.env</code>, fill in your Firebase web app keys and restart the
            dev server. See <code>SETUP.md</code> for the full steps.
          </p>
        </section>
      </div>
    </main>
  )
}
