import { useMemo, useState } from 'react'

// Données réelles fournies par Reservations.jsx via la prop `data` :
// { 'YYYY-MM-DD': [{ id, client, statut, note }] } où statut est l'une des
// valeurs 'nouvelle' | 'confirmee' | 'annulee' | 'supprimee'.

// Semaine française : lundi en premier.
const DAY_LABELS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']

const STATUTS = [
  { key: 'nouvelle', label: 'Nouvelle' },
  { key: 'confirmee', label: 'Confirmée' },
  { key: 'annulee', label: 'Annulée' },
  { key: 'supprimee', label: 'Supprimée' }
]

function pad2(n) { return String(n).padStart(2, '0') }

// « juillet 2026 » (Intl, aucune dépendance) → « Juillet 2026 ».
function formatMonthFr(date) {
  const s = date.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export default function ReservationsCalendar({ data = {} }) {
  const [monthDate, setMonthDate] = useState(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })
  const [selectedDay, setSelectedDay] = useState('')

  const year = monthDate.getFullYear()
  const month = monthDate.getMonth()

  // Cases de la grille : blancs de tête (semaine commençant lundi) + jours du mois.
  const cells = useMemo(() => {
    const lead = (new Date(year, month, 1).getDay() + 6) % 7
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const out = []
    for (let i = 0; i < lead; i++) out.push(null)
    for (let d = 1; d <= daysInMonth; d++) out.push(d)
    return out
  }, [year, month])

  const dayKey = (d) => year + '-' + pad2(month + 1) + '-' + pad2(d)
  const shiftMonth = (delta) => {
    setMonthDate(new Date(year, month + delta, 1))
    setSelectedDay('')
  }

  const selectedList = selectedDay ? (data[selectedDay] || []) : []

  return (
    <div className="res-calendar">
      <div className="res-cal-head">
        <button className="res-cal-nav" type="button" aria-label="Mois précédent"
          onClick={() => shiftMonth(-1)}>‹</button>
        <span className="res-cal-title">{formatMonthFr(monthDate)}</span>
        <button className="res-cal-nav" type="button" aria-label="Mois suivant"
          onClick={() => shiftMonth(1)}>›</button>
      </div>

      <div className="res-cal-grid">
        {DAY_LABELS.map((l, i) => <span key={'dow' + i} className="res-cal-dow" aria-hidden="true">{l}</span>)}
        {cells.map((d, i) => {
          if (d === null) return <span key={'blank' + i} className="res-cal-blank" />
          const key = dayKey(d)
          const hasData = (data[key] || []).length > 0
          return (
            <button key={key} type="button"
              className={'res-cal-day' + (selectedDay === key ? ' selected' : '')}
              aria-pressed={selectedDay === key}
              onClick={() => setSelectedDay(cur => (cur === key ? '' : key))}>
              {d}
              {hasData && <span className="res-cal-dot" aria-hidden="true" />}
            </button>
          )
        })}
      </div>

      {selectedDay && (
        <div className="res-cal-detail">
          {STATUTS.map(s => {
            const items = selectedList.filter(r => r.statut === s.key)
            return (
              <div key={s.key} className="res-cal-col">
                <div className={'res-cal-col-head ' + s.key}>{s.label} ({items.length})</div>
                {items.length === 0 ? (
                  <div className="res-cal-none">-</div>
                ) : items.map(r => (
                  <article key={r.id} className="res-cal-card">
                    <div className="res-cal-card-id">{r.id}</div>
                    <div className="res-cal-card-client">{r.client}</div>
                    <p className="res-cal-card-note">{r.note}</p>
                  </article>
                ))}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
