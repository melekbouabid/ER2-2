// Couche de données de l'admin React — port fidèle de l'admin d'origine.
// localStorage reste la source de vérité locale (mêmes clés), partagée avec le
// site public (ROOM_SCENARIOS_V2 pilote l'affichage des créneaux côté client).
import { loadJSON, saveJSON } from '../lib/storage'
import { DEFAULT_SCENARIOS, SCENARIO_KEY, RESERVATION_KEY } from '../lib/scenarios'

export const RES_KEY = RESERVATION_KEY
export const ADM_KEY = 'ROOM_ADMINS_V2'
export const SESSION_KEY = 'ROOM_ADMIN_SESSION_V1'
export const EMAIL_TEMPLATE_KEY = 'ROOM_EMAIL_TEMPLATE_V1'
export const NOTIFICATIONS_KEY = 'ROOM_NOTIFICATIONS_V1'
export { SCENARIO_KEY }

/* ── Scénarios ──────────────────────────────────────────────────────────────── */
export function slugify(value) {
  return String(value || '')
    .trim()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'scenario'
}

export function parseList(value) {
  return String(value || '')
    .split(/[,\n]/)
    .map(item => item.trim())
    .filter(Boolean)
}

export function normalizeScenario(item, index) {
  if (!item) return null
  const fallback = item.__noFallback ? {} : (DEFAULT_SCENARIOS[index] || DEFAULT_SCENARIOS[0])
  const useFallback = Boolean(fallback && (!item.id || String(item.id) === String(fallback.id)))
  const fallbackSlots = Array.isArray(fallback.slots) ? fallback.slots : []
  const fallbackAccess = Array.isArray(fallback.access) ? fallback.access : []
  const name = String(item.name || fallback.name || '').trim()
  const slotsSource = Array.isArray(item.slots) ? item.slots.join(', ') : (item.slots || (useFallback ? fallbackSlots.join(', ') : ''))
  const accessSource = Array.isArray(item.access) ? item.access.join(', ') : (item.access || (useFallback ? fallbackAccess.join(', ') : ''))
  const slots = Array.isArray(item.slots) ? item.slots : parseList(slotsSource)
  const access = Array.isArray(item.access) ? item.access : parseList(accessSource)
  const detailId = String(item.detailId || fallback.detailId || '').trim()
  const id = String(item.id || fallback.id || slugify(name)).trim() || slugify(name)
  return {
    id,
    detailId,
    name,
    image: String(item.image || fallback.image || '').trim(),
    players: String(item.players || fallback.players || '').trim(),
    duration: String(item.duration || fallback.duration || '60 min').trim(),
    difficulty: String(item.difficulty || fallback.difficulty || '').trim(),
    successRate: String(item.successRate || fallback.successRate || '').trim(),
    description: String(item.description || fallback.description || '').trim(),
    access,
    bookingName: String(item.bookingName || fallback.bookingName || name).trim() || name,
    detailEyebrow: String(item.detailEyebrow || (useFallback && fallback.detailEyebrow) || '').trim(),
    detailTitle: String(item.detailTitle || (useFallback && fallback.detailTitle) || name.toUpperCase()).trim(),
    detailDescription: String(item.detailDescription || (useFallback && fallback.detailDescription) || item.description || fallback.description || '').trim(),
    pricingHtml: String(item.pricingHtml || (useFallback && fallback.pricingHtml) || '').trim(),
    tags: item.tags || (useFallback && fallback.tags) || { time: '60 min', difficultyClass: 'diff-medium' },
    slots,
    available: item.available !== false,
    // Champ story conservé (blocage des scénarios de la même salle).
    story: item.story || (useFallback ? fallback.story : undefined),
    detailPlayers: String(item.detailPlayers || (useFallback && fallback.detailPlayers) || '').trim(),
    detailDifficulty: String(item.detailDifficulty || (useFallback && fallback.detailDifficulty) || '').trim()
  }
}

export function getScenarios() {
  return loadJSON(SCENARIO_KEY, DEFAULT_SCENARIOS).map(normalizeScenario).filter(Boolean)
}

