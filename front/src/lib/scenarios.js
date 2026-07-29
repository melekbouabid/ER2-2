export const SLOTS = [
  '10:30 - 12:00','12:00 - 13:30','13:30 - 15:00','15:00 - 16:30',
  '16:30 - 18:00','18:00 - 19:30','19:30 - 21:00','21:00 - 22:30',
  '22:30 - 00:00','00:00 - 01:30'
]

export const DEFAULT_SCENARIOS = [
  {
    id: 'scenario-jigsaw-1',
    name: 'Saw Chapter 1',
    story: 'saw',
    image: '/img/saw1.jpg',
    video: '/videos/saw1.mp4',
    players: '2 – 8 joueurs',
    duration: '60 min',
    difficulty: 'Medium',
    successRate: '24%',
    description: 'Une voix vous enferme dans le jeu de Jigsaw. Résoudre ou mourir : vous avez 60 minutes.',
    access: ['♿','💡','🚫 Crawl'],
    bookingName: 'Saw Chapter 1',
    detailEyebrow: 'Scénario · Salle 1',
    detailTitle: 'SAW CHAPTER 1',
    detailDescription: "Saurez-vous survivre au jeu de Jigsaw ? Vous ouvrez les yeux dans l'obscurité totale, votre cœur battant à tout rompre. Une voix sinistre résonne : « Je veux jouer à un jeu… ». Résolvez les énigmes et échappez-vous avant qu'il ne soit trop tard. « Vivre ou mourir… à vous de choisir. »",
    pricingHtml: '2 joueurs: <strong>40 TND</strong>/pers · 3 joueurs: <strong>35 TND</strong>/pers · 4+: <strong>30 TND</strong>/pers',
    tags: { time: '60 min', difficultyClass: 'diff-medium' },
    slots: SLOTS,
    available: true,
    detailPlayers: '👥 2 – 8 joueurs',
    detailDifficulty: '⚡ Medium'
  },
  {
    id: 'scenario-jigsaw',
    name: 'Saw Chapter 2',
    story: 'saw',
    image: '/img/saw2.png',
    video: '/videos/saw.mp4',
    players: '2 – 8 joueurs',
    duration: '60 min',
    difficulty: 'Hard',
    successRate: '2.8%',
    description: "Vous ouvrez les yeux dans l'obscurité totale, votre cœur battant à tout rompre. 60 minutes pour sortir vivant.",
    access: ['♿ Partiel','⚠️ Strobes','🚶 Crawl'],
    bookingName: 'Saw Chapter 2',
    detailEyebrow: 'Scénario · Salle 2',
    detailTitle: 'SAW CHAPTER 2',
    detailDescription: "Saurez-vous survivre au jeu de Jigsaw ? Vous ouvrez les yeux dans l'obscurité totale, votre cœur battant à tout rompre. Une voix sinistre résonne : « Je veux jouer à un jeu… ». Votre mission est simple : résoudre les énigmes et trouver un moyen de vous échapper avant qu'il ne soit trop tard.",
    pricingHtml: '2 joueurs: <strong>40 TND</strong>/pers · 3 joueurs: <strong>35 TND</strong>/pers · 4+: <strong>30 TND</strong>/pers',
    tags: { time: '60 min', difficultyClass: 'diff-hard' },
    slots: SLOTS,
    available: true,
    detailPlayers: '👥 2 – 8 joueurs',
    detailDifficulty: '⚡ Hard'
  },
  {
    id: 'scenario-pirates',
    name: 'Pirates des Caraïbes',
    image: '/img/pirates.png',
    video: '/videos/pirates.mp4',
    players: '2 – 6 joueurs',
    duration: '60 min',
    difficulty: 'Aventure',
    successRate: '56%',
    description: 'Bloqués dans le navire de Barbe Noire, vous devez découvrir le trésor et sortir vivants.',
    access: ['♿','💡','🚫 Crawl'],
    bookingName: 'Pirates des Caraibes',
    detailEyebrow: 'Scénario · Aventure',
    detailTitle: 'PIRATES DES CARAÏBES',
    detailDescription: "Vous êtes des aventuriers audacieux à bord du légendaire navire de Barbe Noire. En quête du célèbre trésor des lingots d'or, vous explorez le bateau, mais un piège se referme soudain sur vous. Résolvez les énigmes, déjouez les pièges et échappez-vous avec le trésor avant qu'il ne soit trop tard.",
    pricingHtml: '2 joueurs: <strong>40 TND</strong>/pers · 3 joueurs: <strong>35 TND</strong>/pers · 4+: <strong>30 TND</strong>/pers',
    tags: { time: '60 min', difficultyClass: 'diff-medium' },
    slots: SLOTS,
    available: true,
    detailPlayers: '👥 2 – 6 joueurs',
    detailDifficulty: '⚡ Medium'
  },
  {
    id: 'scenario-lecter',
    name: 'Le Cannibal',
    image: '/img/cannibal.png',
    video: '/videos/cannibal.mp4',
    players: '3 – 8 joueurs',
    duration: '60 min',
    difficulty: 'Horreur',
    successRate: '0%',
    description: "Vous infiltrez l'hôpital du Dr Lecter. Le moindre faux pas devient fatal.",
    access: ['♿ Partiel','⚠️ Faible lumière','🚶 Crawl'],
    bookingName: 'Le Cannibal',
    detailEyebrow: 'Scénario · Horreur',
    detailTitle: 'LE CANNIBAL',
    detailDescription: "Votre ami journaliste disparaît alors qu'il enquête sur de mystérieuses disparitions. Votre enquête vous mène à un ancien hôpital psychiatrique abandonné, où le Dr Lecter retient ses proies. Serez-vous assez courageux pour entrer… et assez malins pour ressortir ?",
    pricingHtml: '2 joueurs: <strong>40 TND</strong>/pers · 3 joueurs: <strong>35 TND</strong>/pers · 4+: <strong>30 TND</strong>/pers',
    tags: { time: '60 min', difficultyClass: 'diff-hard' },
    slots: SLOTS,
    available: true,
    detailPlayers: '👥 3 – 8 joueurs',
    detailDifficulty: '⚡ Hard'
  },
  {
    id: 'scenario-guantanamo',
    name: 'Guantánamo',
    image: '/img/gaw.png',
    video: '/videos/quantanamo.mp4',
    players: '4 – 9 joueurs',
    duration: '60 min',
    difficulty: 'Évasion',
    successRate: '11%',
    description: "Une prison, un contact corrompu et 60 minutes pour disparaître avant l'alarme générale.",
    access: ['♿ Partiel','💡','🚫 Crawl'],
    bookingName: 'Guantanamo',
    detailEyebrow: 'Scénario · Évasion',
    detailTitle: 'GUANTÁNAMO',
    detailDescription: "Emprisonnés dans le célèbre centre de détention de Guantánamo, un gardien corrompu est prêt à vous aider. Vous avez 60 minutes pour suivre ses instructions et trouver votre chemin vers la liberté. L'évasion ou l'exécution… tout dépend de vous.",
    pricingHtml: '2 joueurs: <strong>40 TND</strong>/pers · 3 joueurs: <strong>35 TND</strong>/pers · 4+: <strong>30 TND</strong>/pers',
    tags: { time: '60 min', difficultyClass: 'diff-hard' },
    slots: SLOTS,
    available: true,
    detailPlayers: '👥 4 – 9 joueurs',
    detailDifficulty: '⚡ Hard'
  },
  {
    id: 'scenario-mafia',
    name: 'Mafia',
    image: '/img/mafia.png',
    video: '/videos/mafia.mp4',
    players: '3 – 9 joueurs',
    duration: '60 min',
    difficulty: 'Hard',
    successRate: '16%',
    description: "Le temps presse… Démantelez la mafia avant qu'il ne soit trop tard. Infiltration en cours.",
    access: ['♿','⚠️ Dynamic lights','🚫 Crawl'],
    bookingName: 'Mafia',
    detailEyebrow: 'Scénario · Infiltration',
    detailTitle: 'MAFIA',
    detailDescription: "Le temps presse… Démantelez la mafia avant qu'il ne soit trop tard. Infiltration en cours. Objectif : anéantir le cartel. La chute du cartel commence maintenant.",
    pricingHtml: '2 joueurs: <strong>40 TND</strong>/pers · 3 joueurs: <strong>35 TND</strong>/pers · 4+: <strong>30 TND</strong>/pers',
    tags: { time: '60 min', difficultyClass: 'diff-hard' },
    slots: SLOTS,
    available: true,
    detailPlayers: '👥 3 – 9 joueurs',
    detailDifficulty: '⚡ Hard'
  }
]

