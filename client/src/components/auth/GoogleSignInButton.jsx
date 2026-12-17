import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getGoogleConfig, googleLogin } from '../../services/api.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { useToast } from '../../context/ToastContext.jsx'

/**
 * Renders an "or" divider with a single Google Auth button.
 * - Uses "Sign up with Google" when text === 'signup_with'
 * - Uses "Continue with Google" when text === 'signin_with'
 * Prefers server-side OAuth2 redirect flow (/api/auth/google/login) when configured,
 * and falls back to Google Identity Services button if no client secret is set.
 */
export default function GoogleSignInButton({ text = 'signin_with', label }) {
  const buttonRef = useRef(null)
  const navigate = useNavigate()
  const { loginUser } = useAuth()
  const { showToast } = useToast()
  const [clientId, setClientId] = useState(import.meta.env.VITE_GOOGLE_CLIENT_ID || '')
  const [oauthRedirectEnabled, setOauthRedirectEnabled] = useState(true)
  const [loading, setLoading] = useState(false)

  const buttonLabel = label || (text === 'signup_with' ? 'Sign up with Google' : 'Continue with Google')

  useEffect(() => {
    let active = true
    getGoogleConfig()
      .then((res) => {
        if (!active) return
        if (res.data?.clientId) {
          setClientId(res.data.clientId)
        }
        if (typeof res.data?.oauthRedirectEnabled === 'boolean') {
          setOauthRedirectEnabled(res.data.oauthRedirectEnabled)
        }
      })
      .catch(() => {})
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (oauthRedirectEnabled || !clientId || !buttonRef.current) return

    const initializeGsi = () => {
      if (!window.google?.accounts?.id || !buttonRef.current) return

      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async (response) => {
          if (!response?.credential) return
          setLoading(true)
          try {
            const res = await googleLogin(response.credential)
            loginUser(res.data)
            showToast(`Welcome, ${res.data.user.firstName}!`, 'success')
            navigate(res.data.user.role === 'admin' ? '/admin/dashboard' : '/', { replace: true })
          } catch (err) {
            showToast(err.response?.data?.message || 'Google sign-in failed', 'error')
          } finally {
            setLoading(false)
          }
        },
      })

      buttonRef.current.innerHTML = ''
      const containerWidth = Math.min(buttonRef.current.offsetWidth || 360, 400)
      window.google.accounts.id.renderButton(buttonRef.current, {
        theme: 'outline',
        size: 'large',
        width: containerWidth,
        text,
        shape: 'rectangular',
      })
    }

    if (window.google?.accounts?.id) {
      initializeGsi()
      return
    }

    const existingScript = document.querySelector('script[src="https://accounts.google.com/gsi/client"]')
    if (existingScript) {
      existingScript.addEventListener('load', initializeGsi)
      return () => existingScript.removeEventListener('load', initializeGsi)
    }

    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.defer = true
    script.onload = initializeGsi
    document.head.appendChild(script)

    return () => {
      script.onload = null
    }
  }, [clientId, loginUser, navigate, oauthRedirectEnabled, showToast, text])

  if (!clientId && !oauthRedirectEnabled) return null

  return (
    <div style={{ marginTop: '1rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', margin: '0.85rem 0' }}>
        <div style={{ flex: 1, height: 1, background: 'var(--gray-200)' }} />
        <span style={{ fontSize: '0.75rem', color: 'var(--gray-500)', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600 }}>
          or
        </span>
        <div style={{ flex: 1, height: 1, background: 'var(--gray-200)' }} />
      </div>

      {oauthRedirectEnabled ? (
        <a
          href="/api/auth/google/login"
          id={text === 'signup_with' ? 'google-signup-btn' : 'google-signin-btn'}
          className="btn btn-secondary w-full"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.6rem',
            textDecoration: 'none',
            fontSize: '0.9rem',
            fontWeight: 600,
            padding: '0.65rem 1rem',
            background: 'var(--bg-surface)',
            border: '1px solid var(--gray-300)',
            color: 'var(--gray-800)',
          }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
            <path fill="#34A853" d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.25 0-6-2.19-6.98-5.14H1.01v3.14C3.05 21.23 7.21 24 12 24z" />
            <path fill="#FBBC05" d="M5.02 14.03c-.25-.74-.39-1.54-.39-2.36 0-.82.14-1.62.39-2.36V6.17H1.01C.37 7.45 0 8.89 0 10.38s.37 2.93 1.01 4.21l4.01-3.14z" transform="translate(0 1.29)" />
            <path fill="#EA4335" d="M12 4.83c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.77 1.01 6.83l4.01 3.14C6 7.02 8.75 4.83 12 4.83z" />
          </svg>
          {buttonLabel}
        </a>
      ) : (
        <div
          ref={buttonRef}
          style={{
            display: 'flex',
            justifyContent: 'center',
            opacity: loading ? 0.6 : 1,
            pointerEvents: loading ? 'none' : 'auto',
          }}
        />
      )}
    </div>
  )
}
