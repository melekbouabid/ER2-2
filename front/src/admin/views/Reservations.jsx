import { useMemo, useState } from 'react'
import {
  getReservations, saveReservations, getSpecialNote, normalizeText,
  getStatusClass, getStatusLabel, getNotifications,
  getMinutesUntilStart, toTelHref, getEmailTemplate, asNum
} from '../store'
import {
  pendingStatusChanges, updateBackendStatus, deleteBackendReservation,
  fetchAndMergeReservations, ensureJWT, loadBackendNotifications, sendEmail
} from '../api'
import ManualReservation from './ManualReservation'
import ReservationsCalendar from '../components/ReservationsCalendar'

// Valeur de tri (port fidèle de getSortValue de l'admin d'origine).
function sortValue(r, key) {
  if (key === 'createdAt') return r.createdAt ? new Date(r.createdAt).getTime() || 0 : 0
  if (key === 'dateTime') {
    const t = r.dateTime ? new Date(r.dateTime).getTime() : NaN
    if (!isNaN(t)) return t
    const d = r.date && r.time ? new Date(r.date + 'T' + String(r.time).split(' - ')[0].trim() + ':00').getTime() : NaN
    return isNaN(d) ? 0 : d
  }
  if (key === 'players') return asNum(r.players)
  if (key === 'status') return normalizeText(r.status || 'new')
  if (key === 'name') return normalizeText(r.name)
  if (key === 'scenario') return normalizeText(r.scenario)
  return normalizeText(r[key])
}