export function saveScenarios(list) {
  saveJSON(SCENARIO_KEY, list.map((item, index) => normalizeScenario(item, index)).filter(Boolean))
}

export function ensureSeedScenarios() {
  const existing = loadJSON(SCENARIO_KEY, null)
  if (!Array.isArray(existing) || !existing.length) {
    saveJSON(SCENARIO_KEY, DEFAULT_SCENARIOS)
    return
  }
  const normalized = existing.map(normalizeScenario).filter(Boolean)
  if (JSON.stringify(existing) !== JSON.stringify(normalized)) {
    saveJSON(SCENARIO_KEY, normalized)
  }
}

export function getScenarioById(id) {
  return getScenarios().find(item => item.id === id) || null
}

export function bookingNameOf(item) { return item.bookingName || item.name }

// Stories : scénarios partageant la même salle (synchronisé avec le backend).
const SCENARIO_STORY_LABELS = { 'Saw Chapter 1': 'Saw', 'Saw Chapter 2': 'Saw' }
export function getStoryLabel(name) { return SCENARIO_STORY_LABELS[name] || name || '-' }

/* ── Profils locaux (nom, photo — JAMAIS de mot de passe) ───────────────────── */
// L'authentification est exclusivement backend (bcrypt). Le navigateur ne
// stocke que le profil cosmétique (nom affiché, photo) par e-mail.
// Migration : purge les mots de passe éventuellement déposés par les anciennes
// versions dans ROOM_ADMINS_V2 (et l'ancienne clé de session).
export function stripStoredPasswords() {
  try {
    const list = loadJSON(ADM_KEY, [])
    if (Array.isArray(list) && list.some(a => a && a.password !== undefined)) {
      saveJSON(ADM_KEY, list.map(({ password, ...rest }) => rest))
    }
    localStorage.removeItem(SESSION_KEY)
  } catch { /* ignore */ }
}

export function getAdmins() { return loadJSON(ADM_KEY, []) }
export function saveAdmins(list) { saveJSON(ADM_KEY, list) }

export function getUserProfile(email) {
  return getAdmins().find(a => String(a.email).toLowerCase() === String(email).toLowerCase()) || null
}

// Crée ou met à jour le profil local (nom/photo) d'un e-mail.
export function upsertProfile(email, patch) {
  const list = getAdmins()
  const idx = list.findIndex(a => String(a.email).toLowerCase() === String(email).toLowerCase())
  if (idx >= 0) list[idx] = { ...list[idx], ...patch, email: list[idx].email }
  else list.push({ email, ...patch })
  saveAdmins(list)
}

/* ── Réservations (cache local synchronisé avec le backend) ─────────────────── */
export function getReservations() { return loadJSON(RES_KEY, []) }
export function saveReservations(list) { saveJSON(RES_KEY, list) }

/* ── Modèle d'e-mail ────────────────────────────────────────────────────────── */
export const DEFAULT_EMAIL_TEMPLATE = {
  subject: 'Reservation Confirmation - The Room Escape Game',
  body: 'Dear {customerName},\n\nYour reservation has been confirmed!\n\nScenario: {scenarioName}\nDate: {date}\nTime: {time}\nPlayers: {players}\n\nPlease arrive 15 minutes early.\n\nBest regards,\nThe Room Team'
}

export function getEmailTemplate() {
  const existing = loadJSON(EMAIL_TEMPLATE_KEY, null)
  if (!existing) {
    saveJSON(EMAIL_TEMPLATE_KEY, DEFAULT_EMAIL_TEMPLATE)
    return DEFAULT_EMAIL_TEMPLATE
  }
  return existing
}

export function saveEmailTemplate(subject, body) {
  saveJSON(EMAIL_TEMPLATE_KEY, { subject, body })
}

/* ── Notifications (cache local fusionné avec le backend) ───────────────────── */
export function getNotifications() { return loadJSON(NOTIFICATIONS_KEY, []) }
export function saveNotifications(list) { saveJSON(NOTIFICATIONS_KEY, list) }