export const SCENARIO_KEY = 'ROOM_SCENARIOS_V2'
export const RESERVATION_KEY = 'ROOM_RESERVATIONS_V1'

export function loadScenarios() {
  try {
    const raw = localStorage.getItem(SCENARIO_KEY)
    return raw ? JSON.parse(raw) : DEFAULT_SCENARIOS
  } catch {
    return DEFAULT_SCENARIOS
  }
}

// Une "story" regroupe des scénarios qui partagent la même salle physique :
// réserver un créneau dans l'un bloque le même créneau dans tous les autres.
// La correspondance se fait sur le catalogue serveur (cache localStorage) —
// un scénario créé dans l'admin avec une story est donc pris en compte —
// avec repli sur DEFAULT_SCENARIOS. Le backend applique la même règle.
export function getScenarioStory(scenarioName) {
  const name = String(scenarioName || '')
  const inCatalog = loadScenarios().find(s => s.bookingName === name || s.name === name)
  if (inCatalog && inCatalog.story) return inCatalog.story
  const sc = DEFAULT_SCENARIOS.find(s => s.bookingName === name || s.name === name)
  return (sc && sc.story) || name
}

export function getSlotTimeLabel(slot) {
  return String(slot || '').split(' - ')[0].trim() || String(slot || '').trim()
}

export function getSlotStartMinutes(slot) {
  const start = getSlotTimeLabel(slot)
  const [h, m] = start.split(':').map(Number)
  if (!isFinite(h) || !isFinite(m)) return null
  return h * 60 + m
}

// Les créneaux qui démarrent avant cette heure (00:00, 01:30…) appartiennent à
// la NUIT du jour sélectionné : leur date réelle est le lendemain. Sans cela,
// « 00:00 » du vendredi serait interprété comme vendredi minuit (déjà passé),
// alors que le client réserve la nuit de vendredi à samedi.
const NIGHT_CUTOFF_MINUTES = 6 * 60

export function getSlotDateTime(dateValue, slot) {
  if (!dateValue || !slot) return null
  const mins = getSlotStartMinutes(slot)
  if (mins == null) return null
  const hh = String(Math.floor(mins / 60)).padStart(2, '0')
  const mm = String(mins % 60).padStart(2, '0')
  const d = new Date(`${dateValue}T${hh}:${mm}:00`)
  if (isNaN(d.getTime())) return null
  if (mins < NIGHT_CUTOFF_MINUTES) d.setDate(d.getDate() + 1)
  return d
}

// Date au format YYYY-MM-DD en heure LOCALE (toISOString donnerait la date UTC,
// fausse d'un jour entre minuit et 1h en Tunisie).
export function isoDate(d) {
  const pad = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
