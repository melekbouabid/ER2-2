// Export PDF des réservations — port fidèle (jsPDF chargé via CDN dans admin.html).
import { getReservations, getSpecialNote } from './store'

export function exportPdfReservations(adminToast) {
  const list = getReservations()
  if (!list.length) { adminToast('Aucune réservation à exporter.', 'err'); return }
  if (!window.jspdf || !window.jspdf.jsPDF) { adminToast('Bibliothèque PDF non disponible.', 'err'); return }

  const { jsPDF } = window.jspdf
  // A4 paysage (~842 pt de large) : toutes les colonnes tiennent.
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'landscape' })
  const margin = 30
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const tableWidth = pageWidth - margin * 2
  let y = 46

  doc.setFontSize(17)
  doc.setTextColor(18, 23, 37)
  doc.text('The Room — Rapport des réservations', margin, y)
  y += 16
  doc.setFontSize(9)
  doc.setTextColor(100, 100, 100)
  doc.text('Généré : ' + new Date().toLocaleString() + '   |   Total : ' + list.length + ' réservation(s)', margin, y)
  y += 18

  const columns = [
    { key: 'num', label: '#', w: 22 },
    { key: 'created', label: 'Créé', w: 68 },
    { key: 'name', label: 'Nom', w: 80 },
    { key: 'email', label: 'E-mail', w: 114 },
    { key: 'phone', label: 'Téléphone', w: 70 },
    { key: 'scenario', label: 'Scénario', w: 80 },
    { key: 'slot', label: 'Date / Heure', w: 80 },
    { key: 'players', label: 'Joueurs', w: 38 },
    { key: 'status', label: 'Statut', w: 52 },
    { key: 'notes', label: 'Notes', w: 0 } // remplit l'espace restant
  ]
  const fixedW = columns.slice(0, -1).reduce((s, c) => s + c.w, 0)
  columns[columns.length - 1].w = Math.max(60, tableWidth - fixedW)

  function trunc(value, max) {
    const t = String(value || '-').replace(/\s+/g, ' ').trim()
    return t.length <= max ? t : t.slice(0, max - 1) + '…'
  }

  function drawTableHeader() {
    const h = 17
    doc.setFillColor(18, 23, 37)
    doc.rect(margin, y, tableWidth, h, 'F')
    doc.setDrawColor(180, 180, 180)
    doc.setLineWidth(0.3)
    doc.setFontSize(7.5)
    doc.setTextColor(240, 243, 255)
    let x = margin
    columns.forEach(col => {
      doc.rect(x, y, col.w, h)
      doc.text(col.label, x + 3, y + 11.5)
      x += col.w
    })
    y += h
  }

  function ensureRoom(h) {
    if (y + h > pageHeight - margin) {
      doc.addPage()
      y = margin
      drawTableHeader()
    }
  }

  drawTableHeader()
  doc.setFontSize(7.2)

  list.forEach((r, idx) => {
    const createdStr = r.createdAt ? new Date(r.createdAt).toLocaleDateString() : '-'
    const row = {
      num: idx + 1,
      created: trunc(createdStr, 12),
      name: trunc(r.name, 18),
      email: trunc(r.email, 26),
      phone: trunc(r.phone, 16),
      scenario: trunc(r.scenario, 16),
      slot: trunc((r.date || '-') + ' ' + (r.time || ''), 16),
      players: trunc(r.players, 4),
      status: trunc(r.status || 'new', 10),
      notes: trunc(r.message || getSpecialNote(r), 50)
    }

    const rowH = 15
    ensureRoom(rowH)

    if (idx % 2 === 0) {
      doc.setFillColor(248, 249, 252)
      doc.rect(margin, y, tableWidth, rowH, 'F')
    }

    doc.setDrawColor(210, 210, 210)
    doc.setLineWidth(0.3)
    doc.setTextColor(20, 20, 20)

    let x = margin
    columns.forEach(col => {
      doc.rect(x, y, col.w, rowH)
      doc.text(String(row[col.key] || '-'), x + 3, y + 10.5)
      x += col.w
    })
    y += rowH
  })

  y += 6
  doc.setFontSize(8)
  doc.setTextColor(80, 80, 80)
  doc.text('Total réservations : ' + list.length, margin, y)

  doc.save('the-room-reservations-' + new Date().toISOString().slice(0, 10) + '.pdf')
}
