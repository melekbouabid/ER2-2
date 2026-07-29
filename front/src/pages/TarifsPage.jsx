import { useApp } from '../contexts/AppContext'
import T from '../lib/translations'

export default function TarifsPage() {
  const { navigate, lang } = useApp()
  const t = T[lang] || T.fr

  const go = (p, e) => { e.preventDefault(); navigate(p) }
  const prices = [40, 35, 30]
  const featured = [false, true, false]

  return (
    <section className="page active" id="page-tarifs">
      <div className="tarifs-page">
        <div className="container">
          <div className="section-header">
            <span className="section-eyebrow">{t.tarifsEye}</span>
            <h2 className="section-title">{t.tarifsTitle}</h2>
            <p className="section-copy">{t.tarifsCopy}</p>
          </div>
          <div className="pricing-grid">
            {prices.map((price, i) => (
              <article key={i} className={`pricing-card reveal visible${featured[i] ? ' featured' : ''}`} style={i ? { transitionDelay: `${i * 0.1}s` } : undefined}>
                <div className="pricing-ew">{(t.pricingNames || [])[i]}</div>
                <div className="pricing-amount">
                  <div className="price">{price}</div>
                  <div className="unit">{t.pricingUnit}</div>
                </div>
                <ul className="pricing-features">
                  {((t.pricingFeatures || [])[i] || []).map((feat, j) => (
                    <li key={j}>{feat}</li>
                  ))}
                </ul>
                <a href="#" className={`btn ${featured[i] ? 'btn-primary' : 'btn-outline'}`} onClick={e => go('booking', e)}>{t.book}</a>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
