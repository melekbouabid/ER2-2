import { useState, useEffect } from 'react'
import { useApp } from '../contexts/AppContext'
import T from '../lib/translations'

const SPECIAL = new Set(['scenario-jigsaw','scenario-jigsaw-1','scenario-pirates','scenario-lecter','scenario-guantanamo','scenario-mafia'])

export default function Nav() {
  const { page, navigate, lang, setLang } = useApp()
  const [scrolled, setScrolled] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const t = T[lang] || T.fr

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 30)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // The drawer/overlay CSS is driven by this body class (see index.css).
  useEffect(() => {
    document.body.classList.toggle('mobile-nav-open', mobileOpen)
    return () => document.body.classList.remove('mobile-nav-open')
  }, [mobileOpen])

  // Close the drawer with Escape, like the original site.
  useEffect(() => {
    if (!mobileOpen) return
    const onKey = (e) => { if (e.key === 'Escape') setMobileOpen(false) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [mobileOpen])

  const isActive = (linkPage) =>
    linkPage === page || (SPECIAL.has(page) && linkPage === 'scenarios')

  const go = (p, e) => {
    if (e) e.preventDefault()
    navigate(p)
    setMobileOpen(false)
  }

  const goContact = (e) => {
    e.preventDefault()
    setMobileOpen(false)
    const el = document.getElementById('site-footer-contact')
    if (el) el.scrollIntoView({ behavior: 'smooth' })
  }

  const pages = ['home','scenarios','booking','tarifs']

  return (
    <>
      <header className={`site-header${scrolled ? ' scrolled' : ''}`} id="siteHeader">
        <div className="container nav-inner">
          <a href="#" className="brand" onClick={(e) => go('home', e)} aria-label="Accueil">
            <span className="brand-dot"></span>
            <img src="/img/logo.png" alt="The Room" />
          </a>
          <nav className="nav-links" aria-label="Navigation principale">
            {pages.map((p, i) => (
              <a key={p} href="#" className={`nav-link${isActive(p) ? ' active' : ''}`} onClick={(e) => go(p, e)}>
                {t.nav[i]}
              </a>
            ))}
            <a href="#site-footer-contact" className="nav-link" onClick={goContact}>{t.nav[4]}</a>
          </nav>
          <div className="nav-right">
            <div className="lang-switcher">
              <span className="lang-label">Lang</span>
              <select
                id="language-select"
                value={lang}
                onChange={e => setLang(e.target.value)}
                aria-label="Language selector"
              >
                <option value="fr">FR</option>
                <option value="en">EN</option>
              </select>
            </div>
            <button
              className="mobile-menu-btn"
              id="mobile-menu-btn"
              type="button"
              aria-label="Open navigation"
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen(true)}
            >☰</button>
          </div>
        </div>
      </header>

      <div
        className="mobile-nav-overlay"
        aria-hidden={!mobileOpen}
        onClick={() => setMobileOpen(false)}
      />
      <aside className="mobile-nav-drawer" aria-hidden={!mobileOpen}>
        <div className="mobile-nav-head">
          <span className="mobile-nav-title">Navigation</span>
          <button className="mobile-nav-close" type="button" aria-label="Close navigation" onClick={() => setMobileOpen(false)}>×</button>
        </div>
        <ul className="mobile-nav-links">
          {pages.map((p, i) => (
            <li key={p}>
              <a href="#" className={`mobile-sidebar-link${isActive(p) ? ' active' : ''}`} onClick={(e) => go(p, e)}>
                {t.nav[i]}
              </a>
            </li>
          ))}
          <li>
            <a href="#site-footer-contact" className="mobile-sidebar-link" onClick={goContact}>{t.nav[4]}</a>
          </li>
        </ul>
        <div className="lang-switcher" style={{ marginTop: 'auto' }}>
          <span className="lang-label">Lang</span>
          <select
            value={lang}
            onChange={e => { setLang(e.target.value); setMobileOpen(false) }}
            aria-label="Mobile language selector"
          >
            <option value="fr">FR</option>
            <option value="en">EN</option>
          </select>
        </div>
      </aside>
    </>
  )
}
