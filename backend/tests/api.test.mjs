// Suite d'intégration de l'API — s'exécute contre le serveur DÉMARRÉ :
//   cd backend && npm test        (serveur attendu sur http://localhost:8081)
//   BASE_URL=https://... npm test (contre un autre environnement)
//
// Chaque test nettoie ce qu'il crée : la suite est rejouable à volonté.
import test from 'node:test'
import assert from 'node:assert/strict'

const B = (process.env.BASE_URL || 'http://localhost:8081') + '/api'

async function api(method, path, body, token) {
  const headers = {}
  if (token) headers.Authorization = 'Bearer ' + token
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const r = await fetch(B + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  })
  let data = null
  try { data = await r.json() } catch { /* réponses non-JSON */ }
  return { code: r.status, body: data }
}

async function superAdminToken() {
  const r = await api('POST', '/auth/login', { email: 'superadmin@gmail.com', password: 'superadmin' })
  assert.equal(r.code, 200, 'login superadmin')
  return r.body.token
}

// Créneau futur unique par appel (évite les collisions entre tests/relances).
let slotSeq = 0
function futureSlot(daysOffset = 90) {
  const d = new Date()
  d.setDate(d.getDate() + daysOffset + Math.floor(slotSeq / 12))
  d.setHours(10 + (slotSeq % 12), 0, 0, 0)
  slotSeq++
  return d
}

function booking(over = {}) {
  return {
    scenarioName: 'Mafia',
    customerName: 'TEST-SUITE',
    customerEmail: 'suite@test.tn',
    customerPhone: '+21691234567',
    numberOfPlayers: 4,
    reservationDateTime: futureSlot().toISOString(),
    notes: 'test-suite',
    ...over
  }
}

async function cleanup(token) {
  const { body: all } = await api('GET', '/reservations', undefined, token)
  const mine = (all || []).filter(r => String(r.customerName).startsWith('TEST-SUITE'))
  await Promise.all(mine.map(r => api('DELETE', '/reservations/' + r.id, undefined, token)))
  const { body: notifs } = await api('GET', '/notifications', undefined, token)
  const nMine = (notifs || []).filter(n => String(n.message).includes('TEST-SUITE'))
  await Promise.all(nMine.map(n => api('DELETE', '/notifications/' + n.id, undefined, token)))
}

/* ── Santé ──────────────────────────────────────────────────────────────────── */
test('GET /api/health : service et base up', async () => {
  const r = await api('GET', '/health')
  assert.equal(r.code, 200)
  assert.equal(r.body.status, 'ok')
  assert.equal(r.body.db, 'up')
})

/* ── Catalogue des scénarios ────────────────────────────────────────────────── */
test('GET /api/scenarios : catalogue public depuis la base', async () => {
  const r = await api('GET', '/scenarios')
  assert.equal(r.code, 200)
  assert.ok(Array.isArray(r.body) && r.body.length >= 6, 'au moins les 6 scénarios par défaut')
  const saw1 = r.body.find(s => s.name === 'Saw Chapter 1')
  assert.ok(saw1, 'Saw Chapter 1 présent')
  assert.equal(saw1.story, 'saw', 'story portée par la base')
  assert.ok(Array.isArray(saw1.slots) && saw1.slots.length > 0, 'créneaux présents')
})

test('PUT/DELETE /api/scenarios : réservé au Super Admin, upsert + suppression', async () => {
  const token = await superAdminToken()
  const sc = { id: 'test-suite-scenario', name: 'Test Suite', slots: ['14:00 - 15:30'], available: true }
  // sans token → 401 ; avec token → OK
  assert.equal((await api('PUT', '/scenarios/test-suite-scenario', sc)).code, 401)
  assert.equal((await api('PUT', '/scenarios/test-suite-scenario', sc, token)).code, 200)
  const list = (await api('GET', '/scenarios')).body
  assert.ok(list.some(s => s.id === 'test-suite-scenario'), 'créé et visible publiquement')
  // validations
  assert.equal((await api('PUT', '/scenarios/x', { name: '', slots: ['a'] }, token)).code, 400, 'nom requis')
  assert.equal((await api('PUT', '/scenarios/x', { name: 'X', slots: [] }, token)).code, 400, 'créneaux requis')
  // suppression
  assert.equal((await api('DELETE', '/scenarios/test-suite-scenario', undefined, token)).code, 200)
  assert.equal((await api('DELETE', '/scenarios/test-suite-scenario', undefined, token)).code, 404, 'déjà supprimé')
})

