import Snow from './Snow.jsx'

// Red header band used by inner pages (draw, admin).
export default function PageHeader({ eyebrow, title, subtitle, back, actions, align = 'center' }) {
  return (
    <header className={`page-header align-${align}`}>
      <Snow count={22} />
      <div className="container page-header-inner">
        <div className="page-header-copy">
          {back && (
            <a href="#/" className="back-link">
              ← Back to home
            </a>
          )}
          {eyebrow && <span className="eyebrow">{eyebrow}</span>}
          <h1>{title}</h1>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {actions && <div className="page-header-actions">{actions}</div>}
      </div>
    </header>
  )
}
