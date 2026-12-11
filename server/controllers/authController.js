const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const sendEmail = require('../utils/sendEmail');
const verifyGoogleIdToken = require('../utils/verifyGoogleToken');
const { isValidEmail, escapeHtml, formatServerError } = require('../utils/validation');

/** Generate signed JWT */
const generateToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '7d' });

/** Standard user payload returned to client */
const formatUserResponse = (user) => ({
  _id: user._id,
  firstName: user.firstName,
  lastName: user.lastName,
  email: user.email,
  phone: user.phone,
  avatar: user.avatar || '',
  authProvider: user.authProvider || 'local',
  role: user.role,
});

/** Resolve client base URL (prefer configured CLIENT_URL or request origin) */
const getClientBaseUrl = (req) =>
  (process.env.CLIENT_URL || req.headers.origin || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');

/** Sign and verify stateless OAuth state parameter using HMAC-SHA256 */
const createOAuthState = () => {
  const nonce = crypto.randomBytes(16).toString('hex');
  const sig = crypto.createHmac('sha256', process.env.JWT_SECRET).update(nonce).digest('hex');
  return `${nonce}.${sig}`;
};

const verifyOAuthState = (state) => {
  if (!state || typeof state !== 'string' || !state.includes('.')) return false;
  const [nonce, sig] = state.split('.');
  const expected = crypto.createHmac('sha256', process.env.JWT_SECRET).update(nonce).digest('hex');
  if (sig.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
};

/** Find or create a user from a verified Google ID token payload */
const findOrCreateGoogleUser = async (payload) => {
  if (!payload || !payload.email || !payload.email_verified) {
    const err = new Error('Google account email is not verified');
    err.status = 401;
    throw err;
  }

  const email = payload.email.toLowerCase().trim();
  const googleId = payload.sub;
  const firstName = payload.given_name || payload.name?.split(' ')[0] || 'Tea';
  const lastName = payload.family_name || payload.name?.split(' ').slice(1).join(' ') || '';
  const avatar = payload.picture || '';

  let user = await User.findOne({ $or: [{ googleId }, { email }] });

  if (user) {
    let dirty = false;
    if (!user.googleId) {
      user.googleId = googleId;
      dirty = true;
    }
    if (user.authProvider === 'local') {
      user.authProvider = 'both';
      dirty = true;
    }
    if (!user.avatar && avatar) {
      user.avatar = avatar;
      dirty = true;
    }
    if (dirty) await user.save();
  } else {
    user = await User.create({
      firstName,
      lastName,
      email,
      googleId,
      authProvider: 'google',
      avatar,
      role: 'user',
    });
  }

  return user;
};

// ─── POST /api/auth/check-email ───────────────────────────────────────────────
/**
 * Check if an email is already registered.
 * Body: { email }
 * Returns: { exists: true/false }
 */
const checkEmail = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ message: 'Email is required' });

    const user = await User.findOne({ email: email.toLowerCase().trim() }).select('_id').lean();
    res.json({ exists: !!user });
  } catch (error) {
    formatServerError(res, error);
  }
};

// ─── POST /api/auth/register ──────────────────────────────────────────────────
/**
 * Register a new user.
 * Body: { firstName, lastName, email, password }
 */
const register = async (req, res) => {
  try {
    const { firstName, lastName, email, password } = req.body;

    if (!firstName || !lastName || !email || !password) {
      return res.status(400).json({ message: 'All fields are required' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ message: 'Please provide a valid email address' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }

    const exists = await User.findOne({ email: email.toLowerCase().trim() }).select('_id').lean();
    if (exists) {
      return res.status(409).json({ message: 'Email already registered' });
    }

    const user = await User.create({
      firstName,
      lastName,
      email,
      password,
      authProvider: 'local',
      role: 'user',
    });

    res.status(201).json({
      message: 'Registration successful',
      user: formatUserResponse(user),
    });
  } catch (error) {
    formatServerError(res, error);
  }
};

// ─── POST /api/auth/login ─────────────────────────────────────────────────────
/**
 * Login for both admin and user.
 * Body: { email, password }
 * Returns: JWT token + user info (including role for redirect).
 */
const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    if (!user.password) {
      return res.status(401).json({
        message: 'This account uses Google Sign-In. Please sign in with Google or reset your password.',
      });
    }

    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const token = generateToken(user._id);

    res.json({
      token,
      user: formatUserResponse(user),
    });
  } catch (error) {
    formatServerError(res, error);
  }
};

