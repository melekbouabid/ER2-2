require('dotenv').config();

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');
const path = require('path');
const nodemailer = require('nodemailer');

// ── Config ────────────────────────────────────────────────────────────────────
const EMAIL_USER = process.env.EMAIL_USER || 'your_email@gmail.com';
const EMAIL_PASS = process.env.EMAIL_PASS || 'your_app_password';
const EMAIL_FROM = process.env.EMAIL_FROM || '"The Room Escape Game" <your_email@gmail.com>';
const PORT       = parseInt(process.env.PORT) || 8081;
const JWT_SECRET = process.env.JWT_SECRET || 'change_this_secret_before_deploying';
const JWT_EXPIRES = '24h';

const mailer = nodemailer.createTransport({
  service: 'gmail',
  auth: { user: EMAIL_USER, pass: EMAIL_PASS }
});

const app = express();
const SERVE_FRONTEND = process.env.SERVE_FRONTEND !== 'false';

// ── Headers de sécurité (helmet) ──────────────────────────────────────────────
// CSP calibrée sur les besoins réels du site : polices Google, jsPDF (cdnjs),
// carte Google Maps (iframe), images data:/blob: (aperçus de scénarios).
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", 'https://cdnjs.cloudflare.com'],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'blob:'],
      mediaSrc: ["'self'"],
      frameSrc: ['https://www.google.com'],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"]
    }
  },
  // L'iframe Google Maps est incompatible avec COEP strict.
  crossOriginEmbedderPolicy: false
}));

// ── CORS ──────────────────────────────────────────────────────────────────────
// In production set ALLOWED_ORIGINS=https://yoursite.com in .env
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '')
  .split(',').map(s => s.trim()).filter(Boolean);

app.use(cors({
  origin: (origin, cb) => {
    if (!origin) return cb(null, true);
    if (ALLOWED_ORIGINS.length && ALLOWED_ORIGINS.includes(origin)) return cb(null, true);
    if (!ALLOWED_ORIGINS.length && /^https?:\/\/localhost(:\d+)?$/.test(origin)) return cb(null, true);
    cb(new Error('CORS: origin not allowed — set ALLOWED_ORIGINS in .env'));
  },
  credentials: true
}));
app.use(express.json({ limit: '4mb' }));

// ── Static files ──────────────────────────────────────────────────────────────
// En Docker, les fronts user/admin sont servis par leurs propres conteneurs.
// On garde la capacité de servir front/dist en local quand SERVE_FRONTEND != false.
if (SERVE_FRONTEND) {
  // Serve ONLY the built React app (front/dist). admin.html and all assets are
  // copied into dist/ at build time from front/public — never expose server code.
  const FRONT_DIST = path.join(__dirname, '..', 'front', 'dist');
  app.use(express.static(FRONT_DIST));

  // URL propre pour le tableau de bord React : /admin → dist/admin.html.
  app.get(['/admin', '/admin/'], (req, res) => {
    res.sendFile(path.join(FRONT_DIST, 'admin.html'), err => {
      if (err) res.status(503).send('Frontend not built. Run "npm run build" in front/.');
    });
  });
}

// ── Database ──────────────────────────────────────────────────────────────────
const pool = new Pool({
  host:     process.env.DB_HOST || 'localhost',
  port:     parseInt(process.env.DB_PORT) || 5433,
  database: process.env.DB_NAME || 'escape_room',
  user:     process.env.DB_USER || 'postgres',
  password: process.env.DB_PASS || 'postgres123'
});

// Un client inactif du pool peut émettre 'error' (redémarrage/coupure de
// PostgreSQL) : sans ce handler, l'événement non capté FAIT CRASHER le
// process. On journalise ; les requêtes suivantes rouvrent une connexion.
pool.on('error', (err) => {
  console.error('PostgreSQL pool error (connexion perdue ?):', err.message);
});

// Filets de sécurité process : journaliser au lieu de mourir silencieusement.
process.on('unhandledRejection', (err) => {
  console.error('Unhandled rejection:', err && err.message ? err.message : err);
});
process.on('uncaughtException', (err) => {
  console.error('Uncaught exception:', err && err.stack ? err.stack : err);
});

// ── Booking rules ─────────────────────────────────────────────────────────────
// Scénarios regroupés par "story" : un créneau réservé dans un scénario bloque
// le même créneau dans tous les scénarios de la même story (même salle/props).
// La story vient du catalogue EN BASE (champ data->story), rechargé en cache
// mémoire après chaque écriture — plus aucune table de correspondance codée en dur.
let scenarioCache = [];
async function reloadScenarioCache() {
  const { rows } = await pool.query('SELECT id, position, data FROM scenarios ORDER BY position, id');
  scenarioCache = rows.map(r => ({ ...r.data, id: r.id, __position: r.position }));
}
function getScenarioStory(name) {
  const n = String(name || '');
  const sc = scenarioCache.find(s => s.bookingName === n || s.name === n);
  return (sc && sc.story) || n;
}

// Numéros de téléphone : la Tunisie (+216) garde sa règle stricte (8 chiffres
// commençant par 9, 4, 2 ou 5) ; les autres pays sont acceptés au format
// international E.164 (+indicatif puis 7 à 15 chiffres). La liste des pays
// proposés au client est dans front/src/lib/phone.js.
const TN_PHONE_REGEX = /^\+216[9425]\d{7}$/;
const INTL_PHONE_REGEX = /^\+\d{7,15}$/;
const PHONE_ERROR = 'Veuillez saisir un numéro valide';
function isValidCustomerPhone(phone) {
  if (phone.startsWith('+216')) return TN_PHONE_REGEX.test(phone);
  return INTL_PHONE_REGEX.test(phone);
}

