import { useState } from 'react'
import { getUserProfile, upsertProfile } from '../store'

export default function Profile({ sessionEmail, refresh }) {
  const profile = getUserProfile(sessionEmail)
  const [name, setName] = useState(profile && profile.name ? profile.name : '')
  const [photo, setPhoto] = useState(profile && profile.photo ? profile.photo : '')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const onPhotoFile = (e) => {
    const file = e.target.files && e.target.files[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => setPhoto(String(reader.result || ''))
    reader.readAsDataURL(file)
  }

  const submit = (e) => {
    e.preventDefault()
    setError(''); setSuccess('')
    if (!name.trim()) { setError('Le nom est requis.'); return }
    // Profil cosmétique (nom, photo) stocké localement — sans mot de passe.
    upsertProfile(sessionEmail, { name: name.trim(), photo })
    setSuccess('Profil mis à jour avec succès !')
    setTimeout(() => setSuccess(''), 3000)
    refresh()
  }

  return (
    <div className="panel">
      <div className="eyebrow">Paramètres du compte</div>
      <h3 style={{ marginBottom: '.6rem' }}>Modifier votre profil</h3>
      <form onSubmit={submit}>
        <div className="field">
          <label htmlFor="profile-email">E-mail (lecture seule)</label>
          <input id="profile-email" type="email" readOnly value={sessionEmail || ''} />
        </div>
        <div className="field">
          <label htmlFor="profile-name">Nom complet</label>
          <input id="profile-name" type="text" placeholder="Votre nom"
            value={name} onChange={e => setName(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="profile-photo">Photo de profil</label>
          <input id="profile-photo" type="file" accept="image/*" onChange={onPhotoFile} />
          <div className="profile-photo-preview">
            {photo
              ? <img src={photo} alt="Photo de profil" />
              : <div className="empty">Aucune photo sélectionnée.</div>}
          </div>
        </div>
        <button className="btn" type="submit">Enregistrer le profil</button>
        <p className="error">{error}</p>
        <p className="success">{success}</p>
      </form>
    </div>
  )
}