// ─── GET /api/auth/google-config ──────────────────────────────────────────────
/**
 * Expose public Google Client ID and OAuth redirect availability to the frontend.
 */
const getGoogleConfig = (req, res) => {
  res.json({
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    oauthRedirectEnabled: !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
  });
};

// ─── POST /api/auth/google ────────────────────────────────────────────────────
/**
 * Authenticate or register a user via Google Sign-In ID token.
 * Body: { credential }
 */
const googleAuth = async (req, res) => {
  try {
    const { credential } = req.body;
    const googleClientId = process.env.GOOGLE_CLIENT_ID;

    if (!googleClientId) {
      return res.status(500).json({
        message: 'Google Sign-In is not configured on the server (missing GOOGLE_CLIENT_ID).',
      });
    }
    if (!credential) {
      return res.status(400).json({ message: 'Google credential token is required' });
    }

    const payload = await verifyGoogleIdToken(credential, googleClientId);
    const user = await findOrCreateGoogleUser(payload);
    const token = generateToken(user._id);

    res.json({
      token,
      user: formatUserResponse(user),
    });
  } catch (error) {
    console.error('Google Auth Error:', error.message);
    res.status(error.status || 401).json({
      message: error.message || 'Google authentication failed',
    });
  }
};

// ─── GET /api/auth/google/login ───────────────────────────────────────────────
/**
 * Start OAuth 2.0 Authorization Code flow by redirecting to Google consent page.
 */
const googleOAuthLogin = (req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const clientBaseUrl = getClientBaseUrl(req);

  if (!clientId || !clientSecret) {
    return res.redirect(`${clientBaseUrl}/login?googleError=${encodeURIComponent('Google OAuth is not configured on the server')}`);
  }

  const redirectUri = `${clientBaseUrl}/api/auth/google/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    prompt: 'select_account',
    state: createOAuthState(),
  });

  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
};

// ─── GET /api/auth/google/callback ────────────────────────────────────────────
/**
 * Handle Google OAuth 2.0 callback, exchange code for ID token, and issue JWT.
 */
const googleOAuthCallback = async (req, res) => {
  const clientBaseUrl = getClientBaseUrl(req);
  const redirectError = (msg) =>
    res.redirect(`${clientBaseUrl}/login?googleError=${encodeURIComponent(msg)}`);

  try {
    const { code, state, error } = req.query;
    if (error) {
      return redirectError(`Google sign-in cancelled or failed (${error})`);
    }
    if (!code || !verifyOAuthState(state)) {
      return redirectError('Invalid or expired Google login state. Please try again.');
    }

    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const redirectUri = `${clientBaseUrl}/api/auth/google/callback`;

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: String(code),
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });

    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.id_token) {
      console.error('Google OAuth token exchange error:', tokenData);
      return redirectError(tokenData.error_description || 'Failed to exchange Google auth code');
    }

    const payload = await verifyGoogleIdToken(tokenData.id_token, clientId);
    const user = await findOrCreateGoogleUser(payload);
    const token = generateToken(user._id);

    res.redirect(`${clientBaseUrl}/login#google_token=${encodeURIComponent(token)}`);
  } catch (err) {
    console.error('Google OAuth Callback Error:', err.message);
    return redirectError(err.message || 'Google authentication failed');
  }
};

// ─── POST /api/auth/forgot-password ───────────────────────────────────────────
/**
 * Generate a password reset token and send a reset link from the support email.
 * Body: { email }
 */