// ── Helpers date (heure locale du serveur) ────────────────────────────────────
function pad2(n) { return String(n).padStart(2, '0'); }
function localDateStr(d) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }
function formatDateFr(d) { return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`; }
function formatTimeFr(d) { return `${pad2(d.getHours())}h${pad2(d.getMinutes())}`; }

// ── E-mails automatiques (confirmation / refus) ───────────────────────────────
// Envoyés quand une réservation est confirmée ou refusée, et à la création
// manuelle par un admin. L'échec d'envoi est journalisé mais ne bloque jamais
// l'opération (le statut est déjà enregistré).
function firstNameOf(fullName) {
  return String(fullName || '').trim().split(/\s+/)[0] || 'client';
}

async function sendStatusEmail(reservation, kind, reason) {
  const to = String(reservation.customer_email || '').trim();
  if (!to || !to.includes('@')) return false;
  const prenom = firstNameOf(reservation.customer_name);
  const d = reservation.reservation_date_time ? new Date(reservation.reservation_date_time) : null;
  const hasDate = d && !isNaN(d.getTime());

  let subject, body;
  if (kind === 'CONFIRMED') {
    subject = 'Réservation confirmée — The Room Escape Game';
    body = `Bonjour ${prenom},\n\n`
      + `Votre réservation a été confirmée.\n\n`
      + (hasDate ? `Nous vous attendons le ${formatDateFr(d)} à ${formatTimeFr(d)}.\n\n` : '')
      + (reservation.scenario_name ? `Scénario : ${reservation.scenario_name}\n\n` : '')
      + `Merci de votre confiance.\n\nThe Room — Escape Game`;
  } else {
    subject = 'Votre réservation — The Room Escape Game';
    body = `Bonjour ${prenom},\n\n`
      + `Nous sommes désolés.\n\n`
      + `Votre réservation n'a pas pu être confirmée.\n\n`
      + (reason ? `Motif : ${String(reason).trim()}\n\n` : '')
      + `Pour toute question, veuillez nous contacter.\n\nThe Room — Escape Game`;
  }

  try {
    await mailer.sendMail({ from: EMAIL_FROM, to, subject, text: body });
    console.log(`E-mail ${kind} envoyé à ${to} (réservation ${reservation.id}).`);
    return true;
  } catch (err) {
    console.error(`E-mail ${kind} non envoyé à ${to}:`, err.message);
    return false;
  }
}

// ── Validation partagée des réservations ─────────────────────────────────────
// Utilisée par la réservation client ET la création manuelle admin, pour
// garantir exactement les mêmes règles partout.
// Retourne { when } si tout est valide, sinon { status, error }.
// Délai minimal (minutes) avant la séance pour une réservation EN LIGNE :
// en dessous, le client doit appeler (même règle que le frontend). La création
// manuelle par un admin n'y est pas soumise (l'admin gère l'appel lui-même).
const MIN_LEAD_MINUTES = 90;

async function validateBookingRules({ customerPhone, reservationDateTime, scenarioName, minLeadMinutes = 0 }) {
  const phone = String(customerPhone || '').trim();
  if (!isValidCustomerPhone(phone)) return { status: 400, error: PHONE_ERROR };

  const when = new Date(reservationDateTime || '');
  if (isNaN(when.getTime())) return { status: 400, error: 'Date de réservation invalide.' };
  if (when.getTime() < Date.now()) return { status: 400, error: 'Ce créneau est déjà passé.' };
  if (minLeadMinutes > 0 && when.getTime() - Date.now() < minLeadMinutes * 60000) {
    return { status: 400, error: 'Pour réserver ce créneau, vous devez nous appeler au 25 499 810.' };
  }

  // Overrides par plage de dates : disponibilité / horaires spécifiques du jour.
  const { rows: ov } = await pool.query(
    'SELECT available, slots FROM scenario_overrides WHERE scenario_name = $1 AND date = $2',
    [scenarioName || '', localDateStr(when)]
  );
  const override = ov[0];
  if (override) {
    if (override.available === false) {
      return { status: 400, error: 'Ce scénario est indisponible à cette date.' };
    }
    if (Array.isArray(override.slots) && override.slots.length) {
      const hhmm = pad2(when.getHours()) + ':' + pad2(when.getMinutes());
      const allowed = override.slots.some(s => String(s).split(' - ')[0].trim() === hhmm);
      if (!allowed) return { status: 400, error: "Cet horaire n'est pas disponible à cette date." };
    }
  }

  return { when, phone };
}

// ── Insertion ATOMIQUE d'une réservation ──────────────────────────────────────
// La vérification du conflit de story et l'insertion se font dans UNE
// transaction protégée par un verrou consultatif (pg_advisory_xact_lock) sur la
// clé (story + créneau) : deux clients qui réservent le même créneau à la même
// milliseconde sont sérialisés — un seul passe, l'autre reçoit 409.
// Le verrou est libéré automatiquement au COMMIT/ROLLBACK.
async function createReservationAtomic({ customerName, customerEmail, customerPhone, scenarioName, players, when, notes, status }) {
  const story = getScenarioStory(scenarioName);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
      [story + '|' + when.toISOString()]
    );
    const { rows: clashes } = await client.query(
      `SELECT scenario_name FROM reservations
       WHERE reservation_date_time = $1 AND status <> 'CANCELLED'`,
      [when]
    );
    if (clashes.some(c => getScenarioStory(c.scenario_name) === story)) {
      await client.query('ROLLBACK');
      return { conflict: true };
    }
    const { rows } = await client.query(
      `INSERT INTO reservations
         (customer_name, customer_email, customer_phone, scenario_name,
          number_of_players, reservation_date_time, notes, status, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW()) RETURNING *`,
      [customerName, customerEmail, customerPhone, scenarioName, players, when, notes, status]
    );
    await client.query('COMMIT');
    return { row: rows[0] };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

// ── Login rate limiter (max 10 attempts / minute per IP) ──────────────────────
const loginAttempts = new Map();
function checkRateLimit(ip) {
  const now = Date.now();
  const attempts = (loginAttempts.get(ip) || []).filter(t => now - t < 60000);
  if (attempts.length >= 10) return false;
  attempts.push(now);
  loginAttempts.set(ip, attempts);
  return true;
}
// Purge périodique des IP inactives : la Map ne grossit pas indéfiniment.
setInterval(() => {
  const cutoff = Date.now() - 60000;
  for (const [ip, times] of loginAttempts) {
    if (!times.some(t => t > cutoff)) loginAttempts.delete(ip);
  }
}, 10 * 60 * 1000);

