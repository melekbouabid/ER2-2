import { useState } from 'react'

export default function Login({ onLogin }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const ok = await onLogin(email.trim(), password)
      if (!ok) setError('Identifiants incorrects.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="auth-shell">
      <article className="auth-card">
        <div className="eyebrow">Accès Admin</div>
        <h1 className="title">Tableau de bord The Room</h1>
        <p className="sub">Connectez-vous pour gérer les réservations, les admins, les métriques et les rapports.</p>
        <form onSubmit={submit}>
          <div className="field">
            <label htmlFor="login-email">E-mail</label>
            <input id="login-email" type="email" required autoComplete="username"
              value={email} onChange={e => setEmail(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="login-password">Mot de passe</label>
            <input id="login-password" type="password" required autoComplete="current-password"
              value={password} onChange={e => setPassword(e.target.value)} />
          </div>
          <button className="btn" type="submit" disabled={busy}>{busy ? 'Connexion…' : 'Se connecter'}</button>
          <p className="error">{error}</p>
        </form>
      </article>
    </section>
  )
}
