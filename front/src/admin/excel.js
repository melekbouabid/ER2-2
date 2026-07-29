// Export Excel du planning des réservations — reproduit la forme du planning
// historique : un onglet par semaine (« semaine N°1(1_6) », …), les jours en
// colonnes (chaque jour subdivisé par salle/story), les heures en lignes
// (pas de 30 min), et une cellule colorée par réservation (nom + téléphone).
//
// Format SpreadsheetML 2003 (XML) : multi-onglets, couleurs, fusions — s'ouvre
// directement dans Excel sans aucune dépendance.
//
// Deux points d'entrée :
//  - exportExcelPlanning(adminToast)        → planning « vivant » (réservations
//    actuelles, mois courant + semaines contenant des réservations) ;
//  - exportExcelPlanningForMonth(mois, rows, adminToast) → fichier d'UN mois
//    (« Excel historique ») : toutes les semaines du mois, uniquement.
import { getReservations, getScenarios, bookingNameOf, getStoryLabel, normalizeText } from './store'
import { refreshScenarioCatalog, fetchAndMergeReservations, ensureJWT } from './api'

const DAY_NAMES = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']
const MONTH_FULL = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']

// Couleurs de cellule par statut (proches du planning d'origine).
const STATUS_FILL = {
  new: '#FFF2CC',        // jaune : nouveau
  confirmed: '#C6EFCE',  // vert : confirmé
  cancelled: '#FFC7CE',  // rouge : annulé
  escaped: '#E4DFEC',    // violet : évadé
  failed: '#D9D9D9'      // gris : échoué
}

const esc = v => String(v == null ? '' : v)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')

