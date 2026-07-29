// Génération des créneaux horaires — fonctionnalité restaurée de l'ancienne
// version (backend Java : GameSchedule.openTime / closeTime).
//
// L'admin saisit la PREMIÈRE séance, la DERNIÈRE séance et l'intervalle
// (1h30 par défaut) ; le système divise automatiquement la plage en créneaux
// « HH:MM - HH:MM » qui sont enregistrés dans le scénario et affichés tels
// quels côté client (page Réservation + formulaire de réservation).
//
// Exemple : 10:30 → 00:00, intervalle 90 min
//   10:30 - 12:00, 12:00 - 13:30, …, 22:30 - 00:00, 00:00 - 01:30

export const DEFAULT_INTERVAL_MINUTES = 90

// "10:30" → 630 ; null si invalide.
export function timeToMinutes(value) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(value || '').trim())
  if (!m) return null
  const h = parseInt(m[1], 10)
  const min = parseInt(m[2], 10)
  if (h > 23 || min > 59) return null
  return h * 60 + min
}

// 630 → "10:30" (modulo 24 h pour les créneaux passant minuit).
export function minutesToTime(total) {
  const t = ((total % 1440) + 1440) % 1440
  const h = Math.floor(t / 60)
  const m = t % 60
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0')
}

/**
 * Divise la plage [première séance → dernière séance] en créneaux réguliers.
 * `last` est l'heure de DÉBUT de la dernière séance (elle est incluse).
 * Une dernière séance « avant » la première (ex. 00:00 < 10:30) est comprise
 * comme après minuit (+24 h), exactement comme dans l'ancienne version.
 * Retourne un tableau de libellés "HH:MM - HH:MM".
 */
export function generateSlots(first, last, intervalMinutes = DEFAULT_INTERVAL_MINUTES) {
  const start = timeToMinutes(first)
  let end = timeToMinutes(last)
  const step = Math.round(Number(intervalMinutes))
  if (start === null || end === null) return []
  if (!Number.isFinite(step) || step < 15 || step > 720) return []
  if (end < start) end += 1440 // dernière séance après minuit
  const slots = []
  for (let t = start; t <= end && slots.length < 48; t += step) {
    slots.push(minutesToTime(t) + ' - ' + minutesToTime(t + step))
  }
  return slots
}

/**
 * Retrouve (première séance, dernière séance, intervalle) à partir d'une liste
 * de créneaux existante — pour pré-remplir l'éditeur quand on ouvre un
 * scénario enregistré avec l'ancien format.
 */
export function deriveScheduleFromSlots(slots) {
  const list = Array.isArray(slots) ? slots : []
  const starts = list
    .map(s => String(s).split(' - ')[0].trim())
    .map(timeToMinutes)
    .filter(v => v !== null)
  if (!starts.length) {
    return { first: '10:30', last: '00:00', interval: DEFAULT_INTERVAL_MINUTES }
  }
  // Intervalle : durée du premier créneau (début → fin), sinon écart entre
  // les deux premiers débuts, sinon 90 min.
  let interval = DEFAULT_INTERVAL_MINUTES
  const firstParts = String(list[0]).split(' - ')
  const b = timeToMinutes(firstParts[0])
  const e = timeToMinutes((firstParts[1] || '').trim())
  if (b !== null && e !== null) {
    let d = e - b
    if (d <= 0) d += 1440
    if (d >= 15 && d <= 720) interval = d
  } else if (starts.length > 1) {
    let d = starts[1] - starts[0]
    if (d <= 0) d += 1440
    if (d >= 15 && d <= 720) interval = d
  }
  return {
    first: minutesToTime(starts[0]),
    last: minutesToTime(starts[starts.length - 1]),
    interval
  }
}
