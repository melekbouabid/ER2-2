import { useEffect, useState } from 'react'
import { getNotifications, ACTION_META } from '../store'
import {
  dismissNotification, markNotificationAsRead, markAllNotificationsRead,
  getSettingValue, putSettingValue
} from '../api'

const EXPORT_EMAIL_KEY = 'notification_export_email'

export default function Notifications({ refresh }) {
  const notifs = getNotifications()
  const unreadCount = notifs.filter(n => !n.read).length

  // E-mail de l'export mensuel : chaque fin de mois, les notifications sont
  // envoyées en Excel à cette adresse puis supprimées du tableau de bord.
  const [exportEmail, setExportEmail] = useState('')
  const [emailStatus, setEmailStatus] = useState({ kind: '', text: '' })

  useEffect(() => {
    let cancelled = false
    getSettingValue(EXPORT_EMAIL_KEY).then(v => { if (!cancelled && v) setExportEmail(v) })
    return () => { cancelled = true }
  }, [])

  const saveExportEmail = async (e) => {
    e.preventDefault()
    setEmailStatus({ kind: '', text: '' })
    const clean = exportEmail.trim()
    if (clean && !clean.includes('@')) {
      setEmailStatus({ kind: 'error', text: 'Adresse e-mail invalide.' })
      return
    }
    try {
      await putSettingValue(EXPORT_EMAIL_KEY, clean)
      setEmailStatus({
        kind: 'success',
        text: clean
          ? 'Enregistré — les notifications seront exportées en Excel à ' + clean + ' à chaque fin de mois, puis supprimées.'
          : 'Adresse effacée — export mensuel désactivé.'
      })
    } catch (err) {
      setEmailStatus({ kind: 'error', text: err.message })
    }
  }

  const markAllRead = async () => {
    await markAllNotificationsRead()
    refresh()
  }

  const markRead = (id) => {
    markNotificationAsRead(id)
    refresh()
  }

  const remove = (id) => {
    // Confirmation avant suppression définitive (locale + backend).
    if (!confirm('Supprimer cette notification ?')) return
    dismissNotification(id)
    refresh()
  }

  return (
    <section>
      {/* ── Export mensuel automatique ─────────────────────────────────────── */}
      <div className="panel" style={{ marginBottom: '.7rem' }}>
        <div className="eyebrow">Export mensuel automatique</div>
        <h3 style={{ marginBottom: '.35rem' }}>Archivage des notifications</h3>
        <p style={{ color: 'var(--muted)', fontSize: '.84rem', marginBottom: '.7rem' }}>
          À chaque fin de mois, toutes les notifications du mois écoulé sont envoyées
          en fichier <strong>Excel</strong> à l'adresse ci-dessous, puis supprimées automatiquement.
        </p>
        <form onSubmit={saveExportEmail} style={{ display: 'flex', gap: '.55rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <input type="email" placeholder="ex : archives@theroom.tn" value={exportEmail}
            onChange={e => setExportEmail(e.target.value)}
            style={{ flex: '1 1 260px', border: '1px solid var(--line)', borderRadius: 10, background: 'var(--panel-2)', padding: '.6rem .75rem', outline: 'none' }} />
          <button className="btn" type="submit">Enregistrer</button>
        </form>
        {emailStatus.text && (
          <p className={emailStatus.kind === 'error' ? 'error' : 'success'}>{emailStatus.text}</p>
        )}
      </div>

      {/* ── Liste des notifications ────────────────────────────────────────── */}
      <div className="panel">
        <div className="eyebrow">Notifications</div>
        <h3 style={{ marginBottom: '.6rem' }}>Notifications de réservation</h3>
        {!notifs.length ? (
          <div className="empty">Aucune notification pour l'instant.</div>
        ) : (
          <div>
            {unreadCount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '.6rem' }}>
                <span style={{ fontSize: '.82rem', color: 'var(--muted)' }}>{unreadCount} non lu(s)</span>
                <button className="btn ghost small" type="button" onClick={markAllRead}>Tout marquer comme lu</button>
              </div>
            )}
            {notifs.map(n => {
              const meta = ACTION_META[n.action || n.type] || { label: n.action || 'Action', color: '#6b7280', bg: 'rgba(107,114,128,.1)', icon: '🔔' }
              const created = n.createdAt ? new Date(n.createdAt).toLocaleString() : '-'
              return (
                <div key={n.id}
                  className={'notification-item' + (n.read ? '' : ' unread')}
                  style={{ marginBottom: '.55rem', ...(n.read ? {} : { borderLeft: '3px solid ' + meta.color }) }}>
                  <div className="notification-header" style={{ marginBottom: '.35rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '.45rem' }}>
                      <span style={{ fontSize: '1rem' }}>{meta.icon}</span>
                      <span style={{
                        fontSize: '.72rem', fontWeight: 700, textTransform: 'uppercase',
                        letterSpacing: '.07em', padding: '.15rem .45rem', borderRadius: 999,
                        background: meta.bg, color: meta.color
                      }}>{meta.label}</span>
                      {!n.read && (
                        <span style={{ width: 7, height: 7, borderRadius: '50%', background: meta.color, display: 'inline-block' }} />
                      )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '.4rem', flexWrap: 'wrap' }}>
                      <span className="notification-time" style={{ fontSize: '.75rem' }}>{created}</span>
                      {!n.read && (
                        <button className="btn ghost small" type="button" onClick={() => markRead(n.id)}>Marquer comme lu</button>
                      )}
                      <button className="btn danger small" type="button" onClick={() => remove(n.id)}>🗑 Supprimer</button>
                    </div>
                  </div>
                  <div className="notification-message" style={{ fontSize: '.88rem', lineHeight: 1.5 }}>{n.message}</div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
