import { useEffect, useRef } from 'react'
import { useApp } from '../contexts/AppContext'
import T from '../lib/translations'

function RevealWrapper({ children, delay }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const obs = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { el.classList.add('visible'); obs.unobserve(el) }
    }, { threshold: 0.12 })
    obs.observe(el)
    return () => obs.disconnect()
  }, [])
  return (
    <div ref={ref} className="reveal" style={delay ? { transitionDelay: delay } : undefined}>
      {children}
    </div>
  )
}

export default function Home() {
  const { navigate, openModal, lang } = useApp()
  const t = T[lang] || T.fr
  const heroRef = useRef(null)

  const go = (p, e) => { e.preventDefault(); navigate(p) }

  // Flashlight effect
  useEffect(() => {
    const zone = heroRef.current
    if (!zone) return
    const update = (x, y) => {
      const rect = zone.getBoundingClientRect()
      if (!rect.width) return
      zone.style.setProperty('--flash-x', Math.max(0, Math.min(100, (x - rect.left) / rect.width * 100)) + '%')
      zone.style.setProperty('--flash-y', Math.max(0, Math.min(100, (y - rect.top) / rect.height * 100)) + '%')
    }
    const onPointer = (e) => update(e.clientX, e.clientY)
    const onTouch = (e) => { const t = e.touches[0]; if (t) update(t.clientX, t.clientY) }
    const onLeave = () => { zone.style.setProperty('--flash-x', '50%'); zone.style.setProperty('--flash-y', '50%') }
    zone.addEventListener('pointermove', onPointer, { passive: true })
    zone.addEventListener('touchmove', onTouch, { passive: true })
    zone.addEventListener('mouseleave', onLeave)
    return () => {
      zone.removeEventListener('pointermove', onPointer)
      zone.removeEventListener('touchmove', onTouch)
      zone.removeEventListener('mouseleave', onLeave)
    }
  }, [])

  return (
    <section className="page active" id="page-home">

      {/* Hero */}
      <div className="home-hero flashlight-zone" id="hero-flashlight" ref={heroRef}>
        <div className="hero-media" aria-hidden="true">
          <picture>
            <source media="(max-width: 759px)" srcSet="/img/ss.png" />
            <img src="/img/scary.png" alt="" />
          </picture>
        </div>
        <div className="hero-badge">
          <span className="hero-badge-dot"></span>
          {t.heroBadge}
        </div>
        <h1 className="hero-title" data-text="THE ROOM">THE<span className="red room-word">R
            {/* Le « OO » de ROOM : deux anneaux entrelacés avec une serrure au
                centre, reprenant exactement le logo (teinte claire, sans rouge). */}
            <svg className="oo-lock" viewBox="0 0 56 34" role="img" aria-label="OO">
              <defs>
                {/* Découpe réellement transparente autour de la serrure : le fond
                    du hero reste visible (avant : aplat sombre #0c0e15). */}
                <mask id="oo-lock-hole" maskUnits="userSpaceOnUse">
                  <rect width="56" height="34" fill="#fff" />
                  <circle cx="28" cy="14" r="5.7" fill="#000" />
                  <path d="M24.0 25.6 L26.2 13.6 h3.6 L32.0 25.6 Z" fill="#000" />
                </mask>
              </defs>
              {/* Deux anneaux entrelacés, percés autour de la serrure */}
              <g mask="url(#oo-lock-hole)">
                <circle cx="17.5" cy="17" r="15" fill="none" stroke="currentColor" strokeWidth="3" />
                <circle cx="38.5" cy="17" r="15" fill="none" stroke="currentColor" strokeWidth="3" />
              </g>
              {/* Serrure en simple contour : l'intérieur du trou de clé est transparent */}
              <path
                d="M26.34 17.86 L25.4 24.4 L30.6 24.4 L29.66 17.86 A4.2 4.2 0 1 0 26.34 17.86 Z"
                fill="none" stroke="currentColor" strokeWidth="1.6"
              />
            </svg>M</span><span className="hero-title-sub">ESCAPE GAME</span></h1>
        <p className="hero-sub" dangerouslySetInnerHTML={{ __html: t.heroSub }} />
        <p className="hero-tagline" id="hero-tagline">{t.heroTagline}</p>
        <div className="hero-actions">
          <a href="#" className="btn btn-primary hero-cta-main" onClick={e => go('booking', e)}>{t.heroBtn1}</a>
          <a href="#" className="btn btn-outline" onClick={e => go('scenarios', e)}>{t.heroBtn2}</a>
        </div>
        <div className="hero-logo-strip">
          <img src="/img/logo.png" alt="The Room Tunisia" />
        </div>
        <div className="hero-scroll-hint">{t.scrollHint}</div>
      </div>

      {/* Features */}
      <section className="features-section">
        <div className="container">
          <div className="section-header">
            <span className="section-eyebrow">{t.featEye}</span>
            <h2 className="section-title">{t.featTitle}</h2>
            <p className="section-copy">{t.featCopy}</p>
          </div>
          <div className="features-grid">
            {(t.cards || []).map(([title, desc], i) => (
              <RevealWrapper key={i} delay={i ? `${i * 0.1}s` : undefined}>
                <div className="feature-card">
                  <div className="feature-icon">{['🎭','👥','⏱'][i]}</div>
                  <h3>{title}</h3>
                  <p>{desc}</p>
                </div>
              </RevealWrapper>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="home-faq-section">
        <div className="container">
          <div className="section-header">
            <span className="section-eyebrow">{t.faqEye}</span>
            <h2 className="section-title">{t.faqTitle}</h2>
          </div>
          <div className="home-faq-list">
            {(t.faqItems || []).map(([question, answer], i) => (
              <RevealWrapper key={i} delay={i ? `${i * 0.05}s` : undefined}>
                <details className="home-faq-item" open={i === 2}>
                  <summary className="home-faq-question">{question}<span className="faq-icon">+</span></summary>
                  <div className="home-faq-answer"><p>{answer}</p></div>
                </details>
              </RevealWrapper>
            ))}
          </div>
        </div>
      </section>

      {/* Location */}
      <section className="home-location-section">
        <div className="container">
          <div className="section-header">
            <span className="section-eyebrow">{t.locEye}</span>
            <h2 className="section-title">{t.locTitle}</h2>
          </div>
          <RevealWrapper>
            <div className="location-card">
              <div className="location-card-top">
                <div>
                  <h2>The Room — Tunis</h2>
                  <p>{t.locSub}</p>
                </div>
                <div className="location-actions">
                  <a href="https://maps.google.com/?q=The+Room+Escape+Game+Tunis" target="_blank" rel="noopener" className="btn btn-outline">{t.locBtn1}</a>
                  <a href="#" className="btn btn-primary" onClick={e => go('booking', e)}>{t.locBtn2}</a>
                </div>
              </div>
              <div className="location-map">
                <iframe
                  src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3194.6!2d10.1689287!3d36.8536969!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x12fd33563fb1afad%3A0xd1e0353f2a6e4df9!2sThe%20Room%20Escape%20Game!5e0!3m2!1sfr!2stn!4v1700000000000"
                  allowFullScreen loading="lazy" referrerPolicy="no-referrer-when-downgrade"
                  title="Carte The Room Escape Game Tunis"
                />
              </div>
            </div>
          </RevealWrapper>
        </div>
      </section>

      {/* Pathways */}
      <section className="pathways-section">
        <div className="container">
          <div className="section-header">
            <span className="section-eyebrow">{t.pathwaysEye}</span>
            <h2 className="section-title">{t.pathwaysTitle}</h2>
            <p className="section-copy">{t.pathwaysCopy}</p>
          </div>
          <div className="pathways-grid">
            <RevealWrapper>
              <article className="pathway-card">
                <span className="pathway-kicker">{t.pFirstKicker}</span>
                <h3>{t.pFirstTitle}</h3>
                <p>{t.pFirstCopy}</p>
                <a href="#" className="btn btn-outline" onClick={e => go('scenario-pirates', e)}>{t.pFirstBtn}</a>
              </article>
            </RevealWrapper>
            <RevealWrapper delay="0.08s">
              <article className="pathway-card">
                <span className="pathway-kicker">{t.pProKicker}</span>
                <h3>{t.pProTitle}</h3>
                <p>{t.pProCopy}</p>
                <a href="#" className="btn btn-primary" onClick={e => go('scenario-jigsaw', e)}>{t.pProBtn}</a>
              </article>
            </RevealWrapper>
            <RevealWrapper delay="0.16s">
              <article className="pathway-card">
                <span className="pathway-kicker">{t.pCorpKicker}</span>
                <h3>{t.pCorpTitle}</h3>
                <p>{t.pCorpCopy}</p>
                <a href="#" className="btn btn-outline" onClick={e => go('booking', e)}>{t.pCorpBtn}</a>
              </article>
            </RevealWrapper>
          </div>
        </div>
      </section>

      {/* Hall of Fame */}
      <section className="hall-section">
        <div className="container">
          <div className="section-header">
            <span className="section-eyebrow">{t.hallEye}</span>
            <h2 className="section-title">{t.hallTitle}</h2>
          </div>
          <div className="hall-grid">
            {(t.hallCards || []).map((card, i) => (
              <RevealWrapper key={i} delay={i ? `${i * 0.08}s` : undefined}>
                <article className="hall-card">
                  <h3 className="hall-team">{card.team}</h3>
                  <div className="hall-meta">{card.meta}</div>
                  <p className="hall-quote">{card.quote}</p>
                </article>
              </RevealWrapper>
            ))}
          </div>
        </div>
      </section>

      {/* Safety */}
      <section className="safety-section">
        <div className="container">
          <RevealWrapper>
            <article className="safety-doc">
              <h3>{t.safetyTitle}</h3>
              <p>{t.safetyCopy}</p>
              <ul className="safety-points">
                <li>{t.safety1}</li>
                <li>{t.safety2}</li>
                <li>{t.safety3}</li>
              </ul>
            </article>
          </RevealWrapper>
        </div>
      </section>

    </section>
  )
}