function pad2(n) { return String(n).padStart(2, '0') }
function dateKey(d) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}` }
function timeLabel(mins) { return pad2(Math.floor((mins % 1440) / 60)) + ':' + pad2(mins % 60) }

// Lundi de la semaine contenant d.
function mondayOf(d) {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7))
  return m
}

// "22:30" → minutes, arrondies au créneau de 30 min inférieur.
function slotMinutes(time) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(time || '').trim())
  if (!m) return null
  const mins = parseInt(m[1], 10) * 60 + parseInt(m[2], 10)
  return mins - (mins % 30)
}

// Clé de correspondance salle/story insensible aux accents et à la casse
// (« Caraïbes » ≡ « Caraibes ») : un cache de catalogue plus ancien ne peut
// plus faire disparaître silencieusement une réservation du planning.
function storyKey(name) {
  return String(getStoryLabel(name) || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().trim()
}

// Jour « soirée » d'une réservation : les créneaux 00:00–02:59 appartiennent
// à la nuit de la veille (même règle que le site de réservation).
function eveningDateOf(r) {
  const d = new Date(r.date + 'T00:00:00')
  if (isNaN(d.getTime())) return null
  const mins = slotMinutes(r.time)
  if (mins !== null && mins < 180) d.setDate(d.getDate() - 1)
  return d
}

/* ── Cœur : construit le classeur SpreadsheetML ───────────────────────────────
   monthDates : 1er jour de chaque mois à générer (ordonnés).
   UN onglet par MOIS (« juillet 2026 ») : toutes les semaines du mois y sont
   empilées verticalement — TOUS les jours du 1er au 30/31 sont visibles sur la
   même feuille, chaque jour sous son vrai jour de semaine. */
function buildPlanningXml(reservations, monthDates) {
  // Colonnes par jour : une par salle/story (Saw regroupe Saw 1 + Saw 2).
  // Chaque colonne garde son libellé d'affichage mais est identifiée par une
  // clé normalisée (sans accents ni casse) pour la correspondance des cellules.
  const stories = []
  getScenarios().forEach(s => {
    const label = getStoryLabel(bookingNameOf(s))
    const key = storyKey(bookingNameOf(s))
    if (!stories.some(st => st.key === key)) stories.push({ key, label })
  })
  if (!stories.length) return null

  // Grille horaire : 10:00 → 02:00 (lendemain), pas de 30 min — comme le
  // planning d'origine. Les lignes après minuit s'affichent 00:00, 00:30…
  const times = []
  for (let t = 600; t <= 1440 + 120; t += 30) times.push(t)

  // Indexation des réservations : jour|créneau|clé de story → liste.
  const cellMap = {}
  reservations.forEach(r => {
    const mins = slotMinutes(r.time)
    if (mins === null) return
    const key = r.date + '|' + mins + '|' + storyKey(r.scenario)
    ;(cellMap[key] = cellMap[key] || []).push(r)
  })

  // Un onglet par MOIS : « juillet 2026 » = toutes les semaines du mois,
  // chaque semaine clippée aux jours DU mois (la 1re commence au 1er, la
  // dernière finit au 30/31 — aucun jour d'un autre mois).
  const monthDefs = []
  const monthsDone = new Set()
  monthDates.forEach(mDate => {
    const my = mDate.getFullYear()
    const mm = mDate.getMonth()
    const mUniq = my + '-' + mm
    if (monthsDone.has(mUniq)) return
    monthsDone.add(mUniq)
    const monthStart = new Date(my, mm, 1)
    const monthEnd = new Date(my, mm + 1, 0)
    const weeks = []
    for (let m = mondayOf(monthStart); m <= monthEnd; m.setDate(m.getDate() + 7)) {
      const allDays = Array.from({ length: 7 }, (_, i) => {
        const d = new Date(m); d.setDate(d.getDate() + i); return d
      })
      const days = allDays.filter(d => d.getMonth() === mm && d.getFullYear() === my)
      if (days.length) weeks.push(days)
    }
    if (weeks.length) monthDefs.push({ name: (MONTH_FULL[mm] + ' ' + my).slice(0, 31), weeks })
  })
  if (!monthDefs.length) return null

  const borders =
    '<Borders>' +
    ['Bottom', 'Left', 'Right', 'Top'].map(p =>
      `<Border ss:Position="${p}" ss:LineStyle="Continuous" ss:Weight="1"/>`).join('') +
    '</Borders>'

  const styles =
    '<Styles>' +
    `<Style ss:ID="day"><Font ss:Bold="1"/><Interior ss:Color="#F8CBAD" ss:Pattern="Solid"/><Alignment ss:Horizontal="Center" ss:Vertical="Center"/>${borders}</Style>` +
    `<Style ss:ID="scn"><Font ss:Size="8" ss:Bold="1"/><Interior ss:Color="#DDEBF7" ss:Pattern="Solid"/><Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>${borders}</Style>` +
    `<Style ss:ID="time"><Font ss:Bold="1"/><Interior ss:Color="#CCFFFF" ss:Pattern="Solid"/><Alignment ss:Horizontal="Center" ss:Vertical="Center"/>${borders}</Style>` +
    `<Style ss:ID="cell"><Alignment ss:Vertical="Center" ss:WrapText="1"/>${borders}</Style>` +
    Object.entries(STATUS_FILL).map(([status, color]) =>
      `<Style ss:ID="st-${status}"><Font ss:Size="8"/><Interior ss:Color="${color}" ss:Pattern="Solid"/><Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>${borders}</Style>`
    ).join('') +
    '</Styles>'

  // Un bloc semaine = ligne des jours + ligne des salles + 33 lignes horaires.
  const weekBlock = (days) => {
    // Ligne 1 : jours (fusionnés sur toutes les colonnes de leurs salles).
    const dayRow = '<Row ss:Height="18"><Cell ss:StyleID="time"><Data ss:Type="String"></Data></Cell>' +
      days.map(d =>
        `<Cell ss:MergeAcross="${stories.length - 1}" ss:StyleID="day"><Data ss:Type="String">${DAY_NAMES[(d.getDay() + 6) % 7]} ${d.getDate()}</Data></Cell>`
      ).join('') + '</Row>'

    // Ligne 2 : salles/stories sous chaque jour.
    const scnRow = '<Row ss:Height="22"><Cell ss:StyleID="time"><Data ss:Type="String">Heure</Data></Cell>' +
      days.map(() => stories.map(st =>
        `<Cell ss:StyleID="scn"><Data ss:Type="String">${esc(st.label)}</Data></Cell>`
      ).join('')).join('') + '</Row>'

    // Lignes horaires : une cellule par (jour × salle). Les cellules occupées
    // contiennent la fiche COMPLÈTE : scénario (si salle partagée), nom,
    // téléphone, e-mail, nombre de joueurs et note éventuelle — et la ligne
    // s'agrandit automatiquement quand elle contient au moins une réservation.
    const timeRows = times.map(mins => {
      let hasData = false
      const cells = days.map((d) => {
        // Créneaux après minuit (00:00, 01:30…) : rattachés au jour SUIVANT
        // dans les données, mais affichés dans la colonne du jour de la soirée.
        const effective = new Date(d)
        if (mins >= 1440) effective.setDate(effective.getDate() + 1)
        const dk = dateKey(effective)
        return stories.map(st => {
          const list = cellMap[dk + '|' + (mins % 1440) + '|' + st.key] || []
          if (!list.length) return `<Cell ss:StyleID="cell"><Data ss:Type="String"></Data></Cell>`
          hasData = true
          const r = list[0]
          const status = normalizeText(r.status || 'new')
          const style = STATUS_FILL[status] ? 'st-' + status : 'st-new'
          const extra = list.length > 1 ? ` (+${list.length - 1})` : ''
          const parts = []
          if (getStoryLabel(r.scenario) !== r.scenario) parts.push(r.scenario)
          parts.push(r.name)
          if (r.phone) parts.push(r.phone)
          if (r.email) parts.push(r.email)
          if (r.players) parts.push(r.players + ' joueur(s)')
          const note = String(r.message || '').trim()
          if (note) parts.push(note.slice(0, 60))
          return `<Cell ss:StyleID="${style}"><Data ss:Type="String">${parts.map(esc).join('&#10;')}${extra}</Data></Cell>`
        }).join('')
      }).join('')
      return `<Row ss:Height="${hasData ? 78 : 26}"><Cell ss:StyleID="time"><Data ss:Type="String">${timeLabel(mins)}</Data></Cell>${cells}</Row>`
    }).join('')

    return dayRow + scnRow + timeRows
  }

  // Un onglet par mois : semaines empilées, séparées par une ligne vide —
  // TOUS les jours du mois sont sur la même feuille.
  const spacer = '<Row ss:Height="14"/>'
  const sheets = monthDefs.map(({ name, weeks }) => {
    const columns = `<Column ss:Width="46"/>` +
      Array.from({ length: 7 }, () => stories.map(() => '<Column ss:Width="120"/>').join('')).join('')
    return `<Worksheet ss:Name="${esc(name)}"><Table>${columns}${weeks.map(weekBlock).join(spacer)}</Table></Worksheet>`
  }).join('')

  const xml = '<?xml version="1.0"?>\n<?mso-application progid="Excel.Sheet"?>\n' +
    '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" ' +
    'xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
    styles + sheets + '</Workbook>'

  return { xml, weeksCount: monthDefs.reduce((n, m) => n + m.weeks.length, 0) }
}

function downloadXls(xml, filename) {
  const blob = new Blob(['﻿' + xml], { type: 'application/vnd.ms-excel' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(a.href)
}

/* ── Planning « vivant » (bouton de la sidebar) ─────────────────────────────── */
// S'exporte même sans réservation active : la grille du mois en cours (tous
// les jours, cellules vides) reste un planning valide à imprimer/remplir.
// Un onglet par mois (« juillet 2026 ») ; une réservation d'un autre mois
// génère l'onglet de SON mois — jamais mélangée au mois courant.
export async function exportExcelPlanning(adminToast) {
  // Données toujours FRAÎCHES au moment du clic : catalogue et réservations
  // resynchronisés depuis le backend — un cache navigateur périmé ne peut
  // plus fausser le contenu du fichier. (Hors ligne : cache local utilisé.)
  try {
    await refreshScenarioCatalog()
    const token = await ensureJWT()
    if (token) await fetchAndMergeReservations(token)
  } catch { /* hors ligne : on garde le cache local */ }
  const reservations = getReservations().filter(r => r.date && r.time)
  const now = new Date()
  const currentMonth = new Date(now.getFullYear(), now.getMonth(), 1)
  const months = [currentMonth]
  reservations.forEach(r => {
    const ev = eveningDateOf(r)
    if (!ev) return
    const m = new Date(ev.getFullYear(), ev.getMonth(), 1)
    if (!months.some(x => x.getTime() === m.getTime())) months.push(m)
  })
  months.sort((a, b) => a - b)
  const built = buildPlanningXml(reservations, months)
  if (!built) { adminToast('Aucun scénario configuré.', 'err'); return }
  downloadXls(built.xml, 'planning-reservations-' + dateKey(new Date()) + '.xls')
  adminToast(reservations.length
    ? 'Planning Excel exporté (' + built.weeksCount + ' semaine(s)).'
    : 'Planning Excel exporté — mois en cours, aucune réservation active.')
}

/* ── Fichier d'UN mois (« Excel historique ») ───────────────────────────────
   monthKey : 'YYYY-MM' ; reservations : liste au format frontend
   ({ name, phone, scenario, date, time, status }), déjà filtrée sur le mois. */
export async function exportExcelPlanningForMonth(monthKey, reservations, adminToast) {
  const [y, m] = String(monthKey).split('-').map(n => parseInt(n, 10))
  if (!y || !m) { adminToast('Mois invalide.', 'err'); return }
  // Catalogue frais (colonnes des salles) avant génération.
  try { await refreshScenarioCatalog() } catch { /* hors ligne */ }
  const ref = new Date(y, m - 1, 1)
  const built = buildPlanningXml(reservations, [ref])
  if (!built) { adminToast('Aucun scénario configuré.', 'err'); return }
  downloadXls(built.xml, 'planning-' + monthKey + '.xls')
  adminToast('Excel du mois ' + monthKey + ' exporté (' + built.weeksCount + ' semaine(s)).')
}
