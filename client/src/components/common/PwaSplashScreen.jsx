import { useEffect, useState } from 'react'

const SPLASH_HOLD_MS = 950
const SPLASH_UNMOUNT_MS = 1250

let hasCompletedLaunchSplash = false

function isExcludedSplashRoute() {
  if (typeof window === 'undefined') return true
  const path = window.location.pathname || ''
  const hash = window.location.hash || ''
  return hash.includes('google_token=') || path.startsWith('/reset-password')
}

function shouldShowLaunchSplash() {
  if (typeof window === 'undefined' || hasCompletedLaunchSplash) return false
  return !isExcludedSplashRoute()
}

export default function PwaSplashScreen() {
  const [visible, setVisible] = useState(shouldShowLaunchSplash)
  const [exiting, setExiting] = useState(false)

  useEffect(() => {
    const onPageShow = (event) => {
      if (event.persisted && !isExcludedSplashRoute()) {
        hasCompletedLaunchSplash = false
        setExiting(false)
        setVisible(true)
      }
    }
    window.addEventListener('pageshow', onPageShow)
    return () => window.removeEventListener('pageshow', onPageShow)
  }, [])

  useEffect(() => {
    document.documentElement.classList.remove('pwa-booting')
    if (!visible) return undefined

    const exitTimer = window.setTimeout(() => {
      hasCompletedLaunchSplash = true
      setExiting(true)
    }, SPLASH_HOLD_MS)
    const unmountTimer = window.setTimeout(() => {
      setVisible(false)
    }, SPLASH_UNMOUNT_MS)

    return () => {
      window.clearTimeout(exitTimer)
      window.clearTimeout(unmountTimer)
    }
  }, [visible])

  if (!visible) return null

  return (
    <div
      id="pwa-splash-screen"
      className={`pwa-splash${exiting ? ' is-exiting' : ''}`}
      role="status"
      aria-live="polite"
      aria-label="Loading Nethaji Tea Company"
    >
      {/* Ambient radial emerald/gold aura + floating aroma particles */}
      <div className="pwa-splash-aura" aria-hidden="true" />
      <div className="pwa-splash-particles" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
        <span />
        <span />
      </div>

      {/* Ornate inset hairline frame with corner flourishes */}
      <div className="pwa-splash-frame" aria-hidden="true">
        <span className="pwa-corner pwa-corner-tl" />
        <span className="pwa-corner pwa-corner-tr" />
        <span className="pwa-corner pwa-corner-bl" />
        <span className="pwa-corner pwa-corner-br" />
      </div>

      {/* Central responsive luxury crest */}
      <div className="pwa-splash-core">
        {/* Animated aromatic tea steam */}
        <svg className="pwa-splash-steam" viewBox="0 0 120 48" fill="none" aria-hidden="true">
          <path d="M36 44C30 33 42 24 35 12C33 8 36 4 39 2" />
          <path d="M60 46C53 33 67 22 59 9C57 5 60 2 62 1" />
          <path d="M84 44C78 33 90 24 83 12C81 8 84 4 87 2" />
        </svg>

        <div className="pwa-splash-crest-wrap">
          <div className="pwa-splash-ring-outer" aria-hidden="true" />
          <div className="pwa-splash-ring-inner" aria-hidden="true" />
          <div className="pwa-splash-logo-shell">
            <img
              src="/pwa-512x512.png"
              alt="Nethaji Tea Company"
              className="pwa-splash-logo"
              decoding="sync"
            />
          </div>
        </div>

        <div className="pwa-splash-eyebrow">EST. 1985 &bull; ODDANCHATRAM</div>

        <div className="pwa-splash-script" aria-hidden="true">
          Royal Assam Heritage
        </div>

        <h2 className="pwa-splash-title">Nethaji Tea Company</h2>

        <p className="pwa-splash-tagline">
          Single-Origin Upper Assam Estates &bull; Pure &amp; Aromatic
        </p>

        {/* Smooth 2-second gold progress meter */}
        <div className="pwa-splash-progress-wrap" aria-hidden="true">
          <div className="pwa-splash-progress-track">
            <div className="pwa-splash-progress-fill" />
          </div>
          <span className="pwa-splash-status">Steeping Fresh Harvest...</span>
        </div>
      </div>
    </div>
  )
}
