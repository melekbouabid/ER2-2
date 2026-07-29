import { useApp } from '../contexts/AppContext'
import T from '../lib/translations'

export default function Footer() {
  const { navigate, lang } = useApp()
  const t = T[lang] || T.fr

  const go = (p, e) => { e.preventDefault(); navigate(p) }

  return (
    <footer className="site-footer" id="site-footer-contact">
      <div className="container">
        <div className="footer-contact-head">
          <h2>{t.contactTitle}</h2>
        </div>
        <div className="footer-contact-grid">
          <article className="footer-contact-card">
            <h3>{t.coords}</h3>
            <div className="footer-row"><span>📞</span><span>+216 12 345 678</span></div>
            <div className="footer-row"><span>✉️</span><span>contact@theroom.tn</span></div>
            <div className="footer-row"><span>📍</span><span>Tunis, Tunisie</span></div>
            <div className="footer-row">
              <span>📷</span>
              <a href="https://www.instagram.com/the_room_escape_game/" target="_blank" rel="noopener noreferrer">
                {t.igLabel}
              </a>
            </div>
          </article>
          <article className="footer-contact-card">
            <h3>{t.hours}</h3>
            <div className="footer-row"><span>📅</span><span>{lang === 'en' ? 'Monday – Sunday' : 'Lundi – Dimanche'}</span></div>
            <div className="footer-row"><span>⏰</span><span>{lang === 'en' ? '10:00 AM – 10:00 PM' : '10h00 – 22h00'}</span></div>
            <div style={{ marginTop: '1rem' }}>
              <a href="#" className="btn btn-primary" onClick={(e) => go('booking', e)}>{t.reserveNow}</a>
            </div>
          </article>
        </div>
      </div>
      <div className="container footer-inner">
        <span className="footer-brand">THE ROOM ESCAPE GAME</span>
        <span className="footer-copy">{t.footerCopy}</span>
      </div>
    </footer>
  )
}
