import { useState, useEffect, useRef } from 'react'
import { useApp } from '../contexts/AppContext'
import T from '../lib/translations'
import { loadScenarios, getSlotTimeLabel, isoDate } from '../lib/scenarios'
import { getSlotRestriction, loadActiveReservations } from '../lib/reservations'

export default function BookingPage() {
  const { openModal, lang } = useApp()
  const t = T[lang] || T.fr
  const today = isoDate(new Date())
  const [selectedDate, setSelectedDate] = useState(today)
  // Overrides du jour (disponibilité / horaires définis par l'admin sur une
  // plage de dates) — indexés par nom de scénario.
  const [overrides, setOverrides] = useState({})
  // Grand message d'avertissement centré, affiché au clic sur un créneau bloqué.
  const [alertMsg, setAlertMsg] = useState('')
  const alertTimer = useRef(null)
  const scenarios = loadScenarios()
  const reservations = loadActiveReservations()

  useEffect(() => () => { if (alertTimer.current) clearTimeout(alertTimer.current) }, [])

  // Affiche le message central quelques secondes puis l'efface automatiquement.
  const showCenterAlert = (msg) => {
    setAlertMsg(msg)
    if (alertTimer.current) clearTimeout(alertTimer.current)
    alertTimer.current = setTimeout(() => { setAlertMsg(''); alertTimer.current = null }, 4000)
  }

  const restrictionMessage = (reason) => {
    if (reason === 'reserved') return t.bookingReservedMessage
    if (reason === 'past') return t.bookingPastMessage
    if (reason === 'too-soon') return t.bookingTooSoonMessage
    return ''
  }

  useEffect(() => {
    let cancelled = false
    fetch('/api/scenarios/overrides?date=' + selectedDate)
      .then(r => (r.ok ? r.json() : []))
      .then(list => { if (!cancelled) setOverrides(Object.fromEntries(list.map(o => [o.scenarioName, o]))) })
      .catch(() => { if (!cancelled) setOverrides({}) })
    return () => { cancelled = true }
  }, [selectedDate])

  const shiftDate = (days) => {
    const d = new Date(selectedDate + 'T00:00:00')
    d.setDate(d.getDate() + days)
    const next = isoDate(d)
    if (next >= today) setSelectedDate(next)
  }

  const handleSlotClick = (scenarioName, time) => {
    const r = getSlotRestriction(selectedDate, scenarioName, time, reservations)
    if (r.blocked) { showCenterAlert(restrictionMessage(r.reason)); return }
    if (alertTimer.current) { clearTimeout(alertTimer.current); alertTimer.current = null }
    setAlertMsg('')
    openModal(scenarioName, time)
  }

  const scroll = (targetId, dir) => {
    const el = document.getElementById(targetId)
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: 'smooth' })
  }

  return (
    <section className="page active" id="page-booking">
      {/* Grand message d'avertissement centré au milieu de l'écran. */}
      {alertMsg && (
        <div className="slot-warning-overlay" role="alert" aria-live="assertive">
          <div className="slot-warning-box">
            <button className="slot-warning-close" type="button" aria-label="Fermer"
              onClick={() => { if (alertTimer.current) { clearTimeout(alertTimer.current); alertTimer.current = null } setAlertMsg('') }}>×</button>
            <span className="slot-warning-icon" aria-hidden="true">⏳</span>
            <span>{alertMsg}</span>
          </div>
        </div>
      )}
      <div className="booking-page">
        <div className="container">
          <div className="booking-header">
            <h2 className="booking-title">{t.bookTitle}</h2>
            <div className="date-bar">
              <button className="date-btn" type="button" onClick={() => shiftDate(-1)} aria-label={lang === 'en' ? 'Previous day' : 'Jour précédent'}>◀</button>
              <input
                id="reservation-date"
                type="date"
                min={today}
                value={selectedDate}
                onChange={e => setSelectedDate(e.target.value)}
              />
              <button className="date-btn" type="button" onClick={() => shiftDate(1)} aria-label={lang === 'en' ? 'Next day' : 'Jour suivant'}>▶</button>
            </div>
          </div>

          <div className="booking-carousel-wrap">
            <div className="h-scroll-controls" aria-hidden="true">
              <button className="h-scroll-btn" type="button" onClick={() => scroll('booking-scroll', -1)}>&#8249;</button>
              <button className="h-scroll-btn" type="button" onClick={() => scroll('booking-scroll', 1)}>&#8250;</button>
            </div>
            <div className="booking-grid" id="booking-scroll">
              {scenarios.map((sc) => {
                const o = overrides[sc.bookingName || sc.name]
                const available = o && typeof o.available === 'boolean' ? o.available : sc.available !== false
                const daySlots = (o && Array.isArray(o.slots) && o.slots.length) ? o.slots : (sc.slots || [])
                return (
                  <article key={sc.id} className={`slot-card${available ? '' : ' slot-card-unavailable'}`}>
                    <img src={sc.image} alt={sc.name} />
                    <div className="slot-body">
                      <h3 className="slot-title">{sc.name}</h3>
                      <p className="slot-players">{sc.players}</p>
                      <div className="scenario-badges" style={{ justifyContent: 'center', marginBottom: '.75rem' }}>
                        <span className="pill">{available ? t.available : t.unavailable}</span>
                      </div>
                      <ul className="slot-times">
                        {daySlots.map(slot => {
                          const r = getSlotRestriction(selectedDate, sc.bookingName || sc.name, slot, reservations)
                          // Créneau dont l'heure est passée : masqué complètement
                          // (il ne sert plus à rien de l'afficher).
                          if (r.reason === 'past') return null
                          const isReserved = r.reason === 'reserved'
                          const isTooSoon = r.reason === 'too-soon'
                          const label = getSlotTimeLabel(slot)
                          return (
                            <li key={slot}>
                              <button
                                className={`slot-btn${isReserved ? ' reserved' : isTooSoon ? ' pending' : ''}`}
                                type="button"
                                disabled={isReserved || !available}
                                title={isReserved ? t.bookingReservedMessage : isTooSoon ? t.bookingTooSoonMessage : undefined}
                                onClick={() => available && handleSlotClick(sc.bookingName || sc.name, slot)}
                              >
                                {label}{isTooSoon && <span aria-hidden="true"> 📞</span>}
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                    </div>
                  </article>
                )
              })}
            </div>
          </div>

          <div className="booking-legend">
            <span className="legend-item"><span className="legend-dot available"></span><span>{t.available}</span></span>
            <span className="legend-item"><span className="legend-dot pending"></span><span>{t.pending}</span></span>
            <span className="legend-item"><span className="legend-dot reserved"></span><span>{t.reserved}</span></span>
          </div>
        </div>
      </div>
    </section>
  )
}
