import { getSlotDateTime, getScenarioStory, RESERVATION_KEY } from './scenarios'
import { loadJSON, saveJSON } from './storage'

// Délai minimum (en minutes) avant le début d'une session pour réserver en ligne.
export const MIN_LEAD_MINUTES = 90

// Charge les réservations locales en supprimant automatiquement celles dont
// l'heure de début est déjà passée (elles ne doivent plus apparaître nulle part).
// Retourne uniquement les entrées exploitables (avec date + heure).
export function loadActiveReservations() {
  const list = loadJSON(RESERVATION_KEY, [])
  const now = Date.now()
  const kept = list.filter(r => {
    if (!r) return false
    if (!r.date || !r.time) return true // entrée incomplète : on la laisse telle quelle
    const start = getSlotDateTime(r.date, r.time)
    return !start || start.getTime() > now
  })
  if (kept.length !== list.length) {
    try { saveJSON(RESERVATION_KEY, kept) } catch { /* stockage indisponible */ }
  }
  return kept.filter(r => r.date && r.time)
}

// Indique si un créneau est réservable.
// Un créneau est bloqué si :
//  - une réservation non annulée existe à la même date/heure pour un scénario
//    de la MÊME story (ex. Saw 1 réservé à 11:00 bloque aussi Saw 2 à 11:00) ;
//  - ou s'il commence dans moins de MIN_LEAD_MINUTES (réservation par téléphone).
export function getSlotRestriction(dateValue, scenarioName, slot, reservations) {
  const story = getScenarioStory(scenarioName)
  const match = reservations.find(r => {
    if (String(r.status || 'new').toLowerCase() === 'cancelled') return false
    if (String(r.date || '') !== String(dateValue || '')) return false
    if (String(r.time || '') !== String(slot || '')) return false
    return getScenarioStory(r.scenario) === story
  })
  if (match) return { blocked: true, reason: 'reserved' }
  const slotDate = getSlotDateTime(dateValue, slot)
  if (!slotDate) return { blocked: false, reason: '' }
  const minutesUntil = (slotDate.getTime() - Date.now()) / 60000
  if (minutesUntil <= 0) return { blocked: true, reason: 'past' }
  if (minutesUntil < MIN_LEAD_MINUTES) return { blocked: true, reason: 'too-soon' }
  return { blocked: false, reason: '' }
}
