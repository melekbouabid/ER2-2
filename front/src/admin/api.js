// Synchronisation backend de l'admin React — port fidèle de l'admin d'origine.
// API même origine (/api) : fonctionne en prod (Express) et en dev (proxy Vite).
import {
  saveReservations,
  getNotifications, saveNotifications
} from './store'

export const BACKEND = '/api'

/* ── Session (sessionStorage uniquement : expire à la fermeture de l'onglet,
      AUCUN mot de passe n'est conservé où que ce soit) ───────────────────────── */
const S_TOKEN = 'ADMIN_JWT'
const S_ROLE = 'ADMIN_ROLE'
const S_EMAIL = 'ADMIN_EMAIL'

export function saveAuthSession(token, role, email) {
  sessionStorage.setItem(S_TOKEN, token)
  sessionStorage.setItem(S_ROLE, role || '')
  sessionStorage.setItem(S_EMAIL, email || '')
}
export function loadAuthSession() {
  const token = sessionStorage.getItem(S_TOKEN)
  if (!token) return null
  return { token, role: sessionStorage.getItem(S_ROLE) || '', email: sessionStorage.getItem(S_EMAIL) || '' }
}
export function clearAuthSession() {
  sessionStorage.removeItem(S_TOKEN)
  sessionStorage.removeItem(S_ROLE)
  sessionStorage.removeItem(S_EMAIL)
}

// Changements de statut effectués localement : le poll ne doit pas les écraser
// avant que le PUT n'ait été traité par le backend.
// { backendId: { status: 'confirmed', ts: Date.now() } }
export const pendingStatusChanges = {}

// Authentification backend. Retourne { token, role } ou null. Le mot de passe
// n'est utilisé que pour cet appel — jamais stocké.
export async function backendLogin(email, password) {
  try {
    const r = await fetch(BACKEND + '/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    })
    if (!r.ok) return null
    const d = await r.json()
    if (!d.token) return null
    return { token: d.token, role: d.role || '' }
  } catch {
    return null
  }
}

export function pad2(n) { return String(n).length < 2 ? '0' + n : String(n) }

// Le backend renvoie un horodatage UTC : on l'affiche en heure LOCALE.
export function mapBackendReservation(r) {
  const iso = r.reservationDateTime || r.reservation_date_time || ''
  const d = iso ? new Date(iso) : null
  const valid = d && !isNaN(d.getTime())
  const statusMap = { PENDING: 'new', CONFIRMED: 'confirmed', CANCELLED: 'cancelled', COMPLETED: 'escaped' }
  return {
    id: 'bk-' + r.id,
    backendId: r.id,
    createdAt: r.createdAt || r.created_at || new Date().toISOString(),
    name: r.customerName || r.customer_name || '',
    email: r.customerEmail || r.customer_email || '',
    phone: r.customerPhone || r.customer_phone || '',
    scenario: r.scenarioName || r.scenario_name || '',
    players: String(r.numberOfPlayers || r.number_of_players || ''),
    date: valid ? d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) : '',
    time: valid ? pad2(d.getHours()) + ':' + pad2(d.getMinutes()) : '',
    dateTime: valid ? d.toISOString() : '',
    message: r.notes || '',
    status: statusMap[r.status] || 'new',
    source: 'backend'
  }
}

export async function fetchAndMergeReservations(token) {
  try {
    const headers = token ? { Authorization: 'Bearer ' + token } : {}
    const r = await fetch(BACKEND + '/reservations', { headers })
    if (!r.ok) return
    const backendList = await r.json()
    const now = Date.now()
    const mapped = backendList.map(item => {
      const res = mapBackendReservation(item)
      // Statut modifié localement il y a moins de 15 s : on garde la valeur de
      // l'utilisateur (le PUT n'a peut-être pas encore été traité).
      const p = pendingStatusChanges[res.backendId]
      if (p) {
        if (now - p.ts < 15000) res.status = p.status
        else delete pendingStatusChanges[res.backendId]
      }
      return res
    })
    saveReservations(mapped)
  } catch { /* backend hors ligne : on garde le cache local */ }
}

// Jeton de la session courante (sessionStorage). Pas de réauthentification
// silencieuse : à l'expiration (24 h), l'utilisateur se reconnecte.
export async function ensureJWT() {
  return sessionStorage.getItem(S_TOKEN) || null
}

