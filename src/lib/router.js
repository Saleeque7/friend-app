import { useEffect, useState } from 'react'

// Minimal hash router: #/ , #/draw , #/admin
const read = () => (window.location.hash.replace(/^#/, '') || '/').split('?')[0]

export function useRoute() {
  const [route, setRoute] = useState(read)
  useEffect(() => {
    const on = () => {
      setRoute(read())
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}

export function navigate(path) {
  window.location.hash = path
}
