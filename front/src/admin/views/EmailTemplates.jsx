import { useState } from 'react'
import { getEmailTemplate, saveEmailTemplate } from '../store'

export default function EmailTemplates() {
  const template = getEmailTemplate()
  const [subject, setSubject] = useState(template.subject)
  const [body, setBody] = useState(template.body)
  const [success, setSuccess] = useState('')

  const submit = (e) => {
    e.preventDefault()
    if (subject.trim() && body.trim()) {
      saveEmailTemplate(subject, body)
      setSuccess("Modèle d'e-mail enregistré avec succès !")
      setTimeout(() => setSuccess(''), 3000)
    }
  }

  return (
    <div className="panel">
      <div className="eyebrow">Gestion des e-mails</div>
      <h3 style={{ marginBottom: '.6rem' }}>E-mail de confirmation de réservation</h3>
      <form onSubmit={submit}>
        <div className="field full">
          <label htmlFor="email-template-subject">Sujet</label>
          <input id="email-template-subject" type="text" placeholder="Sujet de l'e-mail"
            value={subject} onChange={e => setSubject(e.target.value)} />
        </div>
        <div className="field full">
          <label htmlFor="email-template-body">Corps de l'e-mail</label>
          <textarea id="email-template-body" rows={8}
            placeholder="Contenu de l'e-mail. Utilisez {customerName}, {scenarioName}, {date}, {time}, {players} comme variables"
            value={body} onChange={e => setBody(e.target.value)} />
        </div>
        <button className="btn" type="submit">Enregistrer le modèle</button>
        <p className="success">{success}</p>
      </form>
      <div style={{ marginTop: '1.5rem', paddingTop: '1.5rem', borderTop: '1px solid var(--line)' }}>
        <h4>Variables disponibles</h4>
        <p style={{ color: 'var(--muted)', fontSize: '.85rem', lineHeight: 1.5 }}>
          {'{customerName}'} - Nom du client<br />
          {'{scenarioName}'} - Titre du scénario<br />
          {'{date}'} - Date de réservation<br />
          {'{time}'} - Heure de réservation<br />
          {'{players}'} - Nombre de joueurs
        </p>
      </div>
    </div>
  )
}
