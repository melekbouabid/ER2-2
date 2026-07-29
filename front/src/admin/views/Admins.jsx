import { useCallback, useEffect, useState } from 'react'
import { apiListAdmins, apiCreateAdmin, apiDeleteAdmin } from '../api'

// Gestion des comptes admin — 100 % backend (bcrypt en base).
// Aucun mot de passe ne transite par localStorage.
export default function Admins({ sessionEmail }) {
  const [admins, setAdmins] = useState([])
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('ADMIN')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const reload = useCallback(() => {
    apiListAdmins().then(setAdmins).catch(err => setError(err.message))
  }, [])

  useEffect(() => { reload() }, [reload])

  const addAdmin = async (e) => {
    e.preventDefault()
    setError(''); setSuccess('')
    try {
      await apiCreateAdmin(email.trim().toLowerCase(), password, role)
      setSuccess('Admin créé — il peut se connecter immédiatement.')
      setEmail(''); setPassword(''); setRole('ADMIN')
      reload()
    } catch (err) {
      setError(err.message)
    }
  }

  const deleteAdmin = async (a) => {
    if (!confirm("Supprimer l'admin " + a.email + ' ?')) return
    setError(''); setSuccess('')
    try {
      await apiDeleteAdmin(a.id)
      reload()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <section>
      <div className="panel" style={{ marginBottom: '.7rem' }}>
        <div className="eyebrow">Gestion des admins</div>
        <h3 style={{ marginBottom: '.6rem' }}>Ajouter un nouvel admin</h3>
        <form onSubmit={addAdmin}>
          <div className="field">
            <label htmlFor="new-admin-email">E-mail</label>
            <input id="new-admin-email" type="email" required value={email}
              onChange={e => setEmail(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="new-admin-password">Mot de passe (6 caractères minimum)</label>
            <input id="new-admin-password" type="password" required minLength={6} value={password}
              onChange={e => setPassword(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="new-admin-role">Rôle</label>
            <select id="new-admin-role" required value={role} onChange={e => setRole(e.target.value)}>
              <option value="ADMIN">Admin (Réservations uniquement)</option>
              <option value="SUPER_ADMIN">Super Admin (Accès complet)</option>
            </select>
          </div>
          <button className="btn" type="submit">Ajouter un admin</button>
          <p className="error">{error}</p>
          <p className="success">{success}</p>
        </form>
      </div>
      <div className="panel">
        <h3>Admins actuels</h3>
        <ul className="admin-list">
          {!admins.length && <li className="empty">Chargement…</li>}
          {admins.map(a => {
            const lock = ['superadmin@gmail.com', 'admin@gmail.com'].includes(a.email)
            const self = a.email === sessionEmail
            const hint = lock ? 'Compte par défaut' : (self ? 'Session actuelle' : (a.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Admin'))
            return (
              <li key={a.id} className="admin-item">
                <span>{a.email}{hint ? ' — ' + hint : ''}</span>
                <button className="btn danger small" type="button" disabled={lock || self}
                  onClick={() => deleteAdmin(a)}>Supprimer</button>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
