import { useEffect, useState } from 'react'
import Landing from './pages/Landing.jsx'
import CreateBucket from './pages/CreateBucket.jsx'
import BucketPage from './pages/BucketPage.jsx'
import Manage from './pages/Manage.jsx'
import Admin from './pages/Admin.jsx'
import Setup from './pages/Setup.jsx'
import { useRoute } from './lib/router.js'
import { configured, normalizeCode } from './lib/firebase.js'

export default function App() {
  const route = useRoute()
  const [toast, setToast] = useState('')

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 2600)
    return () => clearTimeout(t)
  }, [toast])

  // routes: /  /create  /b/CODE  /b/CODE/manage  /admin
  const [p0, p1, p2] = route.split('/').filter(Boolean)
  const code = normalizeCode(p1)

  let page
  if (!configured && p0) page = <Setup />
  else if (p0 === 'create') page = <CreateBucket toast={setToast} />
  else if (p0 === 'b' && code && p2 === 'manage') page = <Manage key={code} code={code} toast={setToast} />
  else if (p0 === 'b' && code) page = <BucketPage key={code} code={code} toast={setToast} />
  else if (p0 === 'admin') page = <Admin toast={setToast} />
  else page = <Landing />

  return (
    <div className="app">
      {page}
      <footer className="foot">
        Made with ❤️ for Christmas · Developed by{' '}
        <a href="https://saleeque.vercel.app/" target="_blank" rel="noopener noreferrer">
          Saleeque
        </a>
      </footer>
      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}
