import { useState, useEffect } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import axios from 'axios'
import { login as apiLogin } from '../../services/api.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import GoogleSignInButton from '../../components/auth/GoogleSignInButton.jsx'
import { InstallAppButton } from '../../components/common/PwaOverlay.jsx'
import ThemeSwitcher from '../../components/common/ThemeSwitcher.jsx'

export default function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { loginUser, isAuthenticated, isAdmin, loading: authLoading } = useAuth()
  const { showToast } = useToast()

  const successMessage = location.state?.successMessage || ''

  useEffect(() => {
    const hash = window.location.hash || ''
    const hashMatch = hash.match(/google_token=([^&]+)/)
    const searchParams = new URLSearchParams(window.location.search)
    const googleError = searchParams.get('googleError')

    if (googleError) {
      showToast(googleError, 'error')
      window.history.replaceState(null, '', window.location.pathname)
      return
    }

    if (hashMatch) {
      const token = decodeURIComponent(hashMatch[1])
      window.history.replaceState(null, '', window.location.pathname)
      axios
        .get('/api/user/profile', {
          headers: { Authorization: `Bearer ${token}` },
        })
        .then((res) => {
          const user = res.data
          loginUser({ token, user })
          showToast(`Welcome, ${user.firstName}!`, 'success')
          navigate(user.role === 'admin' ? '/admin/dashboard' : '/', { replace: true })
        })
        .catch(() => {
          showToast('Failed to complete Google sign-in', 'error')
        })
      return
    }

    if (!authLoading && isAuthenticated) {
      navigate(isAdmin ? '/admin/dashboard' : '/', { replace: true })
    }
  }, [authLoading, isAuthenticated, isAdmin, loginUser, navigate, showToast])

  const [form, setForm] = useState({ email: '', password: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(false)

  const validate = () => {
    const errs = {}
    if (!form.email) errs.email = 'Email is required'
    if (!form.password) errs.password = 'Password is required'
    setErrors(errs)
    return Object.keys(errs).length === 0
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!validate()) return
    setLoading(true)
    try {
      const res = await apiLogin(form)
      loginUser(res.data)
      // Redirect by role
      if (res.data.user.role === 'admin') {
        navigate('/admin/dashboard')
      } else {
        navigate('/')
      }
      showToast(`Welcome back, ${res.data.user.firstName}!`, 'success')
    } catch (err) {
      const msg = err.response?.data?.message || 'Login failed'
      showToast(msg, 'error')
      setErrors({ general: msg })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        {/* Logo */}
        <div className="auth-logo" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <img
            src="/logo.png"
            alt="NTC Logo"
            style={{ width: 68, height: 68, borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--gold)', marginBottom: '0.6rem', boxShadow: '0 4px 14px rgba(0,0,0,0.1)' }}
          />
          <h1>Nethaji Tea</h1>
          <p>Premium Teas Since 1985</p>
        </div>

        {successMessage && (
          <div className="alert alert-success" style={{ marginBottom: '1.25rem' }}>
            ✓ {successMessage}
          </div>
        )}

        <h2 className="auth-title">Welcome Back</h2>
        <p className="auth-subtitle">Sign in to your account</p>

        {errors.general && (
          <div className="alert alert-error" style={{ marginBottom: '1rem' }}>
            {errors.general}
          </div>
        )}

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label className="form-label" htmlFor="login-email">Email Address</label>
            <input
              id="login-email"
              type="email"
              className={`form-input${errors.email ? ' error' : ''}`}
              placeholder="you@example.com"
              value={form.email}
              onChange={(e) => { setForm((p) => ({ ...p, email: e.target.value })); setErrors({}) }}
              autoComplete="email"
            />
            {errors.email && <span className="form-error">{errors.email}</span>}
          </div>

          <div className="form-group">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label className="form-label" htmlFor="login-password">Password</label>
              <Link
                to="/forgot-password"
                id="forgot-password-link"
                style={{ fontSize: '0.8125rem', color: 'var(--tea-green)', fontWeight: 600, textDecoration: 'none' }}
              >
                Forgot password?
              </Link>
            </div>
            <div style={{ position: 'relative' }}>
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                className={`form-input${errors.password ? ' error' : ''}`}
                placeholder="••••••••"
                value={form.password}
                onChange={(e) => { setForm((p) => ({ ...p, password: e.target.value })); setErrors({}) }}
                autoComplete="current-password"
                style={{ paddingRight: '3.75rem' }}
              />
              <button
                type="button"
                id="toggle-login-password"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                style={{
                  position: 'absolute',
                  right: '0.75rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  color: 'var(--tea-green)',
                  padding: '0.2rem 0.35rem',
                }}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
            {errors.password && <span className="form-error">{errors.password}</span>}
          </div>

          <button
            id="login-submit-btn"
            type="submit"
            className="btn btn-primary w-full"
            style={{ justifyContent: 'center', marginTop: '0.25rem' }}
            disabled={loading}
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <GoogleSignInButton text="signin_with" />

        <div className="auth-footer">
          Don't have an account?{' '}
          <Link to="/register" id="go-to-register">Create one</Link>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.65rem', marginTop: '0.9rem' }}>
          <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <Link to="/brew-craft" id="auth-brew-craft-link" className="pwa-auth-install-btn" style={{ textDecoration: 'none' }}>
              <span>🍵</span>
              <span>Brew Craft Guide</span>
            </Link>
            <InstallAppButton variant="auth" />
          </div>
          <ThemeSwitcher variant="segmented" />
        </div>
      </div>
    </div>
  )
}
