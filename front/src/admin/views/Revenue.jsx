import { getReservations, estimateBookingRevenue, asNum, formatMoney } from '../store'

function isThisWeek(dateObj) {
  const now = new Date()
  const d = new Date(dateObj)
  const day = (now.getDay() + 6) % 7
  const monday = new Date(now)
  monday.setHours(0, 0, 0, 0)
  monday.setDate(now.getDate() - day)
  const sunday = new Date(monday)
  sunday.setDate(monday.getDate() + 7)
  return d >= monday && d < sunday
}

export default function Revenue() {
  const list = getReservations()
  const now = new Date()
  const today = now.toISOString().slice(0, 10)
  const monthPrefix = today.slice(0, 7)

  let daily = 0, weekly = 0, monthly = 0, giftCards = 0
  const slotMap = {}

  list.forEach(r => {
    const base = estimateBookingRevenue(r)
    const gift = asNum(r.giftCardAmount)
    const total = base + gift
    const dateRaw = r.date || ''

    giftCards += gift
    if (dateRaw === today) daily += total
    if (dateRaw.startsWith(monthPrefix)) monthly += total
    if (dateRaw) {
      const d = new Date(dateRaw + 'T00:00:00')
      if (!Number.isNaN(d.getTime()) && isThisWeek(d)) weekly += total
    }

    const slot = r.time || 'Unknown'
    slotMap[slot] = (slotMap[slot] || 0) + 1
  })

  const top = Object.entries(slotMap).sort((a, b) => b[1] - a[1]).slice(0, 6)

  return (
    <section>
      <div className="kpi-grid">
        <article className="kpi"><h4>Revenus du jour</h4><p><strong>{formatMoney(daily)}</strong></p></article>
        <article className="kpi"><h4>Revenus de la semaine</h4><p><strong>{formatMoney(weekly)}</strong></p></article>
        <article className="kpi"><h4>Revenus du mois</h4><p><strong>{formatMoney(monthly)}</strong></p></article>
        <article className="kpi"><h4>Ventes de chèques-cadeaux</h4><p><strong>{formatMoney(giftCards)}</strong></p></article>
      </div>
      <div className="panel" style={{ marginTop: '.7rem' }}>
        <h3 style={{ marginBottom: '.5rem' }}>Créneaux les plus populaires</h3>
        {!top.length ? (
          <div className="empty">Aucune activité sur les créneaux.</div>
        ) : (
          top.map(([slot, count]) => (
            <div key={slot} className="waiver-row">
              <div><strong>{slot}</strong></div>
              <span className="pill">{count} réservations</span>
            </div>
          ))
        )}
      </div>
    </section>
  )
}
