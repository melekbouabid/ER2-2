// Test de charge : simule N visiteurs SIMULTANÉS avec un parcours réaliste.
//
//   cd backend && npm run test:load          → 60 utilisateurs (défaut)
//   USERS=200 npm run test:load              → 200 utilisateurs
//   BASE_URL=https://monsite.com USERS=100 npm run test:load   → contre la prod
//
// Parcours de chaque visiteur virtuel :
//   1. charge la page d'accueil (HTML)
//   2. charge le catalogue des scénarios (API)
//   3. consulte les disponibilités d'un jour (page Réservation)
//   4. un visiteur sur trois réserve un créneau (écriture en base)
// Le script mesure le taux de réussite et les latences, vérifie la santé du
// serveur après l'assaut, puis SUPPRIME toutes les données qu'il a créées.
const BASE = process.env.BASE_URL || 'http://localhost:8081'
const USERS = Math.max(1, parseInt(process.env.USERS) || 60)

const results = { pages: [], catalog: [], overrides: [], bookings: [] }

function record(bucket, ms, ok) { results[bucket].push({ ms, ok }) }

function stats(list) {
  const s = list.map(r => r.ms).sort((a, b) => a - b)
  const ok = list.filter(r => r.ok).length
  const p = q => (s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : 0)
  return {
    ok, total: list.length,
    med: Math.round(p(0.5)), p95: Math.round(p(0.95)), max: Math.round(p(1))
  }
}

async function hit(bucket, url, options) {
  const t0 = performance.now()
  try {
    const r = await fetch(url, options)
    record(bucket, performance.now() - t0, r.ok || r.status === 409)
    return r
  } catch {
    record(bucket, performance.now() - t0, false)
    return null
  }
}

// Parcours d'un visiteur. `i` sert à générer des créneaux uniques.
async function visitor(i) {
  await hit('pages', BASE + '/')
  await hit('catalog', BASE + '/api/scenarios')
  const day = new Date()
  day.setDate(day.getDate() + 7 + (i % 14))
  const dateStr = day.toISOString().slice(0, 10)
  await hit('overrides', BASE + `/api/scenarios/overrides?date=${dateStr}`)

  // 1 visiteur sur 3 réserve — créneau unique par visiteur (jours 120+).
  if (i % 3 === 0) {
    const d = new Date()
    d.setDate(d.getDate() + 120 + Math.floor(i / 12))
    d.setHours(10 + (i % 12), 0, 0, 0)
    await hit('bookings', BASE + '/api/reservations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        scenarioName: 'Mafia',
        customerName: 'CHARGE-' + i,
        customerEmail: 'charge' + i + '@test.tn',
        customerPhone: '+2169' + String(2000000 + i).slice(-7),
        numberOfPlayers: 2 + (i % 8),
        reservationDateTime: d.toISOString(),
        notes: 'test de charge'
      })
    })
  }
}

console.log(`\n🔥 Assaut : ${USERS} visiteurs SIMULTANÉS sur ${BASE}\n`)
const t0 = performance.now()
await Promise.all(Array.from({ length: USERS }, (_, i) => visitor(i)))
const wall = Math.round(performance.now() - t0)

// ── Rapport ───────────────────────────────────────────────────────────────────
const rows = [
  ['Page d\'accueil', stats(results.pages)],
  ['Catalogue scénarios', stats(results.catalog)],
  ['Disponibilités', stats(results.overrides)],
  ['Réservations (écriture)', stats(results.bookings)]
]
let allOk = true
console.log('endpoint                    réussies   médiane   p95      max')
for (const [name, s] of rows) {
  if (s.ok !== s.total) allOk = false
  console.log(
    name.padEnd(28) +
    `${s.ok}/${s.total}`.padEnd(11) +
    `${s.med} ms`.padEnd(10) + `${s.p95} ms`.padEnd(9) + `${s.max} ms`
  )
}
console.log(`\nDurée totale de l'assaut : ${wall} ms`)

// ── Santé après l'assaut + nettoyage ─────────────────────────────────────────
const health = await (await fetch(BASE + '/api/health')).json().catch(() => ({}))
console.log(`Santé après l'assaut : ${health.status === 'ok' ? 'OK (db up)' : 'DÉGRADÉE ⚠️'}`)

try {
  const login = await (await fetch(BASE + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'superadmin@gmail.com', password: 'superadmin' })
  })).json()
  const h = { Authorization: 'Bearer ' + login.token }
  const all = await (await fetch(BASE + '/api/reservations', { headers: h })).json()
  const mine = all.filter(r => String(r.customerName).startsWith('CHARGE-'))
  for (let i = 0; i < mine.length; i += 20) {
    await Promise.all(mine.slice(i, i + 20).map(r =>
      fetch(BASE + '/api/reservations/' + r.id, { method: 'DELETE', headers: h })))
  }
  const notifs = await (await fetch(BASE + '/api/notifications', { headers: h })).json()
  const nMine = notifs.filter(n => String(n.message).includes('CHARGE-'))
  for (let i = 0; i < nMine.length; i += 20) {
    await Promise.all(nMine.slice(i, i + 20).map(n =>
      fetch(BASE + '/api/notifications/' + n.id, { method: 'DELETE', headers: h })))
  }
  console.log(`Nettoyage : ${mine.length} réservation(s) + ${nMine.length} notification(s) de test supprimées`)
} catch {
  console.log('Nettoyage impossible (identifiants admin ?) — supprimez les réservations CHARGE-* à la main.')
}

const verdict = allOk && health.status === 'ok'
console.log(`\n${verdict ? '✅ VERDICT : le site tient ' + USERS + ' visiteurs simultanés sans erreur.' : '❌ VERDICT : des erreurs sont survenues — voir ci-dessus.'}\n`)
process.exit(verdict ? 0 : 1)