/* ── Règles de réservation client ───────────────────────────────────────────── */
test('réservation : téléphone invalide → 400 message court', async () => {
  const r = await api('POST', '/reservations', booking({ customerPhone: '+21681234567' }))
  assert.equal(r.code, 400)
  assert.equal(r.body.error, 'Veuillez saisir un numéro valide')
})

test('réservation : date passée → 400', async () => {
  const past = new Date(Date.now() - 3600000).toISOString()
  const r = await api('POST', '/reservations', booking({ reservationDateTime: past }))
  assert.equal(r.code, 400)
})

test('réservation : moins de 90 minutes → 400 « appelez-nous »', async () => {
  const soon = new Date(Date.now() + 45 * 60000).toISOString()
  const r = await api('POST', '/reservations', booking({ reservationDateTime: soon }))
  assert.equal(r.code, 400)
  assert.match(r.body.error, /25 499 810/)
})

test('réservation : joueurs hors bornes ou non numérique → 400', async () => {
  for (const bad of [0, 15, 'abc']) {
    const r = await api('POST', '/reservations', booking({ numberOfPlayers: bad }))
    assert.equal(r.code, 400, 'joueurs=' + bad)
  }
})

test('story : Saw 1 réservé bloque Saw 2 au même créneau, pas Mafia', async () => {
  const token = await superAdminToken()
  const when = futureSlot().toISOString()
  try {
    const a = await api('POST', '/reservations', booking({ scenarioName: 'Saw Chapter 1', reservationDateTime: when }))
    assert.equal(a.code, 201)
    const b = await api('POST', '/reservations', booking({ scenarioName: 'Saw Chapter 2', reservationDateTime: when }))
    assert.equal(b.code, 409, 'même story → bloqué')
    const c = await api('POST', '/reservations', booking({ scenarioName: 'Mafia', reservationDateTime: when }))
    assert.equal(c.code, 201, 'autre story → accepté')
  } finally {
    await cleanup(token)
  }
})

/* ── LE test anti-course : 12 clients simultanés sur LE MÊME créneau ────────── */
test('course critique : 12 réservations simultanées du même créneau → exactement 1 acceptée', async () => {
  const token = await superAdminToken()
  const when = futureSlot().toISOString()
  try {
    const results = await Promise.all(Array.from({ length: 12 }, (_, i) =>
      api('POST', '/reservations', booking({
        scenarioName: i % 2 ? 'Saw Chapter 1' : 'Saw Chapter 2', // même story
        customerName: 'TEST-SUITE-RACE-' + i,
        reservationDateTime: when
      }))
    ))
    const created = results.filter(r => r.code === 201)
    const conflicts = results.filter(r => r.code === 409)
    assert.equal(created.length, 1, 'exactement UNE réservation doit passer')
    assert.equal(conflicts.length, 11, 'les 11 autres doivent recevoir 409')
  } finally {
    await cleanup(token)
  }
})

/* ── Flux admin ─────────────────────────────────────────────────────────────── */
test('admin : auth, rôles et cycle de vie complet d’une réservation', async () => {
  const token = await superAdminToken()
  try {
    assert.equal((await api('GET', '/reservations')).code, 401, 'sans token')
    assert.equal((await api('GET', '/reservations', undefined, 'FAUX')).code, 401, 'token invalide')

    const created = await api('POST', '/reservations', booking())
    assert.equal(created.code, 201)
    const id = created.body.id

    const list = await api('GET', '/reservations', undefined, token)
    assert.ok(list.body.some(r => r.id === id), 'la réservation client apparaît dans l’admin')

    assert.equal((await api('PUT', `/reservations/${id}/status`, { status: 'CONFIRMED' }, token)).code, 200)
    assert.equal((await api('PUT', `/reservations/${id}/status`, { status: 'INVALIDE' }, token)).code, 400)
    assert.equal((await api('PUT', '/reservations/999999/status', { status: 'CONFIRMED' }, token)).code, 404)
    assert.equal((await api('PUT', `/reservations/${id}/status`, { status: 'CANCELLED', reason: 'motif TEST-SUITE' }, token)).code, 200)

    const notifs = await api('GET', '/notifications', undefined, token)
    assert.ok(notifs.body.some(n => String(n.message).includes('motif TEST-SUITE')), 'motif du refus dans la notification')
  } finally {
    await cleanup(token)
  }
})