export default function Reservations({ role, refresh, adminToast }) {
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [scenarioFilter, setScenarioFilter] = useState('all')
  const [sortKey, setSortKey] = useState('createdAt')
  const [sortDir, setSortDir] = useState('desc')
  const [showManual, setShowManual] = useState(false)

  const list = getReservations()

  const scenarioOptions = useMemo(
    () => Array.from(new Set(list.map(r => String(r.scenario || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b)),
    [list]
  )

  // Données RÉELLES du calendrier, groupées par jour (YYYY-MM-DD) puis statut.
  // Statuts de l'app → colonnes : new → nouvelle ; confirmed/escaped →
  // confirmee ; cancelled/failed → annulee. Les réservations supprimées
  // n'existant plus dans la liste, elles proviennent des notifications
  // 'deleted' (jour = date de la suppression).
  const calendarData = useMemo(() => {
    const map = {}
    const push = (day, entry) => { (map[day] = map[day] || []).push(entry) }
    list.forEach(r => {
      if (!r.date) return
      const st = normalizeText(r.status || 'new')
      const statut = (st === 'confirmed' || st === 'escaped') ? 'confirmee'
        : (st === 'cancelled' || st === 'failed') ? 'annulee'
          : 'nouvelle'
      const special = getSpecialNote(r)
      push(String(r.date), {
        id: r.backendId ? 'RSV-' + r.backendId : String(r.id || '—'),
        client: r.name || '—',
        statut,
        note: [[r.scenario, r.time].filter(Boolean).join(' · '), special !== '-' ? special : '']
          .filter(Boolean).join(' — ')
      })
    })
    getNotifications().forEach(n => {
      if ((n.action || n.type) !== 'deleted') return
      const day = String(n.createdAt || '').slice(0, 10)
      if (!day) return
      push(day, {
        id: n.reservationId ? 'RSV-' + n.reservationId : String(n.id || '—'),
        client: n.customerName || '—',
        statut: 'supprimee',
        note: n.message || ''
      })
    })
    return map
  }, [list])

  const q = normalizeText(query)
  const filtered = list
    .map((r, idx) => ({ r, idx }))
    .filter(({ r }) => {
      // Les réservations dont l'heure est passée ne doivent plus apparaître
      // (le backend les supprime aussi automatiquement de la base).
      const minsLeft = getMinutesUntilStart(r)
      if (minsLeft !== null && minsLeft <= 0) return false
      if (statusFilter !== 'all' && normalizeText(r.status || 'new') !== statusFilter) return false
      if (scenarioFilter !== 'all' && String(r.scenario || '').trim() !== scenarioFilter) return false
      if (!q) return true
      const haystack = [r.id, r.name, r.phone, r.email, r.scenario, r.date, r.time, r.message, r.occasion]
        .map(normalizeText).join(' ')
      return haystack.includes(q)
    })
    .sort((a, b) => {
      const av = sortValue(a.r, sortKey)
      const bv = sortValue(b.r, sortKey)
      let cmp = 0
      if (typeof av === 'number' && typeof bv === 'number') cmp = av - bv
      else cmp = String(av).localeCompare(String(bv))
      return sortDir === 'asc' ? cmp : -cmp
    })

  const toggleSort = (key) => {
    if (sortKey === key) setSortDir(d => (d === 'asc' ? 'desc' : 'asc'))
    else {
      setSortKey(key)
      setSortDir(key === 'name' || key === 'scenario' || key === 'status' ? 'asc' : 'desc')
    }
  }

  const clearFilters = () => {
    setQuery(''); setStatusFilter('all'); setScenarioFilter('all')
    setSortKey('createdAt'); setSortDir('desc')
  }

  const changeStatus = async (idx, newStatus) => {
    const listNow = getReservations()
    if (!listNow[idx]) return
    // Refus : motif optionnel, inclus dans l'e-mail automatique au client.
    let reason = ''
    if (newStatus === 'cancelled') {
      reason = prompt('Motif du refus (optionnel — sera envoyé au client) :') || ''
    }
    // Protège le choix de l'utilisateur d'un écrasement par le poll.
    if (listNow[idx].backendId) {
      pendingStatusChanges[listNow[idx].backendId] = { status: newStatus, ts: Date.now() }
    }
    listNow[idx].status = newStatus
    saveReservations(listNow)
    refresh()
    // La notification de l'action est créée UNIQUEMENT par le backend
    // (PUT /reservations/:id/status) : une seule par événement.
    if (listNow[idx].backendId) {
      await updateBackendStatus(listNow[idx].backendId, newStatus, reason)
      await loadBackendNotifications()
      refresh()
    }
  }

  const deleteReservation = async (idx) => {
    const listNow = getReservations()
    const res = listNow[idx]
    if (!res) return
    if (!confirm('Supprimer la réservation de ' + (res.name || 'ce client') + ' ?')) return
    // La notification 'deleted' est créée UNIQUEMENT par le backend
    // (DELETE /reservations/:id) : une seule par événement.
    if (res.backendId) await deleteBackendReservation(res.backendId)
    const token = await ensureJWT()
    await fetchAndMergeReservations(token)
    await loadBackendNotifications()
    refresh()
  }

  const sendReservationEmail = async (idx) => {
    const res = getReservations()[idx]
    if (!res) return
    if (!res.email) { adminToast("Pas d'adresse e-mail pour cette réservation.", 'err'); return }
    const template = getEmailTemplate()
    const fill = (s) => s
      .replace(/{customerName}/g, res.name || '')
      .replace(/{scenarioName}/g, res.scenario || '')
      .replace(/{date}/g, res.date || '')
      .replace(/{time}/g, res.time || '')
      .replace(/{players}/g, res.players || '')
    try {
      await sendEmail(res.email, fill(template.subject), fill(template.body))
      adminToast('E-mail envoyé à ' + res.email, 'ok')
      const listNow = getReservations()
      if (listNow[idx]) {
        listNow[idx].emailSent = new Date().toISOString()
        saveReservations(listNow)
        refresh()
      }
    } catch (err) {
      adminToast("Échec de l'envoi de l'e-mail : " + err.message, 'err')
    }
  }

  const SortTh = ({ label, k }) => (
    <th>
      <button className="th-sort" type="button" onClick={() => toggleSort(k)}>
        {label}
        <span className="arrow">{sortKey === k ? (sortDir === 'asc' ? '↑' : '↓') : '↕'}</span>
      </button>
    </th>
  )

  return (
    <section>
      <div className="res-tools">
        <input type="search" placeholder="Rechercher nom, e-mail, téléphone, scénario..."
          aria-label="Rechercher des réservations"
          value={query} onChange={e => setQuery(e.target.value)} />
        <select aria-label="Filtrer par statut" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
          <option value="all">Tous les statuts</option>
          <option value="new">Nouveau</option>
          <option value="confirmed">Confirmé</option>
          <option value="escaped">Évadé</option>
          <option value="failed">Échoué</option>
          <option value="cancelled">Annulé</option>
        </select>
        <select aria-label="Filtrer par scénario" value={scenarioFilter} onChange={e => setScenarioFilter(e.target.value)}>
          <option value="all">Tous les scénarios</option>
          {scenarioOptions.map(name => <option key={name} value={name}>{name}</option>)}
        </select>
        <button className="btn ghost" type="button" onClick={clearFilters}>Effacer</button>
        <button className="btn" type="button" onClick={() => setShowManual(v => !v)}>+ Réservation manuelle</button>
      </div>

      {showManual && (
        <ManualReservation
          refresh={refresh}
          onClose={() => setShowManual(false)}
        />
      )}

      <ReservationsCalendar data={calendarData} />

      {!list.length ? (
        <div className="empty">Aucune réservation pour l'instant.</div>
      ) : !filtered.length ? (
        <div className="empty">Aucune réservation ne correspond à vos filtres.</div>
      ) : (
        <div className="table-wrap">
          {/* Colonnes regroupées (Client / Contact / Séance) : tout tient à
              l'écran sans défilement horizontal. Sur mobile, le CSS transforme
              chaque ligne en carte empilée grâce aux attributs data-label. */}
          <table className="res-table">
            <thead>
              <tr>
                <SortTh label="Client" k="name" />
                <th>Contact</th>
                <SortTh label="Séance" k="dateTime" />
                <SortTh label="Joueurs" k="players" />
                <th>Notes</th>
                <SortTh label="Statut" k="status" />
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(({ r, idx }) => {
                const created = r.createdAt ? new Date(r.createdAt).toLocaleDateString('fr-FR') : '-'
                const statusClass = getStatusClass(r.status || 'new')
                // Alerte d'appel : session dans moins de 1h30 → icône téléphone
                // cliquable qui lance directement l'appel (tel:+216XXXXXXXX).
                const minsLeft = getMinutesUntilStart(r)
                const needsCall = minsLeft !== null && minsLeft > 0 && minsLeft < 90
                  && normalizeText(r.status || 'new') !== 'cancelled' && toTelHref(r.phone)
                return (
                  <tr key={r.id || idx}>
                    <td data-label="Client">
                      <strong>{r.name}</strong>
                      <div className="cell-sub">créé le {created}</div>
                    </td>
                    <td data-label="Contact">
                      <div>
                        <a href={'tel:' + toTelHref(r.phone)}>{r.phone}</a>
                        {needsCall && (
                          <a className="call-alert" href={'tel:' + toTelHref(r.phone)}
                            title="Session dans moins de 1h30 — appeler le client">📞</a>
                        )}
                      </div>
                      <div className="cell-sub">{r.email}</div>
                    </td>
                    <td data-label="Séance">
                      <strong>{r.scenario}</strong>
                      <div className="cell-sub">{r.date} · {r.time}</div>
                    </td>
                    <td data-label="Joueurs">{r.players}</td>
                    <td data-label="Notes" className="cell-notes">{getSpecialNote(r)}</td>
                    <td data-label="Statut">
                      <span className={'status-pill ' + statusClass}>{getStatusLabel(r.status)}</span><br />
                      <select value={['confirmed', 'cancelled'].includes(r.status) ? r.status : ''}
                        onChange={e => e.target.value && changeStatus(idx, e.target.value)}>
                        <option value="" disabled>Choisir…</option>
                        <option value="confirmed">Confirmé</option>
                        <option value="cancelled">Annulé</option>
                      </select>
                    </td>
                    <td data-label="Actions" className="cell-actions">
                      {(role === 'SUPER_ADMIN' || role === 'ADMIN') && (
                        <button className="btn small" type="button" onClick={() => sendReservationEmail(idx)}>
                          E-mail{r.emailSent ? ' ✓' : ''}
                        </button>
                      )}
                      <button className="btn danger small" type="button" onClick={() => deleteReservation(idx)}>Supprimer</button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
