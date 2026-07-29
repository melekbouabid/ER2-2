import { useMemo, useState } from 'react'
import { getScenarios, bookingNameOf, getStoryLabel } from '../store'
import { createManualReservation, ensureJWT, fetchAndMergeReservations } from '../api'
import { pad2 } from '../api'
import { getSlotDateTime } from '../../lib/scenarios'

// Création manuelle d'une réservation (ADMIN et SUPER_ADMIN) — mêmes règles de
// validation que la réservation client ; le backend les applique de nouveau.
export default function ManualReservation({ refresh, onClose }) {
  const scenarios = getScenarios()
  const now = new Date()
  const today = now.getFullYear() + '-' + pad2(now.getMonth() + 1) + '-' + pad2(now.getDate())

  const [form, setForm] = useState({
    lastName: '', firstName: '', email: '', phone: '',
    scenario: scenarios.length ? bookingNameOf(scenarios[0]) : '',
    date: today, time: '', players: '2', notes: ''
  })
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const selected = useMemo(
    () => scenarios.find(s => bookingNameOf(s) === form.scenario),
    [scenarios, form.scenario]
  )
  const slots = (selected && Array.isArray(selected.slots)) ? selected.slots : []

  const submit = async (e) => {
    e.preventDefault()
    setError(''); setSuccess('')
    if (!form.firstName.trim() || !form.lastName.trim()) { setError('Nom et prénom sont obligatoires.'); return }
    if (!form.email.includes('@')) { setError('Adresse e-mail invalide.'); return }
    // Mêmes règles que la réservation client : 8 chiffres commençant par 9/4/2/5.
    if (!/^[9425]\d{7}$/.test(form.phone.trim())) {
      setError('Veuillez saisir un numéro valide')
      return
    }
    if (!form.scenario || !form.date || !form.time) { setError('Scénario, date et heure sont obligatoires.'); return }
    // Même logique de date que le site public : un créneau après minuit
    // (00:00, 01:30…) appartient à la nuit du jour choisi → lendemain.
    const start = getSlotDateTime(form.date, form.time)
    if (!start || isNaN(start.getTime())) { setError('Date ou heure invalide.'); return }
    setBusy(true)
    try {
      await createManualReservation({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        customerEmail: form.email.trim(),
        customerPhone: '+216' + form.phone.trim(),
        scenarioName: form.scenario,
        reservationDateTime: start.toISOString(),
        numberOfPlayers: parseInt(form.players) || 1,
        notes: form.notes.trim()
      })
      setSuccess('Réservation créée et confirmée — un e-mail de confirmation a été envoyé à ' + form.email.trim() + '.')
      setForm(f => ({ ...f, lastName: '', firstName: '', email: '', phone: '', time: '', players: '2', notes: '' }))
      const token = await ensureJWT()
      await fetchAndMergeReservations(token)
      refresh()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="panel" style={{ marginBottom: '.7rem' }}>
      <div className="eyebrow">Création manuelle</div>
      <h3 style={{ marginBottom: '.6rem' }}>Nouvelle réservation</h3>
      <form onSubmit={submit}>
        <div className="scenario-grid">
          <div className="field">
            <label htmlFor="mr-lastname">Nom</label>
            <input id="mr-lastname" type="text" required value={form.lastName}
              onChange={e => set('lastName', e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="mr-firstname">Prénom</label>
            <input id="mr-firstname" type="text" required value={form.firstName}
              onChange={e => set('firstName', e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="mr-email">Adresse e-mail</label>
            <input id="mr-email" type="email" required value={form.email}
              onChange={e => set('email', e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="mr-phone">Téléphone (+216)</label>
            <input id="mr-phone" type="tel" inputMode="numeric" maxLength={8} placeholder="91234567" required
              value={form.phone} onChange={e => set('phone', e.target.value.replace(/\D/g, ''))} />
          </div>
          <div className="field">
            <label htmlFor="mr-scenario">Scénario</label>
            <select id="mr-scenario" required value={form.scenario}
              onChange={e => setForm(f => ({ ...f, scenario: e.target.value, time: '' }))}>
              {scenarios.map(s => (
                <option key={s.id} value={bookingNameOf(s)}>{s.name}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="mr-story">Story</label>
            <input id="mr-story" type="text" readOnly value={getStoryLabel(form.scenario)} />
          </div>
          <div className="field">
            <label htmlFor="mr-date">Date</label>
            <input id="mr-date" type="date" required min={today} value={form.date}
              onChange={e => set('date', e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="mr-time">Heure</label>
            <select id="mr-time" required value={form.time} onChange={e => set('time', e.target.value)}>
              <option value="">Choisir…</option>
              {slots.map(s => (
                <option key={s} value={s}>{String(s).split(' - ')[0].trim()}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="mr-players">Nombre de joueurs</label>
            <input id="mr-players" type="number" min="1" max="9" value={form.players}
              onChange={e => set('players', e.target.value)} />
          </div>
          <div className="field full">
            <label htmlFor="mr-notes">Notes (optionnel)</label>
            <input id="mr-notes" type="text" placeholder="Occasion, demandes particulières…"
              value={form.notes} onChange={e => set('notes', e.target.value)} />
          </div>
        </div>
        <div className="scenario-actions-row">
          <button className="btn" type="submit" disabled={busy}>{busy ? 'Création…' : 'Créer la réservation'}</button>
          <button className="btn ghost" type="button" onClick={onClose}>Fermer</button>
        </div>
        <p className="error">{error}</p>
        <p className="success">{success}</p>
      </form>
    </div>
  )
}