test('admin : création manuelle CONFIRMED, <90 min autorisé, mêmes règles sinon', async () => {
  const token = await superAdminToken()
  try {
    const soon = new Date(Date.now() + 40 * 60000).toISOString()
    const r = await api('POST', '/reservations/manual', {
      firstName: 'TEST-SUITE', lastName: 'Manuel', customerEmail: 'm@test.tn',
      customerPhone: '+21699999999', scenarioName: 'Guantánamo',
      reservationDateTime: soon, numberOfPlayers: 5
    }, token)
    assert.equal(r.code, 201, '<90 min accepté pour un admin')
    assert.equal(r.body.status, 'CONFIRMED')
    const bad = await api('POST', '/reservations/manual', {
      firstName: 'X', lastName: 'Y', customerEmail: 'pas-un-email',
      customerPhone: '+21699999999', scenarioName: 'Mafia',
      reservationDateTime: futureSlot().toISOString(), numberOfPlayers: 2
    }, token)
    assert.equal(bad.code, 400, 'e-mail invalide refusé')
  } finally {
    await cleanup(token)
  }
})

test('admin : gestion des comptes — garde-fous', async () => {
  const token = await superAdminToken()
  const created = await api('POST', '/admins', { email: 'test-suite@theroom.tn', password: 'secret123', role: 'ADMIN' }, token)
  assert.equal(created.code, 201)
  try {
    const login = await api('POST', '/auth/login', { email: 'test-suite@theroom.tn', password: 'secret123' })
    assert.equal(login.code, 200, 'le nouvel admin peut se connecter (bcrypt en base)')
    assert.equal(login.body.role, 'ADMIN')
    assert.equal((await api('GET', '/admins', undefined, login.body.token)).code, 403, 'simple ADMIN → 403')
    assert.equal((await api('POST', '/admins', { email: 'x@y.tn', password: '123' }, token)).code, 400, 'mot de passe court refusé')
    const list = (await api('GET', '/admins', undefined, token)).body
    const sa = list.find(a => a.email === 'superadmin@gmail.com')
    assert.equal((await api('DELETE', '/admins/' + sa.id, undefined, token)).code, 400, 'compte par défaut protégé')
  } finally {
    const list = (await api('GET', '/admins', undefined, token)).body
    const me = list.find(a => a.email === 'test-suite@theroom.tn')
    if (me) await api('DELETE', '/admins/' + me.id, undefined, token)
  }
})

test('notifications : read-all persiste en base', async () => {
  const token = await superAdminToken()
  await api('POST', '/notifications', { type: 'action', action: 'confirmed', message: 'TEST-SUITE read-all' }, token)
  assert.equal((await api('PUT', '/notifications/read-all', undefined, token)).code, 200)
  const after = (await api('GET', '/notifications', undefined, token)).body
  assert.equal(after.filter(n => !n.read).length, 0, 'plus aucune non-lue')
  await cleanup(token)
})

/* ── Robustesse ─────────────────────────────────────────────────────────────── */
test('robustesse : JSON malformé → 400, route inconnue → 404, injection SQL inoffensive', async () => {
  const raw = await fetch(B + '/reservations', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"broken": '
  })
  assert.equal(raw.status, 400, 'JSON malformé')
  assert.equal((await api('GET', '/route-inconnue')).code, 404)

  const token = await superAdminToken()
  try {
    const inj = await api('POST', '/reservations', booking({
      customerName: "TEST-SUITE'); DROP TABLE reservations;--"
    }))
    assert.equal(inj.code, 201, 'traitée comme simple texte')
    const still = await api('GET', '/reservations', undefined, token)
    assert.equal(still.code, 200, 'table intacte')
  } finally {
    await cleanup(token)
  }
})