// `reason` (optionnel) : motif du refus, inclus dans l'e-mail automatique
// envoyé au client quand la réservation est annulée.
export async function updateBackendStatus(backendId, frontendStatus, reason) {
  if (!backendId) return
  const token = await ensureJWT()
  if (!token) { console.error('[status] No JWT — cannot update backend status'); return }
  const map = { new: 'PENDING', confirmed: 'CONFIRMED', cancelled: 'CANCELLED', escaped: 'COMPLETED', failed: 'CANCELLED' }
  const backendStatus = map[frontendStatus] || 'PENDING'
  try {
    const r = await fetch(BACKEND + '/reservations/' + backendId + '/status', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ status: backendStatus, reason: reason || '' })
    })
    if (!r.ok) console.error('[status] PUT failed:', r.status, await r.text())
  } catch (err) { console.error('[status] PUT error:', err) }
}

export async function deleteBackendReservation(backendId) {
  if (!backendId) return
  const token = await ensureJWT()
  try {
    await fetch(BACKEND + '/reservations/' + backendId, {
      method: 'DELETE',
      headers: token ? { Authorization: 'Bearer ' + token } : {}
    })
  } catch { /* ignore */ }
}

export async function createManualReservation(payload) {
  const token = await ensureJWT()
  if (!token) throw new Error('Session expirée — reconnectez-vous.')
  const r = await fetch(BACKEND + '/reservations/manual', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify(payload)
  })
  const data = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(data.error || ('Erreur ' + r.status))
  return data
}

export async function putScenarioOverride(body) {
  const token = await ensureJWT()
  if (!token) throw new Error('Session expirée — reconnectez-vous.')
  const r = await fetch(BACKEND + '/scenarios/overrides', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify(body)
  })
  const data = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(data.error || ('Erreur ' + r.status))
  return data
}

export async function deleteScenarioOverride(body) {
  const token = await ensureJWT()
  if (!token) throw new Error('Session expirée — reconnectez-vous.')
  const r = await fetch(BACKEND + '/scenarios/overrides', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify(body)
  })
  const data = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(data.error || ('Erreur ' + r.status))
  return data
}

export async function sendEmail(to, subject, body) {
  const token = await ensureJWT()
  if (!token) throw new Error('Le backend est hors ligne. Démarrez le serveur puis réessayez.')
  const r = await fetch(BACKEND + '/send-email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ to, subject, body })
  })
  if (!r.ok) {
    const d = await r.json().catch(() => ({}))
    throw new Error(d.error || 'Erreur inconnue')
  }
}

/* ── Notifications backend ──────────────────────────────────────────────────── */
// Les notifications sont créées EXCLUSIVEMENT par le backend, dans les routes
// API elles-mêmes (POST /reservations, PUT /reservations/:id/status,
// DELETE /reservations/:id, POST /reservations/manual, overrides…) : une seule
// notification par événement. Le front ne fait que les lire.
export async function loadBackendNotifications() {
  const token = await ensureJWT()
  if (!token) return
  try {
    const r = await fetch(BACKEND + '/notifications', { headers: { Authorization: 'Bearer ' + token } })
    if (!r.ok) return
    const list = await r.json()
    // Le backend est LA source de vérité : le cache local est remplacé tel
    // quel (les doublons locaux des anciennes versions sont purgés au passage).
    const merged = list.map(n => ({
      id: 'bn_' + n.id,
      backendId: n.id,
      type: n.action || n.type,
      action: n.action,
      message: n.message,
      adminEmail: n.adminEmail,
      reservationId: n.reservationId,
      customerName: n.customerName,
      scenarioName: n.scenarioName,
      createdAt: n.createdAt,
      read: n.read
    }))
    saveNotifications(merged)
  } catch { /* ignore */ }
}

export function dismissNotification(notifId) {
  const notifs = getNotifications()
  const notif = notifs.find(n => n.id === notifId)
  saveNotifications(notifs.filter(n => n.id !== notifId))
  if (notif && notif.backendId) {
    ensureJWT().then(token => {
      if (token) fetch(BACKEND + '/notifications/' + notif.backendId, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer ' + token }
      }).catch(() => {})
    })
  }
}

// Tout marquer comme lu — persiste EN BASE, sinon le prochain poll (30 s)
// resynchronise les notifications backend non lues et elles reviennent.
export async function markAllNotificationsRead() {
  const notifs = getNotifications()
  notifs.forEach(n => { n.read = true })
  saveNotifications(notifs)
  const token = await ensureJWT()
  if (!token) return
  try {
    await fetch(BACKEND + '/notifications/read-all', {
      method: 'PUT',
      headers: { Authorization: 'Bearer ' + token }
    })
  } catch { /* ignore */ }
}

