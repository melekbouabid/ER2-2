import { useEffect } from 'react'
import { useApp } from './contexts/AppContext'
import T from './lib/translations'
import Nav from './components/Nav'
import Footer from './components/Footer'
import BookingModal from './components/BookingModal'
import Toast from './components/Toast'
import Home from './pages/Home'
import Scenarios from './pages/Scenarios'
import ScenarioDetail from './pages/ScenarioDetail'
import BookingPage from './pages/BookingPage'
import TarifsPage from './pages/TarifsPage'

const SCENARIO_IDS = ['scenario-jigsaw-1','scenario-jigsaw','scenario-pirates','scenario-lecter','scenario-guantanamo','scenario-mafia']

// The ambience track is quiet at the beginning — skip ahead like the original site did.
const AMBIENCE_START_SECONDS = 150

export default function App() {
  const { page, lang, navigate } = useApp()
  const t = T[lang] || T.fr

  useEffect(() => {
    document.documentElement.lang = lang
    const t = T[lang] || T.fr
    // The "POPULAIRE" chip on the featured pricing card is rendered by CSS content.
    document.documentElement.style.setProperty('--featured-label', `'${t.featuredLabel || 'POPULAIRE'}'`)
  }, [lang])

  // Ambience audio: autoplay with retries, start offset, and user-gesture unlock.
  useEffect(() => {
    const audio = document.getElementById('site-ambience-audio')
    if (!audio) return

    audio.loop = true
    audio.volume = 1

    const applyStartOffset = () => {
      const duration = Number.isFinite(audio.duration) ? audio.duration : 0
      if (duration <= AMBIENCE_START_SECONDS) return
      if (audio.currentTime >= AMBIENCE_START_SECONDS) return
      try { audio.currentTime = AMBIENCE_START_SECONDS } catch { /* media still initializing */ }
    }

    const isPlaying = () => !audio.paused && !audio.ended

    const tryPlay = async () => {
      if (isPlaying()) return true
      try {
        audio.muted = false
        await audio.play()
        applyStartOffset()
        return true
      } catch { return false }
    }

    const unlockEvents = ['pointerdown', 'touchstart', 'keydown']
    const unlock = async () => {
      if (await tryPlay()) unlockEvents.forEach(evt => document.removeEventListener(evt, unlock))
    }

    tryPlay()
    const timeouts = [200, 800, 1800].map(ms => setTimeout(tryPlay, ms))
    const retryId = setInterval(async () => { if (await tryPlay()) clearInterval(retryId) }, 1000)
    unlockEvents.forEach(evt => document.addEventListener(evt, unlock, { passive: true }))

    const onVisible = () => { if (document.visibilityState === 'visible') tryPlay() }
    document.addEventListener('visibilitychange', onVisible)
    audio.addEventListener('loadedmetadata', applyStartOffset)

    return () => {
      timeouts.forEach(clearTimeout)
      clearInterval(retryId)
      unlockEvents.forEach(evt => document.removeEventListener(evt, unlock))
      document.removeEventListener('visibilitychange', onVisible)
      audio.removeEventListener('loadedmetadata', applyStartOffset)
    }
  }, [])

  const isScenarioDetail = SCENARIO_IDS.includes(page)

  return (
    <>
      <Nav />
      <main>
        {page === 'home' && <Home />}
        {page === 'scenarios' && <Scenarios />}
        {isScenarioDetail && <ScenarioDetail scenarioId={page} />}
        {page === 'booking' && <BookingPage />}
        {page === 'tarifs' && <TarifsPage />}
      </main>
      <Footer />
      {(page === 'home' || page === 'tarifs') && (
        <a
          href="#"
          className="floating-reserve"
          onClick={(e) => { e.preventDefault(); navigate('booking') }}
        >
          {t.cta}
        </a>
      )}
      <BookingModal />
      <Toast />
      <audio id="site-ambience-audio" src="/dep.mp3" loop autoPlay preload="auto" playsInline
        style={{ position: 'absolute', left: '-9999px', width: '1px', height: '1px', opacity: 0, pointerEvents: 'none' }}
        aria-hidden="true"
      />
    </>
  )
}
