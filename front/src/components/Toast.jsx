import { useApp } from '../contexts/AppContext'

// Message de confirmation global : grand encart centré AU MILIEU de l'écran
// (même présentation que les avertissements de créneau), pas dans un coin.
export default function Toast() {
  const { toast } = useApp()
  if (!toast) return null
  return (
    <div className="slot-warning-overlay" role="alert" aria-live="assertive">
      <div className="slot-warning-box toast-success-box">
        <span className="slot-warning-icon" aria-hidden="true">✅</span>
        <span>{toast}</span>
      </div>
    </div>
  )
}
