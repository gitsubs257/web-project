import { useState } from 'react'
import { Link } from 'react-router-dom'
import { forgotPassword } from '../../services/api.js'
import { useToast } from '../../context/ToastContext.jsx'

export default function ForgotPasswordPage() {
  const { showToast } = useToast()
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (!email.trim()) {
      setError('Email is required')
      return
    }
    if (!/\S+@\S+\.\S+/.test(email)) {
      setError('Enter a valid email address')
      return
    }

    setLoading(true)
    try {
      const res = await forgotPassword(email.trim())
      setSubmitted(true)
      showToast(res.data?.message || 'Reset link sent if account exists', 'success')
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to send reset link'
      setError(msg)
      showToast(msg, 'error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-logo" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <img
            src="/logo.png"
            alt="NTC Logo"
            style={{ width: 68, height: 68, borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--gold)', marginBottom: '0.6rem', boxShadow: '0 4px 14px rgba(0,0,0,0.1)' }}
          />
          <h1>Nethaji Tea</h1>
          <p>Premium Teas Since 1985</p>
        </div>

        <h2 className="auth-title">Reset Password</h2>
        <p className="auth-subtitle">Enter your email to receive a password reset link</p>

        {submitted ? (
          <div className="alert alert-success" style={{ marginBottom: '1.25rem' }}>
            If an account exists for <strong>{email}</strong>, we have sent a password reset link from our support email. Please check your inbox and spam folder.
          </div>
        ) : (
          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            {error && (
              <div className="alert alert-error" style={{ marginBottom: '1rem' }}>
                {error}
              </div>
            )}

            <div className="form-group">
              <label className="form-label" htmlFor="forgot-email">Email Address</label>
              <input
                id="forgot-email"
                type="email"
                className={`form-input${error ? ' error' : ''}`}
                placeholder="you@example.com"
                value={email}
                onChange={(e) => { setEmail(e.target.value); setError('') }}
                autoComplete="email"
              />
            </div>

            <button
              id="forgot-submit-btn"
              type="submit"
              className="btn btn-primary w-full"
              style={{ justifyContent: 'center', marginTop: '0.25rem' }}
              disabled={loading}
            >
              {loading ? 'Sending Reset Link...' : 'Send Reset Link'}
            </button>
          </form>
        )}

        <div className="auth-footer">
          Remember your password?{' '}
          <Link to="/login">Back to Sign In</Link>
        </div>
      </div>
    </div>
  )
}