// ── DB init ───────────────────────────────────────────────────────────────────
async function initDB() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS admins (
      id SERIAL PRIMARY KEY,
      email VARCHAR(255) UNIQUE NOT NULL,
      password VARCHAR(255) NOT NULL,
      role VARCHAR(50) NOT NULL DEFAULT 'ADMIN',
      name VARCHAR(255),
      photo TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS notifications (
      id SERIAL PRIMARY KEY,
      type VARCHAR(100) NOT NULL DEFAULT 'action',
      action VARCHAR(100),
      message TEXT NOT NULL,
      admin_email VARCHAR(255),
      reservation_id VARCHAR(255),
      customer_name VARCHAR(255),
      scenario_name VARCHAR(255),
      read BOOLEAN DEFAULT false,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  // Réglages applicatifs clé/valeur (ex. e-mail de l'export mensuel des
  // notifications, marqueur du dernier export effectué).
  await pool.query(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key VARCHAR(100) PRIMARY KEY,
      value TEXT
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS reservations (
      id SERIAL PRIMARY KEY,
      customer_name VARCHAR(255) NOT NULL,
      customer_email VARCHAR(255),
      customer_phone VARCHAR(100),
      scenario_name VARCHAR(255),
      number_of_players INT DEFAULT 1,
      reservation_date_time TIMESTAMPTZ,
      notes TEXT,
      status VARCHAR(50) DEFAULT 'PENDING',
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ
    )
  `);
  await pool.query(`ALTER TABLE reservations ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ`);

  // La base peut contenir une table « scenarios » héritée de l'ancien backend
  // Java (colonnes différentes). Si elle n'a pas notre colonne « data », on la
  // renomme au lieu de la casser — migration idempotente.
  const { rows: scnCols } = await pool.query(
    "SELECT column_name FROM information_schema.columns WHERE table_name = 'scenarios'"
  );
  if (scnCols.length && !scnCols.some(c => c.column_name === 'data')) {
    await pool.query('ALTER TABLE scenarios RENAME TO scenarios_legacy_java');
    console.log('Ancienne table scenarios (backend Java) écartée → scenarios_legacy_java.');
  }

  // Catalogue des scénarios : la BASE est la source de vérité (le localStorage
  // des navigateurs n'est qu'un cache). data = objet scénario complet (JSONB).
  await pool.query(`
    CREATE TABLE IF NOT EXISTS scenarios (
      id TEXT PRIMARY KEY,
      position INT NOT NULL DEFAULT 0,
      data JSONB NOT NULL,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
  // Auto-réparation : complète les colonnes manquantes d'une table créée par
  // une version antérieure (migration idempotente, ne touche pas aux données).
  await pool.query('ALTER TABLE scenarios ADD COLUMN IF NOT EXISTS position INT NOT NULL DEFAULT 0');
  await pool.query('ALTER TABLE scenarios ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW()');
  const scenarioDefaults = require('./default-scenarios.json');
  const { rowCount: scnCount } = await pool.query("SELECT 1 FROM scenarios WHERE data IS NOT NULL LIMIT 1");
  if (scnCount === 0) {
    for (let i = 0; i < scenarioDefaults.length; i++) {
      await pool.query(
        'INSERT INTO scenarios (id, position, data) VALUES ($1,$2,$3) ON CONFLICT (id) DO NOTHING',
        [scenarioDefaults[i].id, i, JSON.stringify(scenarioDefaults[i])]
      );
    }
    console.log('Seeded ' + scenarioDefaults.length + ' default scenarios.');
  }
  // Auto-réparation : restaure la « story » (blocage même salle) si une
  // ancienne version l'a perdue en enregistrant depuis l'admin.
  for (const d of scenarioDefaults) {
    if (!d.story) continue;
    await pool.query(
      `UPDATE scenarios SET data = jsonb_set(data, '{story}', to_jsonb($2::text))
       WHERE (id = $1 OR data->>'name' = $3) AND (data->>'story') IS NULL`,
      [d.id, d.story, d.name]
    );
  }
  await reloadScenarioCache();

  // Overrides de scénarios par date : disponibilité et/ou horaires spécifiques
  // appliqués par le Super Admin sur une plage de dates.
  await pool.query(`
    CREATE TABLE IF NOT EXISTS scenario_overrides (
      id SERIAL PRIMARY KEY,
      scenario_name VARCHAR(255) NOT NULL,
      date DATE NOT NULL,
      available BOOLEAN,
      slots JSONB,
      updated_at TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE (scenario_name, date)
    )
  `);

  // Archive des réservations CONFIRMÉES : alimente le planning Excel mensuel
  // (« Excel historique »). Les lignes survivent à la purge automatique des
  // réservations passées — c'est ce qui permet de retélécharger les mois écoulés.
  await pool.query(`
    CREATE TABLE IF NOT EXISTS archived_reservations (
      id SERIAL PRIMARY KEY,
      reservation_id INTEGER UNIQUE,
      customer_name VARCHAR(255),
      customer_phone VARCHAR(64),
      customer_email VARCHAR(255),
      scenario_name VARCHAR(255),
      number_of_players INTEGER,
      reservation_date_time TIMESTAMPTZ NOT NULL,
      notes TEXT,
      archived_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  const { rowCount } = await pool.query('SELECT 1 FROM admins LIMIT 1');
  if (rowCount === 0) {
    const hash1 = await bcrypt.hash('superadmin', 10);
    const hash2 = await bcrypt.hash('admin', 10);
    await pool.query(
      'INSERT INTO admins (email, password, role, name) VALUES ($1,$2,$3,$4), ($5,$6,$7,$8)',
      ['superadmin@gmail.com', hash1, 'SUPER_ADMIN', 'Super Admin',
       'admin@gmail.com',      hash2, 'ADMIN',       'Admin']
    );
    console.log('Seeded default admins.');
  }
}

// ── Auth middleware ───────────────────────────────────────────────────────────
function requireAuth(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return res.status(401).json({ error: 'Unauthorized' });
  try {
    req.user = jwt.verify(auth.slice(7), JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
}

// Certaines actions sont réservées au Super Admin (overrides de scénarios…).
function requireSuperAdmin(req, res, next) {
  if (req.user && req.user.role === 'SUPER_ADMIN') return next();
  res.status(403).json({ error: 'Action réservée au Super Admin.' });
}

// ── Auth ──────────────────────────────────────────────────────────────────────
app.post('/api/auth/login', async (req, res) => {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  if (!checkRateLimit(ip)) {
    return res.status(429).json({ error: 'Trop de tentatives. Réessayez dans 1 minute.' });
  }
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Email and password required' });
  try {
    const { rows } = await pool.query('SELECT * FROM admins WHERE LOWER(email)=LOWER($1)', [email]);
    const admin = rows[0];
    if (!admin) return res.status(401).json({ error: 'Invalid credentials' });
    const valid = await bcrypt.compare(password, admin.password);
    if (!valid) return res.status(401).json({ error: 'Invalid credentials' });
    const token = jwt.sign(
      { id: admin.id, email: admin.email, role: admin.role },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES }
    );
    res.json({ token, role: admin.role });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// ── SSE (real-time push) ──────────────────────────────────────────────────────
const sseClients = [];

app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();
  res.write('data: connected\n\n');
  const client = { res };
  sseClients.push(client);
  req.on('close', () => {
    const i = sseClients.indexOf(client);
    if (i >= 0) sseClients.splice(i, 1);
  });
});

function broadcastSSE(event, data) {
  const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  sseClients.forEach(c => { try { c.res.write(msg); } catch (_) {} });
}

// ── Reservations ──────────────────────────────────────────────────────────────
app.get('/api/reservations', requireAuth, async (req, res) => {
  try {
    // Les réservations dont l'heure est passée sont purgées par purgeExpiredReservations() ;
    // ce filtre garantit qu'elles n'apparaissent jamais, même entre deux purges.
    const { rows } = await pool.query(
      `SELECT * FROM reservations
       WHERE reservation_date_time IS NULL OR reservation_date_time >= NOW()
       ORDER BY created_at DESC`
    );
    res.json(rows.map(r => ({
      id: r.id,
      customerName: r.customer_name,
      customerEmail: r.customer_email,
      customerPhone: r.customer_phone,
      scenarioName: r.scenario_name,
      numberOfPlayers: r.number_of_players,
      reservationDateTime: r.reservation_date_time,
      notes: r.notes,
      status: r.status,
      createdAt: r.created_at
    })));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Nombre de joueurs : entier entre 1 et 9, sinon null (→ erreur 400 propre au
// lieu d'une erreur PostgreSQL 500 sur une valeur non numérique).
function parsePlayers(value) {
  const n = parseInt(value, 10);
  return Number.isInteger(n) && n >= 1 && n <= 9 ? n : null;
}
// Tronque proprement les textes libres à la taille des colonnes (VARCHAR 255).
function clip(value, max = 255) { return String(value || '').trim().slice(0, max); }

app.post('/api/reservations', async (req, res) => {
  const { scenarioName, customerName, customerEmail, customerPhone, numberOfPlayers, reservationDateTime, notes } = req.body || {};
  if (!String(customerName || '').trim()) return res.status(400).json({ error: 'Customer name is required' });
  const players = parsePlayers(numberOfPlayers);
  if (players === null) return res.status(400).json({ error: 'Le nombre de joueurs doit être entre 1 et 9.' });

  try {
    // Règles communes : téléphone, date, overrides du jour.
    // Réservation en ligne : délai minimal de 90 min (sinon, appeler).
    const check = await validateBookingRules({ customerPhone, reservationDateTime, scenarioName, minLeadMinutes: MIN_LEAD_MINUTES });
    if (check.error) return res.status(check.status).json({ error: check.error });
    const { when, phone } = check;

    // Conflit de story vérifié + insertion en une transaction verrouillée.
    const result = await createReservationAtomic({
      customerName: clip(customerName), customerEmail: clip(customerEmail),
      customerPhone: phone, scenarioName: clip(scenarioName) || 'Unknown',
      players, when, notes: clip(notes, 2000), status: 'PENDING'
    });
    if (result.conflict) {
      return res.status(409).json({ error: 'Ce créneau est déjà réservé. Choisissez un autre horaire.' });
    }
    const r = result.row;
    const payload = {
      id: r.id, customerName: r.customer_name, customerEmail: r.customer_email,
      scenarioName: r.scenario_name, status: r.status, createdAt: r.created_at
    };
    broadcastSSE('new-reservation', payload);
    await pool.query(
      `INSERT INTO notifications (type, action, message, admin_email, reservation_id, customer_name, scenario_name)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      ['new-reservation', 'new-reservation',
       'Nouvelle réservation: ' + customerName + ' — ' + (scenarioName || 'Unknown'),
       'client', String(r.id), customerName, scenarioName || 'Unknown']
    ).catch(() => {});
    res.status(201).json(payload);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Création manuelle par un admin (ADMIN ou SUPER_ADMIN) : mêmes règles de
// validation qu'une réservation client, créée directement CONFIRMÉE et
// suivie d'un e-mail de confirmation automatique.
app.post('/api/reservations/manual', requireAuth, async (req, res) => {
  const { firstName, lastName, customerEmail, customerPhone, scenarioName, reservationDateTime, numberOfPlayers, notes } = req.body || {};
  const prenom = String(firstName || '').trim();
  const nom = String(lastName || '').trim();
  if (!prenom || !nom) return res.status(400).json({ error: 'Nom et prénom sont obligatoires.' });
  const email = String(customerEmail || '').trim();
  if (!email.includes('@')) return res.status(400).json({ error: 'Adresse e-mail invalide.' });
  if (!String(scenarioName || '').trim()) return res.status(400).json({ error: 'Veuillez choisir un scénario.' });

  const players = parsePlayers(numberOfPlayers);
  if (players === null) return res.status(400).json({ error: 'Le nombre de joueurs doit être entre 1 et 9.' });

  try {
    // Pas de délai minimal ici : l'admin crée la réservation suite à l'appel
    // du client, y compris pour une séance dans moins de 90 minutes.
    const check = await validateBookingRules({ customerPhone, reservationDateTime, scenarioName });
    if (check.error) return res.status(check.status).json({ error: check.error });
    const { when, phone } = check;

    const customerName = clip(prenom + ' ' + nom);
    const result = await createReservationAtomic({
      customerName, customerEmail: clip(email), customerPhone: phone,
      scenarioName: clip(scenarioName), players, when, notes: clip(notes, 2000), status: 'CONFIRMED'
    });
    if (result.conflict) {
      return res.status(409).json({ error: 'Ce créneau est déjà réservé. Choisissez un autre horaire.' });
    }
    const r = result.row;
    const payload = {
      id: r.id, customerName: r.customer_name, customerEmail: r.customer_email,
      scenarioName: r.scenario_name, status: r.status, createdAt: r.created_at
    };
    broadcastSSE('new-reservation', payload);
    // Créée directement CONFIRMÉE → entre immédiatement dans le planning Excel.
    await archiveReservation(r);
    await pool.query(
      `INSERT INTO notifications (type, action, message, admin_email, reservation_id, customer_name, scenario_name)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      ['manual-reservation', 'manual-reservation',
       req.user.email + ' a créé une réservation manuelle : ' + customerName + ' — ' + scenarioName,
       req.user.email, String(r.id), customerName, scenarioName]
    ).catch(() => {});
    // E-mail de confirmation automatique (non bloquant).
    sendStatusEmail(r, 'CONFIRMED');
    res.status(201).json(payload);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// ── Archive du planning Excel mensuel ────────────────────────────────────────
// Une réservation entre dans l'archive quand elle est CONFIRMÉE (ou COMPLÉTÉE),
// et en sort si elle est annulée, remise en attente ou supprimée par l'admin.
async function archiveReservation(r) {
  if (!r || !r.id || !r.reservation_date_time) return;
  await pool.query(
    `INSERT INTO archived_reservations
       (reservation_id, customer_name, customer_phone, customer_email,
        scenario_name, number_of_players, reservation_date_time, notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     ON CONFLICT (reservation_id) DO UPDATE SET
       customer_name = EXCLUDED.customer_name,
       customer_phone = EXCLUDED.customer_phone,
       customer_email = EXCLUDED.customer_email,
       scenario_name = EXCLUDED.scenario_name,
       number_of_players = EXCLUDED.number_of_players,
       reservation_date_time = EXCLUDED.reservation_date_time,
       notes = EXCLUDED.notes`,
    [r.id, r.customer_name || '', r.customer_phone || '', r.customer_email || '',
     r.scenario_name || '', r.number_of_players || null, r.reservation_date_time, r.notes || '']
  ).catch(err => console.error('[archive] insert error:', err.message));
}

async function unarchiveReservation(reservationId) {
  await pool.query('DELETE FROM archived_reservations WHERE reservation_id=$1', [reservationId])
    .catch(err => console.error('[archive] delete error:', err.message));
}

app.put('/api/reservations/:id/status', requireAuth, async (req, res) => {
  const { id } = req.params;
  const { status, reason } = req.body || {};
  const allowed = ['PENDING', 'CONFIRMED', 'CANCELLED', 'COMPLETED'];
  if (!allowed.includes(status)) return res.status(400).json({ error: 'Invalid status' });
  try {
    const resRow = await pool.query('SELECT * FROM reservations WHERE id=$1', [id]);
    const r = resRow.rows[0] || {};
    const { rowCount } = await pool.query(
      'UPDATE reservations SET status=$1, updated_at=NOW() WHERE id=$2', [status, id]
    );
    if (rowCount === 0) return res.status(404).json({ error: 'Reservation not found' });
    // Planning Excel mensuel : confirmé/complété → présent ; annulé/attente → retiré.
    if (status === 'CONFIRMED' || status === 'COMPLETED') await archiveReservation({ ...r, id: Number(id) });
    else await unarchiveReservation(Number(id));
    broadcastSSE('reservation-updated', { id: Number(id), status });
    const verbs = { CONFIRMED: 'a confirmé', CANCELLED: 'a annulé', COMPLETED: 'a complété', PENDING: 'a remis en attente' };
    await pool.query(
      `INSERT INTO notifications (type, action, message, admin_email, reservation_id, customer_name, scenario_name)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      ['status-change', status.toLowerCase(),
       req.user.email + ' ' + (verbs[status] || 'a mis à jour') + ' la réservation de ' + (r.customer_name || id) + ' — ' + (r.scenario_name || '')
         + (status === 'CANCELLED' && reason ? ' (motif : ' + String(reason).trim() + ')' : ''),
       req.user.email, String(id), r.customer_name || '', r.scenario_name || '']
    ).catch(() => {});
    // E-mail automatique au client : confirmation ou refus (avec motif éventuel).
    // Non bloquant : le statut est déjà enregistré même si l'envoi échoue.
    if (status === 'CONFIRMED') sendStatusEmail(r, 'CONFIRMED');
    else if (status === 'CANCELLED') sendStatusEmail(r, 'CANCELLED', reason);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.delete('/api/reservations/:id', requireAuth, async (req, res) => {
  try {
    const resRow = await pool.query('SELECT customer_name, scenario_name FROM reservations WHERE id=$1', [req.params.id]);
    const r = resRow.rows[0] || {};
    await pool.query('DELETE FROM reservations WHERE id=$1', [req.params.id]);
    // Suppression par l'admin → la réservation sort aussi du planning Excel.
    await unarchiveReservation(Number(req.params.id));
    await pool.query(
      `INSERT INTO notifications (type, action, message, admin_email, reservation_id, customer_name, scenario_name)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      ['deleted', 'deleted',
       req.user.email + ' a supprimé la réservation de ' + (r.customer_name || req.params.id),
       req.user.email, String(req.params.id), r.customer_name || '', r.scenario_name || '']
    ).catch(() => {});
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// ── Excel historique (Super Admin) ───────────────────────────────────────────
// Toutes les réservations confirmées archivées ; le front les groupe par mois
// (en heure locale) et génère le fichier Excel du mois choisi à la demande.
app.get('/api/archive', requireAuth, requireSuperAdmin, async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM archived_reservations ORDER BY reservation_date_time ASC'
    );
    res.json(rows.map(r => ({
      id: r.id,
      reservationId: r.reservation_id,
      customerName: r.customer_name,
      customerPhone: r.customer_phone,
      customerEmail: r.customer_email,
      scenarioName: r.scenario_name,
      numberOfPlayers: r.number_of_players,
      reservationDateTime: r.reservation_date_time,
      notes: r.notes
    })));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// ── Catalogue des scénarios (source de vérité : PostgreSQL) ───────────────────
// GET public : le site et l'admin chargent le même catalogue partout.
app.get('/api/scenarios', (req, res) => {
  res.json(scenarioCache.map(({ __position, ...sc }) => sc));
});

// Upsert d'un scénario complet (Super Admin). L'objet est stocké tel quel en
// JSONB ; seules les invariantes minimales sont validées ici.
app.put('/api/scenarios/:id', requireAuth, requireSuperAdmin, async (req, res) => {
  const id = String(req.params.id || '').trim();
  const sc = req.body || {};
  if (!id || id.length > 120) return res.status(400).json({ error: 'Identifiant de scénario invalide.' });
  if (!String(sc.name || '').trim()) return res.status(400).json({ error: 'Le nom du scénario est requis.' });
  if (!Array.isArray(sc.slots) || !sc.slots.length) return res.status(400).json({ error: 'Au moins un créneau horaire est requis.' });
  try {
    // La « story » (blocage même salle) est préservée côté SERVEUR : même si un
    // client bogué l'omet, l'enregistrement ne peut pas la faire disparaître.
    const { rows: prev } = await pool.query('SELECT data FROM scenarios WHERE id=$1', [id]);
    const prevStory = prev[0] && prev[0].data && prev[0].data.story;
    const merged = { ...sc, id };
    if (merged.story === undefined && prevStory) merged.story = prevStory;
    const json = JSON.stringify(merged);
    if (json.length > 2 * 1024 * 1024) return res.status(400).json({ error: 'Scénario trop volumineux (image trop lourde ?).' });
    await pool.query(
      `INSERT INTO scenarios (id, position, data, updated_at)
       VALUES ($1, COALESCE((SELECT MAX(position) FROM scenarios), -1) + 1, $2, NOW())
       ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
      [id, json]
    );
    await reloadScenarioCache();
    broadcastSSE('scenarios-updated', { id });
    res.json({ success: true, id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.delete('/api/scenarios/:id', requireAuth, requireSuperAdmin, async (req, res) => {
  try {
    const { rowCount } = await pool.query('DELETE FROM scenarios WHERE id=$1', [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: 'Scénario introuvable.' });
    await reloadScenarioCache();
    broadcastSSE('scenarios-updated', { deleted: req.params.id });
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// ── Santé du service (supervision / load-balancer) ────────────────────────────
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', db: 'up', uptime: Math.round(process.uptime()), scenarios: scenarioCache.length });
  } catch {
    res.status(503).json({ status: 'degraded', db: 'down' });
  }
});

// ── Overrides de scénarios par plage de dates ─────────────────────────────────
// Le Super Admin applique des modifications (disponibilité, horaires) à un
// scénario sur toutes les dates comprises entre startDate et endDate.
const MAX_OVERRIDE_RANGE_DAYS = 366;

function parseDateOnly(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || '').trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return isNaN(d.getTime()) ? null : d;
}

// Lecture publique : le site de réservation applique les overrides du jour choisi.
app.get('/api/scenarios/overrides', async (req, res) => {
  const date = parseDateOnly(req.query.date);
  if (!date) return res.status(400).json({ error: 'Paramètre date requis (YYYY-MM-DD).' });
  try {
    const { rows } = await pool.query(
      'SELECT scenario_name, available, slots FROM scenario_overrides WHERE date = $1',
      [localDateStr(date)]
    );
    res.json(rows.map(r => ({ scenarioName: r.scenario_name, available: r.available, slots: r.slots })));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.put('/api/scenarios/overrides', requireAuth, requireSuperAdmin, async (req, res) => {
  const { scenarioName, startDate, endDate, available, slots } = req.body || {};
  if (!String(scenarioName || '').trim()) return res.status(400).json({ error: 'Scénario requis.' });
  const start = parseDateOnly(startDate);
  const end = parseDateOnly(endDate);
  if (!start || !end) return res.status(400).json({ error: 'Dates de début et de fin requises (YYYY-MM-DD).' });
  if (start > end) return res.status(400).json({ error: 'La date de début doit précéder la date de fin.' });
  const rangeDays = Math.round((end - start) / 86400000) + 1;
  if (rangeDays > MAX_OVERRIDE_RANGE_DAYS) {
    return res.status(400).json({ error: `Plage trop grande (maximum ${MAX_OVERRIDE_RANGE_DAYS} jours).` });
  }

  const hasAvailable = typeof available === 'boolean';
  const slotList = Array.isArray(slots) ? slots.map(s => String(s).trim()).filter(Boolean) : null;
  const hasSlots = slotList && slotList.length > 0;
  if (!hasAvailable && !hasSlots) {
    return res.status(400).json({ error: 'Indiquez au moins une modification (disponibilité ou horaires).' });
  }

  try {
    // Un upsert par jour : les champs non fournis conservent leur valeur existante.
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      await pool.query(
        `INSERT INTO scenario_overrides (scenario_name, date, available, slots, updated_at)
         VALUES ($1, $2, $3, $4, NOW())
         ON CONFLICT (scenario_name, date) DO UPDATE SET
           available = COALESCE(EXCLUDED.available, scenario_overrides.available),
           slots     = COALESCE(EXCLUDED.slots,     scenario_overrides.slots),
           updated_at = NOW()`,
        [scenarioName, localDateStr(d), hasAvailable ? available : null, hasSlots ? JSON.stringify(slotList) : null]
      );
    }
    await pool.query(
      `INSERT INTO notifications (type, action, message, admin_email, scenario_name)
       VALUES ('scenario-override', 'scenario-override', $1, $2, $3)`,
      [req.user.email + ' a modifié « ' + scenarioName + ' » du ' + localDateStr(start) + ' au ' + localDateStr(end)
        + (hasAvailable ? (available ? ' (disponible)' : ' (indisponible)') : '')
        + (hasSlots ? ' — horaires : ' + slotList.join(', ') : ''),
       req.user.email, scenarioName]
    ).catch(() => {});
    broadcastSSE('reservation-updated', { scenarioOverride: scenarioName });
    res.json({ success: true, daysUpdated: rangeDays });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Réinitialise une plage : supprime les overrides → retour aux réglages par défaut.
app.delete('/api/scenarios/overrides', requireAuth, requireSuperAdmin, async (req, res) => {
  const { scenarioName, startDate, endDate } = req.body || {};
  if (!String(scenarioName || '').trim()) return res.status(400).json({ error: 'Scénario requis.' });
  const start = parseDateOnly(startDate);
  const end = parseDateOnly(endDate);
  if (!start || !end || start > end) return res.status(400).json({ error: 'Plage de dates invalide.' });
  try {
    const { rowCount } = await pool.query(
      'DELETE FROM scenario_overrides WHERE scenario_name = $1 AND date BETWEEN $2 AND $3',
      [scenarioName, localDateStr(start), localDateStr(end)]
    );
    res.json({ success: true, daysReset: rowCount });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// ── Email ─────────────────────────────────────────────────────────────────────
app.post('/api/send-email', requireAuth, async (req, res) => {
  const { to, subject, body } = req.body || {};
  if (!to || !subject || !body) return res.status(400).json({ error: 'to, subject and body are required' });
  try {
    await mailer.sendMail({ from: EMAIL_FROM, to, subject, text: body });
    res.json({ success: true });
  } catch (err) {
    console.error('Email error:', err.message);
    res.status(500).json({ error: 'Failed to send email: ' + err.message });
  }
});

// ── Notifications ─────────────────────────────────────────────────────────────
app.get('/api/notifications', requireAuth, async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM notifications ORDER BY created_at DESC');
    res.json(rows.map(n => ({
      id: n.id, type: n.type, action: n.action, message: n.message,
      adminEmail: n.admin_email, reservationId: n.reservation_id,
      customerName: n.customer_name, scenarioName: n.scenario_name,
      read: n.read, createdAt: n.created_at
    })));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/notifications', requireAuth, async (req, res) => {
  const { type, action, message, reservationId, customerName, scenarioName } = req.body || {};
  if (!message) return res.status(400).json({ error: 'Message is required' });
  try {
    const { rows } = await pool.query(
      `INSERT INTO notifications (type, action, message, admin_email, reservation_id, customer_name, scenario_name)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [type || 'action', action || null, message, req.user.email,
       reservationId || null, customerName || null, scenarioName || null]
    );
    res.status(201).json({ id: rows[0].id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Tout marquer comme lu — persiste côté base (sinon le prochain poll
// resynchronise les notifications non lues et elles « reviennent »).
app.put('/api/notifications/read-all', requireAuth, async (req, res) => {
  try {
    await pool.query('UPDATE notifications SET read=true WHERE read=false');
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.put('/api/notifications/:id/read', requireAuth, async (req, res) => {
  try {
    await pool.query('UPDATE notifications SET read=true WHERE id=$1', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// ── Réglages applicatifs (clé/valeur, liste blanche) ─────────────────────────
const ALLOWED_SETTINGS = ['notification_export_email'];

async function getSetting(key) {
  const { rows } = await pool.query('SELECT value FROM app_settings WHERE key=$1', [key]);
  return rows.length ? rows[0].value : null;
}

async function setSetting(key, value) {
  await pool.query(
    `INSERT INTO app_settings (key, value) VALUES ($1,$2)
     ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`,
    [key, value]
  );
}

app.get('/api/settings/:key', requireAuth, async (req, res) => {
  if (!ALLOWED_SETTINGS.includes(req.params.key)) return res.status(404).json({ error: 'Unknown setting' });
  try {
    res.json({ key: req.params.key, value: await getSetting(req.params.key) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.put('/api/settings/:key', requireAuth, requireSuperAdmin, async (req, res) => {
  if (!ALLOWED_SETTINGS.includes(req.params.key)) return res.status(404).json({ error: 'Unknown setting' });
  try {
    await setSetting(req.params.key, String((req.body || {}).value || '').trim());
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// ── Gestion des comptes admin (Super Admin uniquement) ───────────────────────
// Les comptes vivent EXCLUSIVEMENT en base (mots de passe bcrypt) : aucun mot
// de passe ne transite ni n'est stocké côté navigateur.
app.get('/api/admins', requireAuth, requireSuperAdmin, async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT id, email, role, name, created_at FROM admins ORDER BY created_at');
    res.json(rows.map(a => ({ id: a.id, email: a.email, role: a.role, name: a.name, createdAt: a.created_at })));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/admins', requireAuth, requireSuperAdmin, async (req, res) => {
  const { email, password, role } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return res.status(400).json({ error: 'Adresse e-mail invalide.' });
  if (String(password || '').length < 6) return res.status(400).json({ error: 'Mot de passe : 6 caractères minimum.' });
  const cleanRole = role === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : 'ADMIN';
  try {
    const hash = await bcrypt.hash(String(password), 10);
    const { rows } = await pool.query(
      'INSERT INTO admins (email, password, role, name) VALUES ($1,$2,$3,$4) ON CONFLICT (email) DO NOTHING RETURNING id',
      [cleanEmail, hash, cleanRole, cleanEmail]
    );
    if (!rows.length) return res.status(409).json({ error: 'Cet admin existe déjà.' });
    res.status(201).json({ id: rows[0].id, email: cleanEmail, role: cleanRole });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.delete('/api/admins/:id', requireAuth, requireSuperAdmin, async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT email FROM admins WHERE id=$1', [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Admin introuvable.' });
    const target = rows[0].email;
    // Garde-fous : ni les comptes par défaut, ni sa propre session.
    if (['superadmin@gmail.com', 'admin@gmail.com'].includes(target)) {
      return res.status(400).json({ error: 'Les comptes par défaut ne peuvent pas être supprimés.' });
    }
    if (target === req.user.email) {
      return res.status(400).json({ error: 'Vous ne pouvez pas supprimer votre propre compte.' });
    }
    await pool.query('DELETE FROM admins WHERE id=$1', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.delete('/api/notifications/:id', requireAuth, async (req, res) => {
  try {
    await pool.query('DELETE FROM notifications WHERE id=$1', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// ── Auto-purge des réservations expirées ─────────────────────────────────────
// Toute réservation dont l'heure de début est dépassée est supprimée de la base
// et un événement SSE prévient les dashboards ouverts pour rafraîchir l'UI.
const PURGE_INTERVAL_MS = 60 * 1000;

async function purgeExpiredReservations() {
  try {
    const { rows } = await pool.query(
      `DELETE FROM reservations
       WHERE reservation_date_time IS NOT NULL AND reservation_date_time < NOW()
       RETURNING id`
    );
    if (rows.length) {
      console.log(`Purged ${rows.length} expired reservation(s).`);
      broadcastSSE('reservations-purged', { ids: rows.map(r => r.id) });
    }
  } catch (err) {
    console.error('Purge error:', err.message);
  }
}

// ── Rappel de nettoyage des données ──────────────────────────────────────────
// Notifie le Super Admin qu'il est temps d'exporter puis de nettoyer les
// données : au plus une notification par période, déclenchée quand le volume
// dépasse un seuil ou quand la période s'est écoulée depuis le dernier rappel.
const CLEANUP_REMINDER_DAYS = parseInt(process.env.CLEANUP_REMINDER_DAYS) || 30;
const CLEANUP_RESERVATION_THRESHOLD = parseInt(process.env.CLEANUP_RESERVATION_THRESHOLD) || 100;
const CLEANUP_NOTIFICATION_THRESHOLD = parseInt(process.env.CLEANUP_NOTIFICATION_THRESHOLD) || 200;
const CLEANUP_MESSAGE = 'Il est recommandé de sauvegarder les données puis de nettoyer les anciennes réservations.';
const CLEANUP_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000; // vérification toutes les 6 h

async function checkDataCleanupReminder() {
  try {
    const { rows } = await pool.query(`
      SELECT
        (SELECT MAX(created_at) FROM notifications WHERE type = 'maintenance') AS last_reminder,
        (SELECT MIN(created_at) FROM notifications)                            AS oldest_notification,
        (SELECT COUNT(*)::int FROM reservations)                               AS reservation_count,
        (SELECT COUNT(*)::int FROM notifications)                              AS notification_count
    `);
    const s = rows[0];
    const periodMs = CLEANUP_REMINDER_DAYS * 86400000;

    // Jamais plus d'un rappel par période.
    const lastAt = s.last_reminder ? new Date(s.last_reminder).getTime() : 0;
    if (lastAt && Date.now() - lastAt < periodMs) return;

    // Ancre temporelle : dernier rappel, sinon la plus ancienne notification.
    const anchor = lastAt || (s.oldest_notification ? new Date(s.oldest_notification).getTime() : Date.now());
    const periodElapsed = Date.now() - anchor >= periodMs;
    const thresholdReached = s.reservation_count >= CLEANUP_RESERVATION_THRESHOLD
      || s.notification_count >= CLEANUP_NOTIFICATION_THRESHOLD;
    if (!periodElapsed && !thresholdReached) return;

    await pool.query(
      `INSERT INTO notifications (type, action, message, admin_email)
       VALUES ('maintenance', 'maintenance', $1, 'system')`,
      [CLEANUP_MESSAGE]
    );
    broadcastSSE('reservation-updated', { maintenance: true });
    console.log('Rappel de nettoyage des données créé.');
  } catch (err) {
    console.error('Cleanup reminder error:', err.message);
  }
}

// ── Export mensuel des notifications (Excel par e-mail, puis suppression) ────
// À chaque fin de mois, toutes les notifications du mois écoulé sont envoyées
// en pièce jointe Excel à l'adresse configurée par le Super Admin
// (réglage « notification_export_email »), puis supprimées de la base.
// Un marqueur en base (mois du dernier export) évite les doublons, même après
// un redémarrage du serveur.
const NOTIF_EXPORT_CHECK_MS = 60 * 60 * 1000; // vérification toutes les heures

function monthKeyOf(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1); }

function notificationsToExcel(rows) {
  // Tableau HTML servi en .xls : s'ouvre directement dans Excel, sans dépendance.
  const esc = v => String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const headers = ['ID', 'Type', 'Action', 'Message', 'Admin', 'Réservation', 'Client', 'Scénario', 'Lu', 'Créée le'];
  const head = '<tr>' + headers.map(h => '<th style="background:#12172a;color:#fff">' + h + '</th>').join('') + '</tr>';
  const body = rows.map(n => '<tr>' + [
    n.id, n.type, n.action, n.message, n.admin_email, n.reservation_id,
    n.customer_name, n.scenario_name, (n.read ? 'Oui' : 'Non'),
    new Date(n.created_at).toLocaleString('fr-FR')
  ].map(v => '<td>' + esc(v) + '</td>').join('') + '</tr>').join('');
  return '<html><head><meta charset="UTF-8"></head><body><table border="1">' + head + body + '</table></body></html>';
}

async function exportMonthlyNotifications() {
  try {
    const email = String(await getSetting('notification_export_email') || '').trim();
    if (!email.includes('@')) return; // pas d'adresse configurée : rien à faire

    const now = new Date();
    const currentMonth = monthKeyOf(now);
    const last = await getSetting('notif_export_last_month');
    if (last === currentMonth) return; // export du mois déjà effectué

    // Toutes les notifications antérieures au mois courant (= mois écoulé).
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const { rows } = await pool.query(
      'SELECT * FROM notifications WHERE created_at < $1 ORDER BY created_at ASC',
      [monthStart]
    );
    if (!rows.length) { await setSetting('notif_export_last_month', currentMonth); return; }

    const prevMonth = monthKeyOf(new Date(now.getFullYear(), now.getMonth() - 1, 1));
    await mailer.sendMail({
      from: EMAIL_FROM,
      to: email,
      subject: `Export mensuel des notifications — ${prevMonth} — The Room`,
      text: `Bonjour,\n\nVeuillez trouver en pièce jointe l'export Excel des ${rows.length} notification(s) `
        + `antérieures au ${formatDateFr(monthStart)}.\n\nCes notifications ont été supprimées du tableau de bord `
        + `après cet export.\n\nThe Room — Escape Game`,
      attachments: [{
        filename: `notifications-${prevMonth}.xls`,
        content: notificationsToExcel(rows),
        contentType: 'application/vnd.ms-excel'
      }]
    });

    await pool.query('DELETE FROM notifications WHERE created_at < $1', [monthStart]);
    await setSetting('notif_export_last_month', currentMonth);
    broadcastSSE('reservation-updated', { notificationsExported: true });
    console.log(`Export mensuel : ${rows.length} notification(s) envoyée(s) à ${email} puis supprimées.`);
  } catch (err) {
    console.error('Notif export error:', err.message);
  }
}

// ── Frontend fallback (must stay after all /api routes) ──────────────────────
app.get('*', (req, res) => {
  if (req.path.startsWith('/api')) return res.status(404).json({ error: 'Not found' });
  res.sendFile(path.join(FRONT_DIST, 'index.html'), err => {
    if (err) res.status(503).send('Frontend not built. Run "npm run build" at the project root (in dev, use http://localhost:5173).');
  });
});

// ── Start ─────────────────────────────────────────────────────────────────────
async function startWithRetry(retries = 10, delayMs = 2000) {
  for (let i = 1; i <= retries; i++) {
    try {
      await initDB();
      app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
      // Purge des réservations expirées : au démarrage puis chaque minute.
      purgeExpiredReservations();
      setInterval(purgeExpiredReservations, PURGE_INTERVAL_MS);
      // Rappel de nettoyage des données : au démarrage puis toutes les 6 h.
      checkDataCleanupReminder();
      setInterval(checkDataCleanupReminder, CLEANUP_CHECK_INTERVAL_MS);
      // Export mensuel des notifications : au démarrage puis toutes les heures.
      exportMonthlyNotifications();
      setInterval(exportMonthlyNotifications, NOTIF_EXPORT_CHECK_MS);
      return;
    } catch (err) {
      console.log(`Database not ready (attempt ${i}/${retries}): ${err.message}`);
      if (i === retries) {
        console.error('Could not connect to database. Is PostgreSQL running?');
        process.exit(1);
      }
      await new Promise(r => setTimeout(r, delayMs));
    }
  }
}

startWithRetry();
