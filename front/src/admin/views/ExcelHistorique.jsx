import { useEffect, useState } from 'react'
import { fetchArchivedReservations } from '../api'
import { exportExcelPlanningForMonth } from '../excel'

const pad2 = (n) => String(n).padStart(2, '0')

// « juillet 2026 » (Intl, aucune dépendance) → « Juillet 2026 ».
function monthLabelFr(key) {
  const [y, m] = String(key).split('-').map(Number)
  const s = new Date(y, m - 1, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

// Un fichier Excel de planning par mois : les réservations CONFIRMÉES s'y
// enregistrent automatiquement, les supprimées/annulées en sortent, et chaque
// nouveau mois démarre un nouveau fichier (les anciens restent ici).
export default function ExcelHistorique({ adminToast }) {
  const [months, setMonths] = useState(null) // null = chargement en cours
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    fetchArchivedReservations()
      .then(rows => {
        if (cancelled) return
        // Groupe par mois (heure LOCALE, comme partout ailleurs dans l'admin),
        // au format attendu par le générateur Excel.
        const byMonth = {}
        rows.forEach(a => {
          const d = new Date(a.reservationDateTime)
          if (isNaN(d.getTime())) return
          // Créneaux après minuit (00:00–02:00) : ils appartiennent à la SOIRÉE
          // de la veille — le fichier du mois est celui de la soirée (ex. une
          // session à 00:00 le 1er août fait partie de la nuit du 31 juillet).
          const evening = new Date(d)
          if (evening.getHours() < 3) evening.setDate(evening.getDate() - 1)
          const key = evening.getFullYear() + '-' + pad2(evening.getMonth() + 1)
          ;(byMonth[key] = byMonth[key] || []).push({
            name: a.customerName || '',
            phone: a.customerPhone || '',
            email: a.customerEmail || '',
            scenario: a.scenarioName || '',
            players: String(a.numberOfPlayers || ''),
            message: a.notes || '',
            date: d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()),
            time: pad2(d.getHours()) + ':' + pad2(d.getMinutes()),
            status: 'confirmed'
          })
        })
        setMonths(byMonth)
      })
      .catch(err => { if (!cancelled) { setError(err.message); setMonths({}) } })
    return () => { cancelled = true }
  }, [])

  const now = new Date()
  const currentKey = now.getFullYear() + '-' + pad2(now.getMonth() + 1)
  const keys = months ? Object.keys(months).sort().reverse() : []
  // Le mois en cours est toujours listé, même sans réservation confirmée :
  // c'est le « nouveau fichier » qui démarre automatiquement chaque mois.
  if (months && !keys.includes(currentKey)) keys.unshift(currentKey)

  return (
    <section>
      <div className="panel" style={{ marginBottom: '.7rem' }}>
        <div className="eyebrow">Excel historique</div>
        <h3 style={{ marginBottom: '.35rem' }}>Un planning Excel par mois</h3>
        <p className="hint">
          Chaque réservation <strong>confirmée</strong> s'enregistre automatiquement dans le
          planning Excel de son mois (dans la bonne case jour × salle × heure) ; une
          réservation supprimée ou annulée en est retirée. Le 1er de chaque mois, un
          nouveau fichier démarre automatiquement — les mois précédents restent
          téléchargeables ici, avec tous les jours du mois.
        </p>
      </div>

      <div className="panel">
        {months === null ? (
          <div className="empty">Chargement…</div>
        ) : error ? (
          <div className="empty">{error}</div>
        ) : (
          <ul className="excel-months">
            {keys.map(key => {
              const items = months[key] || []
              return (
                <li key={key} className="excel-month-row">
                  <div>
                    <strong>{monthLabelFr(key)}</strong>
                    {key === currentKey && <span className="excel-current-badge">Mois en cours</span>}
                    <div className="hint">{items.length} réservation(s) confirmée(s)</div>
                  </div>
                  <button className="btn small" type="button"
                    onClick={() => exportExcelPlanningForMonth(key, items, adminToast)}>
                    📊 Télécharger l'Excel
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}