/* ── Catalogue des scénarios (source de vérité : backend) ───────────────────── */
// Recharge le catalogue serveur dans le cache localStorage partagé avec le site.
export async function refreshScenarioCatalog() {
  try {
    const r = await fetch(BACKEND + '/scenarios')
    if (!r.ok) return false
    const list = await r.json()
    if (Array.isArray(list) && list.length) {
      localStorage.setItem('ROOM_SCENARIOS_V2', JSON.stringify(list))
      return true
    }
  } catch { /* hors ligne : cache conservé */ }
  return false
}

export async function apiSaveScenario(scenario) {
  const token = await ensureJWT()
  if (!token) throw new Error('Session expirée — reconnectez-vous.')
  const r = await fetch(BACKEND + '/scenarios/' + encodeURIComponent(scenario.id), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify(scenario)
  })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error || ('Erreur ' + r.status))
  await refreshScenarioCatalog()
}

export async function apiDeleteScenario(id) {
  const token = await ensureJWT()
  if (!token) throw new Error('Session expirée — reconnectez-vous.')
  const r = await fetch(BACKEND + '/scenarios/' + encodeURIComponent(id), {
    method: 'DELETE',
    headers: { Authorization: 'Bearer ' + token }
  })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error || ('Erreur ' + r.status))
  await refreshScenarioCatalog()
}

/* ── Gestion des comptes admin (backend, Super Admin) ───────────────────────── */
async function authedJson(method, path, body) {
  const token = await ensureJWT()
  if (!token) throw new Error('Session expirée — reconnectez-vous.')
  const r = await fetch(BACKEND + path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: body === undefined ? undefined : JSON.stringify(body)
  })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error || ('Erreur ' + r.status))
  return d
}

export function apiListAdmins() { return authedJson('GET', '/admins') }
export function apiCreateAdmin(email, password, role) { return authedJson('POST', '/admins', { email, password, role }) }
export function apiDeleteAdmin(id) { return authedJson('DELETE', '/admins/' + id) }

/* ── Excel historique (Super Admin) ─────────────────────────────────────────── */
// Réservations confirmées archivées côté backend (elles survivent à la purge
// des réservations passées) : la vue « Excel historique » les groupe par mois.
export async function fetchArchivedReservations() {
  const token = await ensureJWT()
  if (!token) throw new Error('Session expirée — reconnectez-vous.')
  const r = await fetch(BACKEND + '/archive', { headers: { Authorization: 'Bearer ' + token } })
  const d = await r.json().catch(() => null)
  if (!r.ok) throw new Error((d && d.error) || ('Erreur ' + r.status))
  return Array.isArray(d) ? d : []
}

/* ── Réglages (e-mail de l'export mensuel des notifications) ────────────────── */
export async function getSettingValue(key) {
  const token = await ensureJWT()
  if (!token) return null
  try {
    const r = await fetch(BACKEND + '/settings/' + key, { headers: { Authorization: 'Bearer ' + token } })
    if (!r.ok) return null
    const d = await r.json()
    return d.value
  } catch { return null }
}

export async function putSettingValue(key, value) {
  const token = await ensureJWT()
  if (!token) throw new Error('Session expirée — reconnectez-vous.')
  const r = await fetch(BACKEND + '/settings/' + key, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ value })
  })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error || ('Erreur ' + r.status))
}

export function markNotificationAsRead(notifId) {
  const notifs = getNotifications()
  const notif = notifs.find(n => n.id === notifId)
  if (!notif) return
  notif.read = true
  saveNotifications(notifs)
  if (notif.backendId) {
    ensureJWT().then(token => {
      if (token) fetch(BACKEND + '/notifications/' + notif.backendId + '/read', {
        method: 'PUT',
        headers: { Authorization: 'Bearer ' + token }
      }).catch(() => {})
    })
  }
}

/* ── SSE + poll de secours ──────────────────────────────────────────────────── */
// onSync() est appelé après chaque resynchronisation ; retourne stop().
export function startRealtime(onSync) {
  let source = null
  let pollTimer = null

  const sync = async (withNotifs = true) => {
    const tok = await ensureJWT()
    await fetchAndMergeReservations(tok)
    if (withNotifs) await loadBackendNotifications()
    onSync()
  }

  try {
    source = new EventSource(BACKEND + '/events')
    source.addEventListener('new-reservation', () => sync())
    source.addEventListener('reservation-updated', () => sync())
    source.addEventListener('reservations-purged', () => sync(false))
    // Catalogue modifié par un autre onglet/poste : recharge le cache partagé.
    source.addEventListener('scenarios-updated', () => refreshScenarioCatalog().then(onSync))
    source.onerror = () => { if (source) { source.close(); source = null } }
  } catch { /* ignore */ }

  pollTimer = setInterval(() => sync(), 30000)

  return () => {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null }
    if (source) { source.close(); source = null }
  }
}