export const ACTION_META = {
  confirmed: { label: 'Confirmé', color: '#2563eb', bg: 'rgba(37,99,235,.1)', icon: '✅' },
  cancelled: { label: 'Annulé', color: '#ef4444', bg: 'rgba(239,68,68,.1)', icon: '❌' },
  failed: { label: 'Échoué', color: '#dc2626', bg: 'rgba(220,38,38,.1)', icon: '💀' },
  escaped: { label: 'Évadé', color: '#10b981', bg: 'rgba(16,185,129,.1)', icon: '🏆' },
  new: { label: 'Remis à nouveau', color: '#6366f1', bg: 'rgba(99,102,241,.1)', icon: '🆕' },
  deleted: { label: 'Supprimé', color: '#f59e0b', bg: 'rgba(245,158,11,.1)', icon: '🗑️' },
  'manual-reservation': { label: 'Réservation manuelle', color: '#0ea5e9', bg: 'rgba(14,165,233,.1)', icon: '📝' },
  'scenario-override': { label: 'Scénario modifié', color: '#8b5cf6', bg: 'rgba(139,92,246,.1)', icon: '🗓️' },
  maintenance: { label: 'Maintenance', color: '#f97316', bg: 'rgba(249,115,22,.1)', icon: '🧹' },
  'new-reservation': { label: 'Nouvelle réservation', color: '#0ea5e9', bg: 'rgba(14,165,233,.1)', icon: '📩' }
}

/* ── Helpers d'affichage ────────────────────────────────────────────────────── */
export function asNum(v) {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

export function estimateBookingRevenue(r) {
  const players = Math.max(0, asNum(r.players))
  let per = 30
  if (players <= 2) per = 40
  else if (players === 3) per = 35
  return players * per
}

export function isUpcoming(r) {
  if (!r.date) return false
  const d = new Date(r.date + 'T23:59:59')
  if (Number.isNaN(d.getTime())) return false
  return d >= new Date()
}

export function getSpecialNote(r) {
  const notes = []
  if (r.firstTimer) notes.push('First-timer')
  if (r.occasion) notes.push(String(r.occasion))
  if (r.message) notes.push(String(r.message))
  return notes.join(' | ') || '-'
}

export function formatMoney(n) { return asNum(n).toFixed(2) + ' TND' }
export function normalizeText(v) { return String(v || '').toLowerCase().trim() }

export const STATUS_LABELS_FR = { new: 'Nouveau', confirmed: 'Confirmé', escaped: 'Évadé', failed: 'Échoué', cancelled: 'Annulé' }
export function getStatusClass(status) {
  const s = normalizeText(status || 'new')
  return ['new', 'confirmed', 'escaped', 'failed', 'cancelled'].includes(s) ? s : 'new'
}
export function getStatusLabel(status) {
  return STATUS_LABELS_FR[normalizeText(status || 'new')] || (status || 'Nouveau')
}

// Date/heure de début d'une réservation (Date JS), ou null si inconnue.
export function getReservationStart(r) {
  if (r && r.dateTime) {
    const d = new Date(r.dateTime)
    if (!isNaN(d.getTime())) return d
  }
  if (r && r.date && r.time) {
    const start = String(r.time).split(' - ')[0].trim()
    const d2 = new Date(r.date + 'T' + start + ':00')
    if (!isNaN(d2.getTime())) return d2
  }
  return null
}

// Minutes restantes avant le début (négatif si passée), null si inconnue.
export function getMinutesUntilStart(r) {
  const start = getReservationStart(r)
  if (!start) return null
  return (start.getTime() - Date.now()) / 60000
}

// Normalise un numéro pour un lien tel: (les anciens numéros à 8 chiffres
// reçoivent l'indicatif tunisien +216).
export function toTelHref(phone) {
  const p = String(phone || '').replace(/[^\d+]/g, '')
  if (!p) return ''
  if (p[0] === '+') return p
  if (/^\d{8}$/.test(p)) return '+216' + p
  return p
}
