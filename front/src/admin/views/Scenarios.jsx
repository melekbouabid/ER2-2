import { useMemo, useState } from 'react'
import {
  getScenarios, getScenarioById, normalizeScenario,
  slugify, bookingNameOf
} from '../store'
import { putScenarioOverride, deleteScenarioOverride, apiSaveScenario, apiDeleteScenario } from '../api'
import { generateSlots, deriveScheduleFromSlots, DEFAULT_INTERVAL_MINUTES } from '../slots'

const EMPTY_FORM = {
  name: '', image: '', detailId: '', players: '', duration: '',
  difficulty: '', successRate: '', available: 'true',
  description: '',
  // Horaires générés : première séance, dernière séance, intervalle (min).
  firstSlot: '10:30', lastSlot: '00:00', interval: String(DEFAULT_INTERVAL_MINUTES)
}

function formFromScenario(sc) {
  if (!sc) return { ...EMPTY_FORM }
  const schedule = deriveScheduleFromSlots(sc.slots)
  return {
    name: sc.name, image: sc.image, detailId: sc.detailId,
    players: sc.players, duration: sc.duration, difficulty: sc.difficulty,
    successRate: sc.successRate, available: sc.available === false ? 'false' : 'true',
    description: sc.description,
    firstSlot: schedule.first, lastSlot: schedule.last, interval: String(schedule.interval)
  }
}