const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email || !isValidEmail(email)) {
      return res.status(400).json({ message: 'Please provide a valid email address' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail });

    // Avoid leaking whether an account exists while still sending when found
    if (!user) {
      return res.json({
        message: 'If an account with that email exists, a password reset link has been sent.',
      });
    }

    const resetToken = user.getResetPasswordToken();
    await user.save({ validateBeforeSave: false });

    const clientBaseUrl = (
      process.env.CLIENT_URL ||
      req.headers.origin ||
      `${req.protocol}://${req.get('host')}`
    ).replace(/\/+$/, '');

    const resetUrl = `${clientBaseUrl}/reset-password/${resetToken}`;

    const html = `
      <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 560px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 10px; overflow: hidden;">
        <div style="background: #1b4d3e; color: #ffffff; padding: 24px; text-align: center;">
          <h1 style="margin: 0; font-size: 22px; letter-spacing: 0.5px;">Nethaji Tea Company</h1>
          <p style="margin: 6px 0 0; font-size: 13px; color: #fef08a;">Password Reset Request</p>
        </div>
        <div style="padding: 28px 24px; color: #1f2937; line-height: 1.6;">
          <p style="margin-top: 0;">Hello <strong>${escapeHtml(user.firstName)}</strong>,</p>
          <p>We received a request to reset the password for your Nethaji Tea Company account.</p>
          <p style="text-align: center; margin: 28px 0;">
            <a href="${resetUrl}" style="background: #1b4d3e; color: #ffffff; text-decoration: none; padding: 12px 26px; border-radius: 6px; font-weight: 600; display: inline-block;">
              Reset Your Password
            </a>
          </p>
          <p style="font-size: 13px; color: #4b5563;">
            This link is valid for <strong>15 minutes</strong>. If you did not request a password reset, you can safely ignore this email.
          </p>
          <p style="font-size: 12px; color: #6b7280; word-break: break-all;">
            Or copy and paste this link into your browser:<br />
            <a href="${resetUrl}" style="color: #1b4d3e;">${resetUrl}</a>
          </p>
        </div>
        <div style="background: #f9fafb; padding: 14px 24px; text-align: center; font-size: 12px; color: #6b7280;">
          Nethaji Tea Company Support · Oddanchatram, Tamil Nadu
        </div>
      </div>
    `;

    try {
      await sendEmail({
        to: user.email,
        subject: 'Reset Your Password — Nethaji Tea Company',
        text: `Hello ${user.firstName},\n\nReset your password using this link (valid for 15 minutes):\n${resetUrl}\n\nIf you did not request this, please ignore this email.`,
        html,
      });

      res.json({
        message: 'If an account with that email exists, a password reset link has been sent.',
      });
    } catch (emailError) {
      user.resetPasswordToken = undefined;
      user.resetPasswordExpire = undefined;
      await user.save({ validateBeforeSave: false });

      console.error('Reset Password Email Error:', emailError.message);
      return res.status(500).json({
        message: 'Unable to send password reset email. Please verify support email SMTP configuration.',
      });
    }
  } catch (error) {
    formatServerError(res, error);
  }
};

// ─── POST /api/auth/reset-password/:token ─────────────────────────────────────
/**
 * Verify reset token and update user password.
 * Body: { password }
 */
const resetPassword = async (req, res) => {
  try {
    const { token } = req.params;
    const { password } = req.body;

    if (!password || String(password).length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }

    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpire: { $gt: Date.now() },
    });

    if (!user) {
      return res.status(400).json({ message: 'Invalid or expired password reset link' });
    }

    user.password = password;
    user.resetPasswordToken = undefined;
    user.resetPasswordExpire = undefined;
    if (user.authProvider === 'google') {
      user.authProvider = 'both';
    }

    await user.save();

    res.json({ message: 'Password reset successful! You can now sign in with your new password.' });
  } catch (error) {
    formatServerError(res, error);
  }
};

module.exports = {
  checkEmail,
  register,
  login,
  getGoogleConfig,
  googleAuth,
  googleOAuthLogin,
  googleOAuthCallback,
  forgotPassword,
  resetPassword,
};
