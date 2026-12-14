import { usePwa } from '../../context/PwaContext.jsx'
import PwaSplashScreen from './PwaSplashScreen.jsx'

const DownloadIcon = ({ size = 16 }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} style={{ width: size, height: size, flexShrink: 0 }}>
    <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </svg>
)

export function InstallAppButton({ variant = 'nav' }) {
  const pwa = usePwa()
  if (!pwa || pwa.isInstalled) return null

  if (variant === 'footer') {
    return (
      <button
        type="button"
        id="footer-install-app-btn"
        className="pwa-footer-install-btn"
        onClick={pwa.triggerInstall}
      >
        <DownloadIcon size={15} />
        <span>Install App (Android, iOS & Desktop)</span>
      </button>
    )
  }

  if (variant === 'auth') {
    return (
      <button
        type="button"
        id="auth-install-app-btn"
        className="pwa-auth-install-btn"
        onClick={pwa.triggerInstall}
      >
        <DownloadIcon size={15} />
        <span>Install App on Phone or Desktop</span>
      </button>
    )
  }

  return (
    <button
      type="button"
      id="nav-install-app-btn"
      className="pwa-nav-install-btn"
      onClick={pwa.triggerInstall}
      title="Install Nethaji Tea App"
      aria-label="Install Nethaji Tea App"
    >
      <DownloadIcon size={15} />
      <span className="pwa-nav-install-label">Install</span>
    </button>
  )
}

export function PwaOverlay() {
  const pwa = usePwa()
  if (!pwa) return null

  const {
    showInstallGuide,
    setShowInstallGuide,
    platform,
    canNativePrompt,
    triggerInstall,
    updateReadyBanner,
    dismissUpdateBanner,
    applyUpdate,
  } = pwa

  const primaryGuide = platform.isIOS
    ? {
        badge: 'iPhone / iPad (Safari)',
        steps: [
          'Open this site in Safari on your iPhone or iPad.',
          'Tap the Share icon (box with upward arrow) in the toolbar.',
          'Scroll down and tap "Add to Home Screen", then tap "Add".',
        ],
      }
    : platform.isMac && platform.isSafari
    ? {
        badge: 'macOS (Safari)',
        steps: [
          'In Safari on macOS, open File in the top menu bar.',
          'Click "Add to Dock..." (or click Share in the toolbar -> Add to Dock).',
          'Launch Nethaji Tea anytime directly from your Mac Dock.',
        ],
      }
    : platform.isAndroid
    ? {
        badge: 'Android (Chrome / Edge)',
        steps: [
          'Tap the browser menu icon (⋮) at the top-right corner.',
          'Tap "Add to Home screen" or "Install app".',
          'Confirm "Install" to add the icon to your home screen.',
        ],
      }
    : {
        badge: 'Desktop (Windows / Linux / macOS)',
        steps: [
          'Look for the Install icon in the right side of Chrome or Edge address bar, or open the browser menu (⋮ / ⋯).',
          'Select "Install Nethaji Tea Company" (or Apps -> Install this site as an app).',
          'It opens in its own standalone app window and updates automatically.',
        ],
      }

  return (
    <>
      <PwaSplashScreen />
      {updateReadyBanner && (
        <div className="pwa-update-banner" role="status" aria-live="polite">
          <span>A new version of Nethaji Tea is ready.</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={applyUpdate}>
              Refresh Now
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ color: '#e5e7eb', padding: '0.25rem 0.45rem' }}
              onClick={dismissUpdateBanner}
              aria-label="Dismiss update notification"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {showInstallGuide && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
          onClick={() => setShowInstallGuide(false)}
        >
          <div className="modal" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <img
                  src="/pwa-192x192.png"
                  alt="Nethaji Tea icon"
                  style={{ width: 34, height: 34, borderRadius: 8, objectFit: 'cover', border: '1px solid var(--gold-border)' }}
                />
                <h2 id="pwa-install-title" className="modal-title" style={{ margin: 0 }}>
                  Install Nethaji Tea App
                </h2>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={() => setShowInstallGuide(false)}
                aria-label="Close install guide"
              >
                ✕
              </button>
            </div>

            <p style={{ fontSize: '0.9rem', color: 'var(--gray-600)', marginBottom: '1rem', lineHeight: 1.55 }}>
              Run Nethaji Tea like a dedicated app with full-screen browsing and automatic updates — no App Store or APK download required.
            </p>

            {canNativePrompt && (
              <button
                type="button"
                className="btn btn-primary w-full"
                style={{ justifyContent: 'center', marginBottom: '1rem' }}
                onClick={triggerInstall}
              >
                Install App Now
              </button>
            )}

            <div className="pwa-install-card">
              <div className="pwa-install-badge">{primaryGuide.badge}</div>
              <ol className="pwa-install-steps">
                {primaryGuide.steps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </div>

            <div style={{ marginTop: '0.9rem', fontSize: '0.8rem', color: 'var(--gray-500)', lineHeight: 1.5 }}>
              Works on Android (Chrome/Edge), iPhone &amp; iPad (Safari), and Desktop (Windows, Linux, macOS).
            </div>

            <div className="modal-footer" style={{ marginTop: '1.25rem' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setShowInstallGuide(false)}>
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
