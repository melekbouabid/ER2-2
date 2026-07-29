import { useEffect, useRef } from 'react'
import { useApp } from '../contexts/AppContext'
import T from '../lib/translations'
import { DEFAULT_SCENARIOS } from '../lib/scenarios'

export default function ScenarioDetail({ scenarioId }) {
  const { navigate, openModal, lang } = useApp()
  const t = T[lang] || T.fr
  const videoRef = useRef(null)

  const idx = DEFAULT_SCENARIOS.findIndex(s => s.id === scenarioId)
  const sc = DEFAULT_SCENARIOS[idx]

  const title = sc ? sc.detailTitle : ''
  const eyebrow = t.detailEyebrows ? t.detailEyebrows[idx] : (sc && sc.detailEyebrow)
  const players = t.detailPlayers ? t.detailPlayers[idx] : (sc && sc.detailPlayers)
  const difficulty = t.detailDifficulty ? t.detailDifficulty[idx] : (sc && sc.detailDifficulty)
  const description = t.detailDescriptions ? t.detailDescriptions[idx] : (sc && sc.detailDescription)
  const pricing = t.detailPricing || (sc && sc.pricingHtml) || ''
  const successLabel = t.detailSuccessLabel || 'Taux de réussite'
  const locationLabel = t.locationLabel || '📍 Localisation'
  const diffClass = (sc && sc.tags && sc.tags.difficultyClass) || 'diff-medium'
  const diffStyle = diffClass === 'diff-hard' ? { color: 'var(--red-l)' } : diffClass === 'diff-medium' ? { color: 'var(--amber)' } : {}

  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    v.muted = true
    v.currentTime = 0
    requestAnimationFrame(() => requestAnimationFrame(() => v.play().catch(() => {})))
    return () => { v.pause() }
  }, [scenarioId])

  if (!sc) return null

  return (
    <section className={`page active`} id={`page-${scenarioId}`}>
      <div className="detail-page">
        <div className="container">
          <button type="button" className="detail-back-btn" onClick={() => navigate('scenarios')}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="15 18 9 12 15 6"></polyline>
            </svg>
            <span>{lang === 'en' ? 'Back to scenarios' : 'Retour aux scénarios'}</span>
          </button>
          <article className="detail-card">
            <div className="detail-media">
              <video ref={videoRef} src={sc.video} autoPlay muted loop playsInline preload="auto" />
            </div>
            <div className="detail-content">
              <h2>{title || sc.detailTitle}</h2>
              <div className="detail-eyebrow">{eyebrow || sc.detailEyebrow}</div>
              <div className="detail-badges">
                <span className="detail-badge">{players || sc.detailPlayers}</span>
                <span className="detail-badge" style={diffStyle}>{difficulty || sc.detailDifficulty}</span>
                <span className="detail-badge">⏱ 60 min</span>
                <span className="detail-badge">
                  <a href="https://www.google.com/maps/place/The+Room+Escape+Game/@36.8536969,10.1689287,17z" target="_blank" rel="noopener">{locationLabel}</a>
                </span>
              </div>
              <div className="detail-description">{description || sc.detailDescription}</div>
              <div className="detail-pricing" dangerouslySetInnerHTML={{ __html: pricing || sc.pricingHtml }} />
              <div className="success-wrap">
                <div className="success-header">
                  <span className="success-lbl">{successLabel}</span>
                  <span className="success-val">{sc.successRate}</span>
                </div>
                <div className="success-track">
                  <div className="success-fill" style={{ width: sc.successRate }} />
                </div>
              </div>
              <button type="button" className="btn btn-primary" onClick={() => openModal(sc.bookingName || sc.name)}>
                {t.reserveNow}
              </button>
            </div>
          </article>
        </div>
      </div>
    </section>
  )
}
