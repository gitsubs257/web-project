import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useRegisterSW } from 'virtual:pwa-register/react'

const PwaContext = createContext(null)

function detectPlatform() {
  if (typeof navigator === 'undefined') {
    return { isIOS: false, isAndroid: false, isMac: false, isWindows: false, isLinux: false, isSafari: false }
  }
  const ua = navigator.userAgent || ''
  const platform = navigator.platform || ''
  const isIOS =
    /iphone|ipad|ipod/i.test(ua) ||
    (platform === 'MacIntel' && typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1)
  const isAndroid = /android/i.test(ua)
  const isMac = /macintosh|mac os x/i.test(ua) && !isIOS
  const isWindows = /windows/i.test(ua)
  const isLinux = /linux/i.test(ua) && !isAndroid
  const isSafari = /safari/i.test(ua) && !/chrome|crios|chromium|fxios|firefox|edg|edgios|opr|samsungbrowser/i.test(ua)

  return { isIOS, isAndroid, isMac, isWindows, isLinux, isSafari }
}

function checkIsStandalone() {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches === true ||
    window.matchMedia?.('(display-mode: minimal-ui)')?.matches === true ||
    window.navigator?.standalone === true
  )
}

export function PwaProvider({ children }) {
  const location = useLocation()
  const [deferredPrompt, setDeferredPrompt] = useState(null)
  const [isInstalled, setIsInstalled] = useState(checkIsStandalone)
  const [showInstallGuide, setShowInstallGuide] = useState(false)
  const [dismissedUpdateBanner, setDismissedUpdateBanner] = useState(false)

  const platform = useMemo(() => detectPlatform(), [])
  const registrationRef = useRef(null)
  const lastCheckRef = useRef(0)
  const applyingUpdateRef = useRef(false)

  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      registrationRef.current = registration || null
      if (!registration) return

      // Clear any previously stuck waiting worker from older releases
      if (registration.waiting) {
        try {
          registration.waiting.postMessage({ type: 'SKIP_WAITING' })
        } catch {
          // ignore
        }
      }

      lastCheckRef.current = Date.now()
      registration.update().catch(() => {})
    },
    onRegisterError(error) {
      console.error('Service worker registration error:', error)
    },
  })

  // Track standalone installation status & native install prompt (Android / Windows / Linux / macOS Chrome & Edge)
  useEffect(() => {
    const mediaQuery = window.matchMedia?.('(display-mode: standalone)')
    const syncStandalone = () => setIsInstalled(checkIsStandalone())

    const onBeforeInstallPrompt = (e) => {
      e.preventDefault()
      setDeferredPrompt(e)
    }
    const onAppInstalled = () => {
      setDeferredPrompt(null)
      setShowInstallGuide(false)
      setIsInstalled(true)
    }

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt)
    window.addEventListener('appinstalled', onAppInstalled)
    mediaQuery?.addEventListener?.('change', syncStandalone)

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt)
      window.removeEventListener('appinstalled', onAppInstalled)
      mediaQuery?.removeEventListener?.('change', syncStandalone)
    }
  }, [])

  // Periodically and on foreground check Vercel for new app versions (skip during checkout/admin)
  useEffect(() => {
    const checkForUpdates = () => {
      if (
        window.location.pathname.startsWith('/checkout') ||
        window.location.pathname.startsWith('/admin')
      ) {
        return
      }
      const reg = registrationRef.current
      if (!reg) return
      const now = Date.now()
      if (now - lastCheckRef.current < 15_000) return
      lastCheckRef.current = now
      if (reg.waiting) {
        try {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' })
        } catch {
          // ignore
        }
      }
      reg.update().catch(() => {})
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') checkForUpdates()
    }

    const interval = window.setInterval(checkForUpdates, 30 * 60 * 1000)
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('focus', checkForUpdates)

    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('focus', checkForUpdates)
    }
  }, [])

  // Guarantee page reloads cleanly when an existing Service Worker is replaced by an update (outside checkout/admin)
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return undefined
    const hadController = Boolean(navigator.serviceWorker.controller)
    let reloaded = false
    const onControllerChange = () => {
      if (!hadController || reloaded) return
      if (
        window.location.pathname.startsWith('/checkout') ||
        window.location.pathname.startsWith('/admin')
      ) {
        return
      }
      reloaded = true
      window.location.reload()
    }
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange)
    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange)
    }
  }, [])

  const isFormSensitiveRoute =
    location.pathname.startsWith('/checkout') || location.pathname.startsWith('/admin')

  const applyUpdate = useCallback(() => {
    if (applyingUpdateRef.current) return
    applyingUpdateRef.current = true
    updateServiceWorker(true).catch(() => {
      applyingUpdateRef.current = false
    })
  }, [updateServiceWorker])

  // Auto-apply new releases cleanly unless the user is mid-checkout or editing in admin
  useEffect(() => {
    if (!needRefresh) return
    if (!isFormSensitiveRoute) {
      applyUpdate()
    } else {
      setDismissedUpdateBanner(false)
    }
  }, [needRefresh, isFormSensitiveRoute, applyUpdate])

  const triggerInstall = useCallback(async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt()
        await deferredPrompt.userChoice
      } catch {
        // Ignore if prompt already consumed or dismissed
      } finally {
        setDeferredPrompt(null)
      }
      return
    }
    setShowInstallGuide(true)
  }, [deferredPrompt])

  const value = useMemo(
    () => ({
      isInstalled,
      canNativePrompt: Boolean(deferredPrompt),
      platform,
      showInstallGuide,
      setShowInstallGuide,
      triggerInstall,
      updateReadyBanner: needRefresh && isFormSensitiveRoute && !dismissedUpdateBanner,
      dismissUpdateBanner: () => setDismissedUpdateBanner(true),
      applyUpdate,
    }),
    [
      isInstalled,
      deferredPrompt,
      platform,
      showInstallGuide,
      triggerInstall,
      needRefresh,
      isFormSensitiveRoute,
      dismissedUpdateBanner,
      applyUpdate,
    ]
  )

  return <PwaContext.Provider value={value}>{children}</PwaContext.Provider>
}

export function usePwa() {
  return useContext(PwaContext)
}
