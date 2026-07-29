import { useCallback, useEffect, useRef, useState } from 'react'
import {
  stripStoredPasswords, ensureSeedScenarios, getNotifications,
  RES_KEY, ADM_KEY, SCENARIO_KEY, NOTIFICATIONS_KEY
} from './store'
import {
  backendLogin, fetchAndMergeReservations, loadBackendNotifications, startRealtime,
  saveAuthSession, loadAuthSession, clearAuthSession, refreshScenarioCatalog
} from './api'
import { exportPdfReservations } from './pdf'
import { exportExcelPlanning } from './excel'
import Login from './views/Login'
import Reservations from './views/Reservations'
import Manifest from './views/Manifest'
import Revenue from './views/Revenue'
import Scenarios from './views/Scenarios'
import Profile from './views/Profile'
import EmailTemplates from './views/EmailTemplates'
import Notifications from './views/Notifications'
import Admins from './views/Admins'
import ExcelHistorique from './views/ExcelHistorique'

// Vues et rôles autorisés — identiques à l'admin d'origine.
const VIEWS = [
  { id: 'view-reservations', title: 'Réservations', roles: ['ADMIN', 'SUPER_ADMIN'] },
  { id: 'view-profile', title: 'Modifier le profil', roles: ['ADMIN', 'SUPER_ADMIN'] },
  { id: 'view-manifest', title: 'Liste des joueurs', roles: ['SUPER_ADMIN'] },
  { id: 'view-revenue', title: 'Rapports de revenus', roles: ['SUPER_ADMIN'] },
  { id: 'view-scenarios', title: 'Gestion des scénarios', roles: ['SUPER_ADMIN'] },
  { id: 'view-email-templates', title: "Modèles d'e-mail", roles: ['ADMIN', 'SUPER_ADMIN'] },
  { id: 'view-notifications', title: 'Notifications', roles: ['SUPER_ADMIN'] },
  { id: 'view-excel-historique', title: 'Excel historique', roles: ['SUPER_ADMIN'] },
  { id: 'view-admins', title: 'Gérer les admins', roles: ['SUPER_ADMIN'] }
]

// Graines locales (scénarios) + migration : purge tout mot de passe que les
// anciennes versions auraient laissé dans localStorage.
stripStoredPasswords()
ensureSeedScenarios()

export default function AdminApp() {
  // Session = jeton + rôle + e-mail en sessionStorage (survit au F5, expire à
  // la fermeture de l'onglet). Aucun mot de passe conservé nulle part.
  const [session, setSession] = useState(() => loadAuthSession())
  const [view, setView] = useState('view-reservations')
  // Compteur de version : localStorage est la source de vérité (comme
  // l'admin d'origine) ; chaque refresh() force un nouveau rendu.
  const [, setVersion] = useState(0)
  const [toast, setToast] = useState(null)
  const toastTimer = useRef(null)

  const refresh = useCallback(() => setVersion(v => v + 1), [])

  const adminToast = useCallback((message, kind = 'ok') => {
    setToast({ message, kind })
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), 3500)
  }, [])

  // Session active : chargement initial + temps réel SSE/poll.
  useEffect(() => {
    if (!session) return
    let stop = () => {}
    Promise.all([
      fetchAndMergeReservations(session.token),
      loadBackendNotifications(),
      refreshScenarioCatalog()
    ]).then(refresh).finally(() => {
      stop = startRealtime(refresh)
    })
    return () => stop()
  }, [session, refresh])

  // Synchronisation entre onglets (mêmes clés que l'admin d'origine).
  useEffect(() => {
    const onStorage = (e) => {
      if ([RES_KEY, ADM_KEY, SCENARIO_KEY, NOTIFICATIONS_KEY].includes(e.key)) refresh()
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [refresh])

  const handleLogin = async (email, password) => {
    // Authentification exclusivement backend (bcrypt). Le mot de passe ne sert
    // qu'à cet appel : il n'est stocké nulle part.
    const auth = await backendLogin(email, password)
    if (!auth) return false
    saveAuthSession(auth.token, auth.role, email)
    setSession({ token: auth.token, role: auth.role, email })
    return true
  }

  const handleLogout = () => {
    clearAuthSession()
    setSession(null)
    setView('view-reservations')
  }

  if (!session) {
    return <Login onLogin={handleLogin} />
  }

  const sessionEmail = session.email
  const role = session.role
  const menu = VIEWS.filter(v => v.roles.includes(role))
  const activeView = menu.some(v => v.id === view) ? view : 'view-reservations'

  const unread = getNotifications().filter(n => !n.read).length

  return (
    <section className="app-shell" style={{ display: 'block' }}>
      <div className="layout">
        <aside className="sidebar">
          <div className="eyebrow">Navigation</div>
          <div className="brand">The Room Admin</div>
          <div className="menu">
            {menu.map(v => (
              <button key={v.id}
                className={activeView === v.id ? 'active' : ''}
                onClick={() => setView(v.id)}>
                {v.title}
                {v.id === 'view-notifications' && unread > 0 && (
                  <span className="notif-badge">{unread}</span>
                )}
              </button>
            ))}
          </div>
          <div className="sidebar-actions">
            {role === 'SUPER_ADMIN' && (
              <>
                <button className="btn ghost" type="button"
                  onClick={() => exportExcelPlanning(adminToast)}>📊 Exporter Excel (planning)</button>
                <button className="btn ghost" type="button"
                  onClick={() => exportPdfReservations(adminToast)}>Exporter PDF</button>
              </>
            )}
            <button className="btn ghost" type="button" onClick={handleLogout}>Déconnexion</button>
          </div>
        </aside>

        <main className="content">
          {activeView === 'view-reservations' && (
            <Reservations role={role} refresh={refresh} adminToast={adminToast} />
          )}
          {activeView === 'view-profile' && (
            <Profile sessionEmail={sessionEmail} refresh={refresh} />
          )}
          {activeView === 'view-manifest' && <Manifest />}
          {activeView === 'view-revenue' && <Revenue />}
          {activeView === 'view-scenarios' && (
            <Scenarios refresh={refresh} adminToast={adminToast} />
          )}
          {activeView === 'view-email-templates' && <EmailTemplates />}
          {activeView === 'view-notifications' && (
            <Notifications refresh={refresh} />
          )}
          {activeView === 'view-excel-historique' && (
            <ExcelHistorique adminToast={adminToast} />
          )}
          {activeView === 'view-admins' && (
            <Admins sessionEmail={sessionEmail} refresh={refresh} />
          )}
        </main>
      </div>

      {toast && (
        <div className={'admin-toast' + (toast.kind === 'err' ? ' err' : '')} role="alert">
          {toast.message}
        </div>
      )}
    </section>
  )
}
