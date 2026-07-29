import { useEffect, useRef } from 'react'
import { useApp } from '../contexts/AppContext'
import T from '../lib/translations'
import { loadScenarios } from '../lib/scenarios'

function attach3DTilt(card) {
  if (!card) return
  const onMove = (e) => {
    const rect = card.getBoundingClientRect()
    const dx = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2)
    const dy = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2)
    card.style.transform = `perspective(800px) translateZ(30px) scale(1.07) rotateX(${(-dy * 8).toFixed(2)}deg) rotateY(${(dx * 10).toFixed(2)}deg)`
  }
  const onLeave = () => { card.style.transform = '' }
  card.addEventListener('mousemove', onMove)
  card.addEventListener('mouseleave', onLeave)
  return () => { card.removeEventListener('mousemove', onMove); card.removeEventListener('mouseleave', onLeave) }
}

export default function Scenarios() {
  const { navigate, openModal, lang } = useApp()
  const t = T[lang] || T.fr
  const scrollRef = useRef(null)
  const scenarios = loadScenarios()

  const go = (p, e) => { e.preventDefault(); navigate(p) }

  const scroll = (dir) => {
    const el = scrollRef.current
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: 'smooth' })
  }

  useEffect(() => {
    const cards = scrollRef.current ? scrollRef.current.querySelectorAll('.scenario-card') : []
    const cleanups = Array.from(cards).map(attach3DTilt)
    return () => cleanups.forEach(fn => fn && fn())
  }, [lang])

  return (
    <section className="page active" id="page-scenarios">
      <div className="scenarios-page">
        <div className="container">
          {/* Titre de la page (il manquait depuis le port React). */}
          <div className="section-header">
            <span className="section-eyebrow">{t.scenEye}</span>
            <h2 className="section-title">{t.scenTitle}</h2>
          </div>
          <div className="h-scroll-shell">
            <div className="h-scroll-controls" aria-hidden="true">
              <button className="h-scroll-btn" type="button" onClick={() => scroll(-1)}>&#8249;</button>
              <button className="h-scroll-btn" type="button" onClick={() => scroll(1)}>&#8250;</button>
            </div>
            <div className="scenarios-scroll" id="scenarios-scroll" ref={scrollRef}>
              {scenarios.map((sc, i) => {
                const available = sc.available !== false
                const timeLabel = (sc.tags && sc.tags.time) || sc.duration || '60 min'
                const diffClass = (sc.tags && sc.tags.difficultyClass) || 'diff-medium'
                return (
                  <article key={sc.id} className={`scenario-card${available ? '' : ' scenario-card-unavailable'}`}>
                    <div className="scenario-image">
                      <img src={sc.image} alt={sc.name} />
                      <div className="scenario-overlay"><h3>{sc.name}</h3></div>
                    </div>
                    <div className="scenario-body">
                      <div className="scenario-topline">
                        <span className="tag tag-time">{timeLabel}</span>
                        <span className={`diff-label ${diffClass}`}>{sc.difficulty}</span>
                      </div>
                      <p className="scenario-desc">{sc.description}</p>
                      <div className="scenario-access">
                        {(sc.access || []).map((a, j) => <span key={j}>{a}</span>)}
                      </div>
                      <div className="scenario-actions">
                        <a href="#" className="btn btn-outline" onClick={e => go(sc.id, e)}>{t.explore}</a>
                        {available
                          ? <button type="button" className="btn btn-primary" onClick={() => openModal(sc.bookingName || sc.name)}>{t.book}</button>
                          : <span className="btn btn-primary" aria-disabled="true" tabIndex={-1}>{t.unavailable}</span>
                        }
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
