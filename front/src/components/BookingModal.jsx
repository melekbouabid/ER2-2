import { useState, useEffect, useRef } from 'react'
import { useApp } from '../contexts/AppContext'
import T from '../lib/translations'
import { loadScenarios, RESERVATION_KEY, isoDate, getSlotDateTime } from '../lib/scenarios'
import { loadJSON, saveJSON } from '../lib/storage'
import { getSlotRestriction, loadActiveReservations } from '../lib/reservations'
import { PHONE_COUNTRIES, DEFAULT_COUNTRY_CODE, getCountry, isValidLocalPhone, toInternationalPhone, phoneErrorMessage } from '../lib/phone'

export default function BookingModal() {
  const { modal, closeModal, lang, showToast } = useApp()
  const t = T[lang] || T.fr
  const scenarios = loadScenarios().filter(s => s.available !== false)

  const today = isoDate(new Date())
  const [step, setStep] = useState(0)
  const [skipStep1, setSkipStep1] = useState(false)
  const [form, setForm] = useState({
    name: '', phone: '', phoneCountry: DEFAULT_COUNTRY_CODE, email: '', date: today,
    scenario: '', time: '', players: '', message: '',
    occasion: '', firstTimer: false, waiver: false, giftCard: ''
  })
  const [submitting, setSubmitting] = useState(false)
  // Overrides du jour choisi (disponibilité / horaires définis par l'admin).
  const [dayOverrides, setDayOverrides] = useState({})
  // Message d'alerte du formulaire (validation d'étape, refus backend). Il est
  // affiché dans le MÊME encart centré que l'avertissement de créneau, pour que
  // tous les messages du formulaire aient un affichage identique.
  const [formAlert, setFormAlert] = useState('')
  // Permet de fermer manuellement l'encart d'alerte (bouton ×). Réinitialisé
  // dès qu'une nouvelle alerte est déclenchée ou qu'une saisie change.
  const [alertDismissed, setAlertDismissed] = useState(false)
  const nameRef = useRef(null)

  const reservations = loadActiveReservations()

  useEffect(() => {
    if (!modal.open || !form.date) return
    let cancelled = false
    fetch('/api/scenarios/overrides?date=' + form.date)
      .then(r => (r.ok ? r.json() : []))
      .then(list => { if (!cancelled) setDayOverrides(Object.fromEntries(list.map(o => [o.scenarioName, o]))) })
      .catch(() => { if (!cancelled) setDayOverrides({}) })
    return () => { cancelled = true }
  }, [modal.open, form.date])

  useEffect(() => {
    if (!modal.open) return
    const newSkip = !!(modal.scenario && modal.time)
    setSkipStep1(newSkip)
    setStep(0)
    setFormAlert('')
    setForm(f => ({
      ...f,
      scenario: modal.scenario || f.scenario,
      time: modal.time || f.time,
      date: today
    }))
    setTimeout(() => nameRef.current && nameRef.current.focus(), 60)
  }, [modal.open])

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') closeModal() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [closeModal])

  // Créneau devenu PASSÉ (sélection périmée d'une ouverture précédente du
  // formulaire, ou l'heure a tourné pendant la saisie) : la sélection s'efface
  // d'elle-même, sans message — l'horaire a disparu de la liste, la sélection
  // disparaît avec lui.
  useEffect(() => {
    if (!modal.open || !form.time) return
    const r = getSlotRestriction(form.date, form.scenario, form.time, reservations)
    if (r && r.reason === 'past') {
      setForm(f => ({ ...f, time: '' }))
    }
  }, [modal.open, form.date, form.scenario, form.time, reservations])

  const visibleSteps = skipStep1 ? [0, 2] : [0, 1, 2]
  const stepPos = visibleSteps.indexOf(step)
  const totalSteps = visibleSteps.length
  const allTitles = t.bookingStepTitles || ['Vos coordonnées','Choix du créneau','Finalisation']
  const allKickers = t.bookingStepKickers || ['Étape 1 sur 3','Étape 2 sur 3','Étape 3 sur 3']

  const stepTitle = skipStep1 ? [allTitles[0], allTitles[2]][stepPos] : allTitles[step]
  const stepKicker = skipStep1
    ? (lang === 'en' ? `Step ${stepPos + 1} of 2` : `Étape ${stepPos + 1} sur 2`)
    : allKickers[step]

  // Toute saisie efface le message d'alerte : il ne reste jamais « fantôme »
  // après que l'utilisateur a corrigé le champ concerné. On réactive aussi
  // l'affichage (annule une éventuelle fermeture manuelle) car le créneau
  // sélectionné a pu changer.
  const set = (k, v) => { setForm(f => ({ ...f, [k]: v })); setFormAlert(''); setAlertDismissed(false) }

  // Affiche une alerte de validation (annule une fermeture manuelle précédente).
  const showFormAlert = (msg) => { setFormAlert(msg); setAlertDismissed(false) }

  const getTimeOptions = () => {
    // Les horaires du jour peuvent être remplacés par un override admin.
    const o = dayOverrides[form.scenario]
    if (o && Array.isArray(o.slots) && o.slots.length) return o.slots
    const sc = scenarios.find(s => (s.bookingName || s.name) === form.scenario)
    return (sc && sc.slots) ? sc.slots : Array.from(new Set(scenarios.flatMap(s => s.slots || [])))
  }

  const checkSlot = (scenario, time) => {
    if (!scenario || !time) return null
    return getSlotRestriction(form.date, scenario, time, reservations)
  }

  // Message d'avertissement correspondant à une restriction de créneau.
  const restrictionMessage = (reason) => {
    if (reason === 'reserved') return t.bookingReservedMessage
    if (reason === 'past') return t.bookingPastMessage
    if (reason === 'too-soon') return t.bookingTooSoonMessage
    return ''
  }

  // L'avertissement du créneau (slotWarning) est recalculé à chaque rendu à
  // partir du créneau actuellement sélectionné : il disparaît tout seul dès
  // qu'un horaire valide est choisi. `set` efface aussi le message de validation.
  const handleTimeChange = (time) => set('time', time)
  const handleScenarioChange = (scenario) => set('scenario', scenario)

  const phoneCountry = getCountry(form.phoneCountry)

  // Validations par groupe — toutes les erreurs passent par showFormAlert
  // (même encart centré que l'avertissement de créneau).
  const validateContact = () => {
    if (!form.name.trim()) { showFormAlert('Veuillez entrer votre nom.'); return false }
    if (!isValidLocalPhone(form.phone, phoneCountry)) { showFormAlert(phoneErrorMessage(lang)); return false }
    if (!form.email.includes('@')) { showFormAlert('Veuillez entrer un email valide.'); return false }
    if (!form.date) { showFormAlert('Veuillez choisir une date.'); return false }
    return true
  }

  const validateSlotChoice = () => {
    if (!form.scenario) { showFormAlert('Veuillez choisir un scénario.'); return false }
    const o = dayOverrides[form.scenario]
    if (o && o.available === false) {
      showFormAlert(lang === 'en' ? 'This scenario is unavailable on this date.' : 'Ce scénario est indisponible à cette date.')
      return false
    }
    if (!form.time) { showFormAlert('Veuillez choisir une heure.'); return false }
    // Nombre de joueurs borné (2 à 9) : validé ici en JS, car la validation
    // native du navigateur bloquait silencieusement le formulaire quand le
    // champ invalide était dans une étape masquée (bouton « mort »).
    const players = parseInt(form.players, 10)
    if (!Number.isFinite(players) || players < 2 || players > 9) {
      showFormAlert(lang === 'en' ? 'Number of players must be between 2 and 9.' : 'Le nombre de joueurs doit être entre 2 et 9.')
      return false
    }
    // Le créneau bloqué est déjà signalé au centre de l'écran (slotWarning) :
    // on réactive son affichage s'il avait été fermé manuellement.
    const restriction = checkSlot(form.scenario, form.time)
    if (restriction && restriction.blocked) { setAlertDismissed(false); return false }
    return true
  }

  const validateFinal = () => {
    if (!form.waiver) { showFormAlert('Veuillez accepter le waiver sécurité.'); return false }
    return true
  }

  const validateStep = () => {
    if (step === 0) return validateContact()
    if (step === 1) return validateSlotChoice()
    if (step === 2) return validateFinal()
    return true
  }

  // Validation COMPLÈTE au moment de confirmer : quel que soit le chemin suivi
  // (étape 1 sautée ou non), aucune donnée invalide ne peut partir, et chaque
  // blocage affiche toujours un message — le bouton n'est jamais muet.
  const validateAll = () => validateContact() && validateSlotChoice() && validateFinal()

  const goNext = () => {
    if (!validateStep()) return
    const next = visibleSteps[stepPos + 1]
    if (next !== undefined) setStep(next)
  }

  const goBack = () => {
    const prev = visibleSteps[stepPos - 1]
    if (prev !== undefined) setStep(prev)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    // Validation complète (toutes les étapes) : le bouton donne toujours un
    // retour visible, même si le champ fautif est dans une étape masquée.
    if (!validateAll()) return
    if (submitting) return
    setSubmitting(true)

    // Créneau bloqué : réaffiche l'avertissement central (même s'il avait été
    // fermé avec ×) et on stoppe.
    if (checkSlot(form.scenario, form.time)?.blocked) {
      setAlertDismissed(false)
      setSubmitting(false)
      return
    }

    const localId = Date.now() + '-' + Math.random().toString(36).slice(2, 8)
    // Le numéro est toujours enregistré au format international (+21691234567).
    const internationalPhone = toInternationalPhone(form.phone, phoneCountry)
    const reservation = {
      id: localId, createdAt: new Date().toISOString(), language: lang,
      name: form.name, phone: internationalPhone, email: form.email,
      scenario: form.scenario, date: form.date, time: form.time,
      players: form.players, message: form.message,
      occasion: form.occasion, firstTimer: form.firstTimer,
      waiverSigned: form.waiver,
      giftCardAmount: Number(form.giftCard || 0),
      status: 'new'
    }

    try {
      const list = loadJSON(RESERVATION_KEY, [])
      list.unshift(reservation)
      saveJSON(RESERVATION_KEY, list)
    } catch { /* ignore */ }

    // Envoyé en ISO UTC via getSlotDateTime : même logique que l'affichage,
    // y compris les créneaux après minuit (00:00 = la nuit du jour choisi,
    // donc le lendemain en date calendaire).
    const startDate = getSlotDateTime(form.date, form.time)
    const dateTime = startDate && !isNaN(startDate.getTime())
      ? startDate.toISOString()
      : new Date(Date.now() + 7 * 86400000).toISOString()

    try {
      const resp = await fetch('/api/reservations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scenarioName: form.scenario || 'Unknown',
          customerName: form.name,
          customerEmail: form.email,
          customerPhone: internationalPhone,
          numberOfPlayers: parseInt(form.players) || 1,
          reservationDateTime: dateTime,
          notes: form.message || ''
        })
      })
      if (resp.ok) {
        const saved = await resp.json()
        try {
          const list = loadJSON(RESERVATION_KEY, [])
          const idx = list.findIndex(r => r.id === localId)
          if (idx >= 0) { list[idx].backendId = saved.id; list[idx].id = 'bk-' + saved.id }
          saveJSON(RESERVATION_KEY, list)
        } catch { /* ignore */ }
      } else {
        // Le backend a refusé (créneau déjà pris dans la même story, numéro
        // invalide…) : on retire la réservation optimiste et on garde le modal
        // ouvert pour que le client corrige.
        try {
          const list = loadJSON(RESERVATION_KEY, [])
          saveJSON(RESERVATION_KEY, list.filter(r => r.id !== localId))
        } catch { /* ignore */ }
        let msg = t.bookingReservedMessage
        if (resp.status !== 409) {
          try { const err = await resp.json(); if (err && err.error) msg = err.error } catch { /* ignore */ }
        }
        // Le formulaire reste ouvert : message affiché dans l'encart centré.
        showFormAlert(msg)
        setSubmitting(false)
        return
      }
    } catch { /* offline/error — local reservation still saved */ }

    showToast(t.modalSuccess)
    setForm({ name: '', phone: '', email: '', date: today, scenario: '', time: '', players: '', message: '', occasion: '', firstTimer: false, waiver: false, giftCard: '' })
    setStep(0)
    closeModal()
    setSubmitting(false)
  }

  if (!modal.open) return null

  const timeOptions = getTimeOptions()
  const fillPct = ((stepPos + 1) / totalSteps * 100) + '%'

  // Avertissement réactif du créneau sélectionné : recalculé à chaque rendu, il
  // n'apparaît que tant que le créneau choisi est bloqué (réservé, ou à moins
  // de 90 min de maintenant). Choisir un autre horaire valide le fait
  // disparaître immédiatement — aucun minuteur, donc aucun message fantôme.
  const selectedRestriction = checkSlot(form.scenario, form.time)
  const slotWarning = selectedRestriction && selectedRestriction.blocked && selectedRestriction.reason !== 'past'
    ? restrictionMessage(selectedRestriction.reason)
    : ''

  // Un SEUL encart centré pour tous les messages du formulaire. L'avertissement
  // de créneau (réactif) est prioritaire ; sinon on affiche le message de
  // validation / de refus. Tous partagent exactement le même affichage.
  const activeAlert = alertDismissed
    ? null
    : slotWarning
      ? { text: slotWarning, icon: '⏳' }
      : formAlert
        ? { text: formAlert, icon: '⚠️' }
        : null

  // Ferme manuellement l'encart : efface le message de validation et masque
  // l'avertissement de créneau jusqu'à la prochaine modification du formulaire.
  const dismissAlert = () => { setFormAlert(''); setAlertDismissed(true) }

  const summary = (
    <div className="step-summary" id="bookingSummary">
      <strong>{form.scenario || '—'}</strong><br />
      {form.date} · {form.time || '—'} · {form.players || '—'} {t.bookingPlayersUnit}
    </div>
  )

  return (
    <div className="booking-modal open" id="bookingModal" aria-hidden="false" onClick={e => { if (e.target.id === 'bookingModal') closeModal() }}>
      {/* Grand message centré au milieu de l'écran, partagé par TOUS les
          messages du formulaire (validation, refus, créneau < 90 min). Le
          message de créneau disparaît dès qu'un horaire valide est choisi ; les
          messages de validation disparaissent dès que l'utilisateur saisit. */}
      {activeAlert && (
        <div className="slot-warning-overlay" role="alert" aria-live="assertive">
          <div className="slot-warning-box">
            <button className="slot-warning-close" type="button" aria-label="Fermer" onClick={dismissAlert}>×</button>
            <span className="slot-warning-icon" aria-hidden="true">{activeAlert.icon}</span>
            <span>{activeAlert.text}</span>
          </div>
        </div>
      )}
      <div className="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="modalTitle">
        <div className="modal-header">
          <h3 id="modalTitle">{t.modalTitle}</h3>
          <button className="modal-close" type="button" aria-label="Fermer" onClick={closeModal}>×</button>
        </div>
        <div className="modal-body">
          {/* noValidate : la validation native du navigateur est désactivée car
              elle bloquait silencieusement l'envoi quand un champ invalide se
              trouvait dans une étape masquée. Toute la validation est en JS. */}
          <form id="bookingModalForm" onSubmit={handleSubmit} noValidate>
            <div className="booking-stepper">
              <div className="stepper-head">
                <div>
                  <div className="stepper-kicker" id="modalStepKicker">{stepKicker}</div>
                  <h4 className="stepper-title" id="modalStepTitle">{stepTitle}</h4>
                </div>
                <div className="stepper-counter">{stepPos + 1}/{totalSteps}</div>
              </div>
              <div className="stepper-track" aria-hidden="true">
                <span className="stepper-fill" style={{ width: fillPct }} />
              </div>

              <div className="stepper-panels">
                {/* Step 0: Personal info */}
                <div className={`step-pane${step === 0 ? ' active' : ''}`} data-step-pane="0">
                  <div className="form-group">
                    <label htmlFor="modal-name">{t.modalName}</label>
                    <input ref={nameRef} id="modal-name" type="text" placeholder={t.modalNamePh}
                      value={form.name} onChange={e => set('name', e.target.value)} required />
                  </div>
                  <div className="form-group">
                    <label htmlFor="modal-phone">{t.modalPhone}</label>
                    {/* Le client choisit son pays ; l'indicatif est appliqué
                        automatiquement et il ne saisit que le numéro local. */}
                    <div className="phone-input-wrap">
                      <select className="phone-country" aria-label={lang === 'en' ? 'Country' : 'Pays'}
                        value={form.phoneCountry}
                        onChange={e => set('phoneCountry', e.target.value)}>
                        {PHONE_COUNTRIES.map(c => (
                          <option key={c.code} value={c.code}>{c.flag} {c.dialCode}</option>
                        ))}
                      </select>
                      <input id="modal-phone" type="tel" placeholder={t.modalPhonePh}
                        inputMode="numeric" maxLength={phoneCountry.maxLength + 2}
                        value={form.phone}
                        onChange={e => set('phone', e.target.value.replace(/\D/g, ''))}
                        required />
                    </div>
                  </div>
                  <div className="form-group">
                    <label htmlFor="modal-email">{t.modalEmail}</label>
                    <input id="modal-email" type="email" placeholder={t.modalEmailPh}
                      value={form.email} onChange={e => set('email', e.target.value)} required />
                  </div>
                  <div className="form-group">
                    <label htmlFor="modal-date">{t.modalDate}</label>
                    <input id="modal-date" type="date" min={today}
                      value={form.date} onChange={e => set('date', e.target.value)} required />
                  </div>
                </div>

                {/* Step 1: Scenario/time (skippable) */}
                <div className={`step-pane${step === 1 ? ' active' : ''}`} data-step-pane="1">
                  <div className="form-group">
                    <label htmlFor="modal-scenario-select">{t.modalScenario}</label>
                    <select id="modal-scenario-select" value={form.scenario}
                      onChange={e => handleScenarioChange(e.target.value)} required={step === 1}>
                      <option value="">{t.modalScenarioOpt}</option>
                      {scenarios.map(s => (
                        <option key={s.id} value={s.bookingName || s.name}>{s.bookingName || s.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label htmlFor="modal-time">{t.modalTime}</label>
                    <select id="modal-time" value={form.time}
                      onChange={e => handleTimeChange(e.target.value)} required={step === 1}>
                      <option value="">{t.modalTimeOpt}</option>
                      {timeOptions.map(slot => {
                        const r = form.scenario ? getSlotRestriction(form.date, form.scenario, slot, reservations) : { blocked: false }
                        // Créneau déjà passé : MASQUÉ (pas seulement grisé) ;
                        // créneau réservé : visible mais non sélectionnable.
                        if (r.reason === 'past') return null
                        return (
                          <option key={slot} value={slot} disabled={r.reason === 'reserved'}>{slot}</option>
                        )
                      })}
                    </select>
                  </div>
                  <div className="form-group">
                    <label htmlFor="modal-players">{t.modalPlayers}</label>
                    <input id="modal-players" type="number" min="2" max="9" placeholder={t.modalPlayersPh}
                      value={form.players} onChange={e => set('players', e.target.value)} required={step === 1} />
                  </div>
                </div>

                {/* Step 2: Finalize */}
                <div className={`step-pane${step === 2 ? ' active' : ''}`} data-step-pane="2">
                  {summary}
                  {/* Étape scénario/heure sautée (réservation depuis la grille) :
                      le nombre de joueurs se choisit ici, sinon il serait
                      invérifiable dans une étape masquée. */}
                  {skipStep1 && (
                    <div className="form-group" style={{ marginTop: '1rem' }}>
                      <label htmlFor="modal-players-final">{t.modalPlayers}</label>
                      <input id="modal-players-final" type="number" min="2" max="9" placeholder={t.modalPlayersPh}
                        value={form.players} onChange={e => set('players', e.target.value)} />
                    </div>
                  )}
                  <div className="form-group" style={{ marginTop: '1rem' }}>
                    <label htmlFor="modal-message">{t.modalMessage}</label>
                    <textarea id="modal-message" rows={3} placeholder={t.modalMessagePh}
                      value={form.message} onChange={e => set('message', e.target.value)} />
                  </div>
                  <div className="form-group">
                    <label htmlFor="modal-occasion">{lang === 'en' ? 'Occasion / Special note' : 'Occasion / Note spéciale'}</label>
                    <input id="modal-occasion" type="text"
                      placeholder={lang === 'en' ? 'Birthday, first-timers, corporate...' : 'Birthday, first-timers, entreprise...'}
                      value={form.occasion} onChange={e => set('occasion', e.target.value)} />
                  </div>
                  <div className="inline-check">
                    <input id="modal-first-timer" type="checkbox"
                      checked={form.firstTimer} onChange={e => set('firstTimer', e.target.checked)} />
                    <label htmlFor="modal-first-timer">{lang === 'en' ? "I'm a first-timer" : 'Je suis un first-timer'}</label>
                  </div>
                  <div className="inline-check">
                    <input id="modal-waiver" type="checkbox"
                      checked={form.waiver} onChange={e => set('waiver', e.target.checked)} required={step === 2} />
                    <label htmlFor="modal-waiver">{lang === 'en' ? 'I confirm having accepted the safety waiver' : "Je confirme avoir accepté le waiver sécurité"}</label>
                  </div>
                  <div className="form-group">
                    <label htmlFor="modal-giftcard">{lang === 'en' ? 'Gift card amount (optional)' : 'Montant gift card (optionnel)'}</label>
                    <input id="modal-giftcard" type="number" min="0" step="1" placeholder="0"
                      value={form.giftCard} onChange={e => set('giftCard', e.target.value)} />
                  </div>
                </div>
              </div>

              <div className="step-actions">
                <button className="btn btn-outline" id="booking-step-back" type="button"
                  onClick={goBack} disabled={stepPos === 0}>
                  {t.bookingBack}
                </button>
                {stepPos < totalSteps - 1 && (
                  <button className="btn btn-primary" id="booking-step-next" type="button" onClick={goNext}>
                    {t.bookingNext}
                  </button>
                )}
                {stepPos === totalSteps - 1 && (
                  <button className="btn btn-primary" id="booking-step-submit" type="submit" disabled={submitting}>
                    {submitting ? '…' : t.modalSubmit}
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}
