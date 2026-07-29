import { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react'

const AppContext = createContext(null)

export function AppProvider({ children }) {
  const [page, setPage] = useState(() => {
    const hash = window.location.hash.slice(1)
    return hash || 'home'
  })
  const [lang, setLangState] = useState(() => {
    const stored = localStorage.getItem('room_lang')
    return stored === 'en' ? 'en' : 'fr'
  })
  const [modal, setModal] = useState({ open: false, scenario: '', time: '' })
  const [toast, setToast] = useState(null)
  const toastTimer = useRef(null)
  // Version du catalogue de scénarios : la base est la source de vérité, le
  // localStorage n'est qu'un cache. Ce compteur force le re-rendu de toutes les
  // pages quand le catalogue serveur arrive (tous les composants consomment ce contexte).
  const [scenariosVersion, setScenariosVersion] = useState(0)

  useEffect(() => {
    let cancelled = false
    fetch('/api/scenarios')
      .then(r => (r.ok ? r.json() : null))
      .then(list => {
        if (cancelled || !Array.isArray(list) || !list.length) return
        localStorage.setItem('ROOM_SCENARIOS_V2', JSON.stringify(list))
        setScenariosVersion(v => v + 1)
      })
      .catch(() => { /* hors ligne : on garde le cache/défauts */ })
    return () => { cancelled = true }
  }, [])

  const navigate = useCallback((name, push = true) => {
    setPage(name)
    if (push) history.pushState({ page: name }, '', '#' + name)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  const openModal = useCallback((scenario = '', time = '') => {
    setModal({ open: true, scenario, time })
  }, [])

  const closeModal = useCallback(() => {
    setModal(m => ({ ...m, open: false }))
  }, [])

  // Masque immédiatement le toast (utilisé quand une saisie redevient valide).
  const clearToast = useCallback(() => {
    if (toastTimer.current) { clearTimeout(toastTimer.current); toastTimer.current = null }
    setToast(null)
  }, [])

  const showToast = useCallback((message) => {
    // Un nouvel appel annule le minuteur précédent : pas de message fantôme.
    if (toastTimer.current) clearTimeout(toastTimer.current)
    setToast(message)
    toastTimer.current = setTimeout(() => { setToast(null); toastTimer.current = null }, 4500)
  }, [])

  const setLang = useCallback((l) => {
    setLangState(l)
    localStorage.setItem('room_lang', l)
  }, [])

  useEffect(() => {
    const onPop = (e) => {
      const p = (e.state && e.state.page) || (window.location.hash.slice(1)) || 'home'
      setPage(p)
    }
    window.addEventListener('popstate', onPop)
    history.replaceState({ page: page }, '', '#' + page)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  return (
    <AppContext.Provider value={{ page, navigate, lang, setLang, modal, openModal, closeModal, toast, showToast, clearToast, scenariosVersion }}>
      {children}
    </AppContext.Provider>
  )
}

export function useApp() {
  return useContext(AppContext)
}