export default function Scenarios({ refresh, adminToast }) {
  const [editorId, setEditorId] = useState('')
  const [form, setForm] = useState({ ...EMPTY_FORM })
  const [error, setError] = useState('')
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  // Plage de dates (overrides backend)
  const [range, setRange] = useState({ scenario: '', start: '', end: '', available: '', firstSlot: '', lastSlot: '', interval: String(DEFAULT_INTERVAL_MINUTES) })
  const [rangeError, setRangeError] = useState('')
  const [rangeSuccess, setRangeSuccess] = useState('')
  const setR = (k, v) => setRange(r => ({ ...r, [k]: v }))

  const scenarios = getScenarios()

  // Créneaux générés en direct : première → dernière séance, pas de `interval`.
  const generatedSlots = useMemo(
    () => generateSlots(form.firstSlot, form.lastSlot, Number(form.interval)),
    [form.firstSlot, form.lastSlot, form.interval]
  )

  const rangeGeneratedSlots = useMemo(
    () => (range.firstSlot && range.lastSlot)
      ? generateSlots(range.firstSlot, range.lastSlot, Number(range.interval))
      : [],
    [range.firstSlot, range.lastSlot, range.interval]
  )

  const selectScenario = (id) => {
    setEditorId(id)
    setForm(formFromScenario(id ? getScenarioById(id) : null))
    setError('')
  }

  const newScenario = () => selectScenario('')

  const onImageFile = (e) => {
    const file = e.target.files && e.target.files[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => set('image', String(reader.result || ''))
    reader.readAsDataURL(file)
  }

  // Enregistre EN BASE (source de vérité) : visible immédiatement par tous les
  // clients, sur tous les appareils — plus seulement dans ce navigateur.
  const save = async (e) => {
    e.preventDefault()
    const name = form.name.trim()
    if (!name) { setError('Le nom du scénario est requis.'); return }
    if (!generatedSlots.length) {
      setError('Horaires invalides : vérifiez la première séance, la dernière séance et l\'intervalle.')
      return
    }
    const list = getScenarios()
    const index = editorId ? list.findIndex(item => item.id === editorId) : -1
    // Les labels d'accès ne sont plus édités dans le formulaire : on conserve
    // tels quels ceux du scénario existant (vide pour un nouveau scénario).
    const existingAccess = index >= 0 && Array.isArray(list[index].access) ? list[index].access : []
    const next = normalizeScenario({
      __noFallback: index < 0,
      id: editorId || slugify(name),
      detailId: form.detailId.trim(),
      name,
      image: form.image,
      players: form.players,
      duration: form.duration,
      difficulty: form.difficulty,
      successRate: form.successRate,
      available: form.available !== 'false',
      description: form.description,
      access: existingAccess,
      // Champ story conservé (blocage des scénarios de la même salle).
      story: index >= 0 ? list[index].story : undefined,
      // Les créneaux générés sont enregistrés dans le scénario : le site
      // client les affiche tels quels (page Réservation + formulaire).
      slots: generatedSlots
    }, index >= 0 ? index : list.length)

    try {
      await apiSaveScenario(next)
      setEditorId(next.id)
      setError('')
      adminToast('Scénario « ' + next.name + ' » enregistré en base (' + generatedSlots.length + ' créneaux) — visible par tous les clients.')
      refresh()
    } catch (err) {
      setError(err.message)
    }
  }

  const toggleAvailable = async (id) => {
    const item = getScenarioById(id)
    if (!item) return
    try {
      await apiSaveScenario({ ...item, available: !item.available })
      if (editorId === id) setForm(formFromScenario(getScenarioById(id)))
      refresh()
    } catch (err) {
      adminToast(err.message, 'err')
    }
  }

  const deleteScenario = async (id) => {
    const item = getScenarioById(id)
    if (!confirm('Supprimer le scénario « ' + (item ? item.name : id) + ' » ?')) return
    try {
      await apiDeleteScenario(id)
      if (editorId === id) selectScenario('')
      refresh()
    } catch (err) {
      adminToast(err.message, 'err')
    }
  }

  /* ── Plage de dates (overrides backend) ─────────────────────────────────── */
  const readRange = () => {
    setRangeError(''); setRangeSuccess('')
    const scenario = range.scenario || (scenarios.length ? bookingNameOf(scenarios[0]) : '')
    if (!scenario || !range.start || !range.end) {
      setRangeError('Scénario, date de début et date de fin sont requis.')
      return null
    }
    if (range.end < range.start) {
      setRangeError('La date de fin doit être après la date de début.')
      return null
    }
    return { scenario, start: range.start, end: range.end }
  }

  const applyRange = async (e) => {
    e.preventDefault()
    const r = readRange()
    if (!r) return
    const wantsSlots = Boolean(range.firstSlot && range.lastSlot)
    if (wantsSlots && !rangeGeneratedSlots.length) {
      setRangeError('Horaires invalides : vérifiez la première séance, la dernière séance et l\'intervalle.')
      return
    }
    if (!range.available && !wantsSlots) {
      setRangeError('Indiquez au moins une modification (disponibilité ou horaires).')
      return
    }
    const body = { scenarioName: r.scenario, startDate: r.start, endDate: r.end }
    if (range.available) body.available = range.available === 'true'
    if (wantsSlots) body.slots = rangeGeneratedSlots
    try {
      const data = await putScenarioOverride(body)
      setRangeSuccess('Modifications appliquées à ' + data.daysUpdated + ' jour(s).')
    } catch (err) {
      setRangeError(err.message)
    }
  }

  const resetRange = async () => {
    const r = readRange()
    if (!r) return
    if (!confirm('Réinitialiser « ' + r.scenario + ' » du ' + r.start + ' au ' + r.end + ' aux réglages par défaut ?')) return
    try {
      const data = await deleteScenarioOverride({ scenarioName: r.scenario, startDate: r.start, endDate: r.end })
      setRangeSuccess(data.daysReset + ' jour(s) réinitialisé(s) aux réglages par défaut.')
    } catch (err) {
      setRangeError(err.message)
    }
  }

  return (
    <section>
      {/* ── Éditeur de scénario ─────────────────────────────────────────────── */}
      <div className="panel" style={{ marginBottom: '.7rem' }}>
        <div className="eyebrow">Gestion des scénarios</div>
        <h3 style={{ marginBottom: '.6rem' }}>Ajouter ou modifier un scénario</h3>
        <form onSubmit={save} className="scenario-form">
          <div className="field">
            <label htmlFor="scenario-select">📂 Scénario à modifier</label>
            <select id="scenario-select" value={editorId} onChange={e => selectScenario(e.target.value)}>
              <option value="">➕ Nouveau scénario</option>
              {scenarios.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div className="scenario-grid">
            <div className="form-section-title">🎭 Informations générales</div>
            <div className="field">
              <label htmlFor="scenario-name">Nom</label>
              <input id="scenario-name" type="text" required placeholder="Ex : Saw Chapter 3" value={form.name}
                onChange={e => set('name', e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="scenario-players">Joueurs</label>
              <input id="scenario-players" type="text" placeholder="Ex : 2 – 8 joueurs" value={form.players}
                onChange={e => set('players', e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="scenario-duration">Durée</label>
              <input id="scenario-duration" type="text" placeholder="Ex : 60 min" value={form.duration}
                onChange={e => set('duration', e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="scenario-difficulty">Difficulté</label>
              <input id="scenario-difficulty" type="text" placeholder="Ex : Facile · Medium · Hard" value={form.difficulty}
                onChange={e => set('difficulty', e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="scenario-success">Taux de succès</label>
              <input id="scenario-success" type="text" placeholder="Ex : 24%" value={form.successRate}
                onChange={e => set('successRate', e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="scenario-available">Disponibilité</label>
              <select id="scenario-available" value={form.available}
                onChange={e => set('available', e.target.value)}>
                <option value="true">✅ Disponible</option>
                <option value="false">⛔ Indisponible</option>
              </select>
            </div>

            <div className="form-section-title">🖼️ Image &amp; description</div>
            <div className="field full">
              <label htmlFor="scenario-image">Image (URL ou fichier)</label>
              <input id="scenario-image" type="text" placeholder="Ex : img/monimage.png — ou téléversez un fichier ci-dessous" value={form.image}
                onChange={e => set('image', e.target.value)} />
              <input type="file" accept="image/*" onChange={onImageFile} style={{ marginTop: '.4rem' }} />
              <div className="scenario-image-preview">
                {form.image
                  ? <img src={form.image} alt="Aperçu de l'image du scénario" />
                  : <div className="empty">Aucune image sélectionnée.</div>}
              </div>
            </div>
            <div className="field full">
              <label htmlFor="scenario-description">Description</label>
              <textarea id="scenario-description" rows={4}
                placeholder="Ex : Une voix vous enferme dans le jeu de Jigsaw. Résoudre ou mourir : vous avez 60 minutes…"
                value={form.description} onChange={e => set('description', e.target.value)} />
            </div>

            {/* ── Horaires : première/dernière séance ÷ intervalle (restauré) ── */}
            <div className="form-section-title">🕒 Horaires des séances</div>
            <div className="field">
              <label htmlFor="scenario-first-slot">Première séance</label>
              <input id="scenario-first-slot" type="time" required value={form.firstSlot}
                onChange={e => set('firstSlot', e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="scenario-last-slot">Dernière séance</label>
              <input id="scenario-last-slot" type="time" required value={form.lastSlot}
                onChange={e => set('lastSlot', e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="scenario-interval">Intervalle (minutes)</label>
              <input id="scenario-interval" type="number" min="15" max="720" step="15" placeholder="90" value={form.interval}
                onChange={e => set('interval', e.target.value)} />
            </div>
            <div className="field">
              <label>Créneaux générés</label>
              <input type="text" readOnly value={generatedSlots.length + ' créneau(x)'} />
            </div>
            <div className="slots-preview" aria-live="polite">
              {generatedSlots.length
                ? generatedSlots.map(s => <span key={s} className="pill">{s}</span>)
                : <div className="empty">Horaires invalides — vérifiez les heures et l'intervalle.</div>}
            </div>
          </div>
          <div className="scenario-actions-row">
            <button className="btn" type="submit">Enregistrer le scénario</button>
            <button className="btn ghost" type="button" onClick={newScenario}>Nouveau scénario</button>
          </div>
          <p className="error">{error}</p>
        </form>
      </div>

      {/* ── Modification par plage de dates ─────────────────────────────────── */}
      <div className="panel" style={{ marginBottom: '.7rem' }}>
        <div className="eyebrow">Modification par plage de dates</div>
        <h3 style={{ marginBottom: '.6rem' }}>Appliquer des modifications sur une période</h3>
        <p style={{ color: 'var(--muted)', fontSize: '.84rem', marginBottom: '.7rem' }}>
          Les modifications (disponibilité, horaires) sont appliquées à tous les jours
          compris entre la date de début et la date de fin, pour le scénario choisi.
          Les réservations en ligne sur ces dates respecteront automatiquement ces réglages.
        </p>
        <form onSubmit={applyRange} className="scenario-form">
          <div className="scenario-grid">
            <div className="field">
              <label htmlFor="range-scenario">Scénario</label>
              <select id="range-scenario" required value={range.scenario || (scenarios.length ? bookingNameOf(scenarios[0]) : '')}
                onChange={e => setR('scenario', e.target.value)}>
                {scenarios.map(s => <option key={s.id} value={bookingNameOf(s)}>{s.name}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="range-available">Disponibilité</label>
              <select id="range-available" value={range.available} onChange={e => setR('available', e.target.value)}>
                <option value="">Inchangée</option>
                <option value="true">Disponible</option>
                <option value="false">Indisponible</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="range-start">Date de début</label>
              <input id="range-start" type="date" required value={range.start}
                onChange={e => setR('start', e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="range-end">Date de fin</label>
              <input id="range-end" type="date" required value={range.end}
                onChange={e => setR('end', e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="range-first-slot">Première séance (optionnel)</label>
              <input id="range-first-slot" type="time" value={range.firstSlot}
                onChange={e => setR('firstSlot', e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="range-last-slot">Dernière séance (optionnel)</label>
              <input id="range-last-slot" type="time" value={range.lastSlot}
                onChange={e => setR('lastSlot', e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="range-interval">Intervalle (minutes)</label>
              <input id="range-interval" type="number" min="15" max="720" step="15" value={range.interval}
                onChange={e => setR('interval', e.target.value)} />
            </div>
            <div className="field">
              <label>Créneaux générés</label>
              <input type="text" readOnly
                value={rangeGeneratedSlots.length ? rangeGeneratedSlots.length + ' créneau(x)' : 'Horaires inchangés'} />
            </div>
            {rangeGeneratedSlots.length > 0 && (
              <div className="slots-preview" aria-live="polite">
                {rangeGeneratedSlots.map(s => <span key={s} className="pill">{s}</span>)}
              </div>
            )}
          </div>
          <div className="scenario-actions-row">
            <button className="btn" type="submit">Appliquer à la plage</button>
            <button className="btn ghost" type="button" onClick={resetRange}>Réinitialiser la plage (réglages par défaut)</button>
          </div>
          <p className="error">{rangeError}</p>
          <p className="success">{rangeSuccess}</p>
        </form>
      </div>

      {/* ── Liste des scénarios ─────────────────────────────────────────────── */}
      <div className="panel">
        <h3>Scénarios actuels</h3>
        <ul className="scenario-admin-list">
          {!scenarios.length && <li className="empty">Aucun scénario configuré.</li>}
          {scenarios.map(item => (
            <li key={item.id} className="scenario-admin-item">
              <div className="scenario-admin-head">
                <strong>{item.name}</strong>
                <div className="scenario-badges">
                  <span className="pill">{item.available ? 'Disponible' : 'Indisponible'}</span>
                  {item.detailId && <span className="pill">{item.detailId}</span>}
                </div>
              </div>
              <div className="scenario-admin-meta">
                {item.players || '-'} | {item.duration || '-'} | {item.difficulty || '-'}<br />
                {item.slots.join(' · ')}
              </div>
              <div className="scenario-actions-row" style={{ marginTop: 0 }}>
                <button className="btn ghost small" type="button" onClick={() => {
                  selectScenario(item.id)
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                }}>Modifier</button>
                <button className="btn ghost small" type="button" onClick={() => toggleAvailable(item.id)}>
                  {item.available ? 'Rendre indisponible' : 'Rendre disponible'}
                </button>
                <button className="btn danger small" type="button" onClick={() => deleteScenario(item.id)}>Supprimer</button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
