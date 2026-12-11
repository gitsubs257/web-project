const express = require('express');
const router = express.Router();
const { createRateLimiter } = require('../middleware/securityMiddleware');
const {
  checkEmail,
  register,
  login,
  getGoogleConfig,
  googleAuth,
  googleOAuthLogin,
  googleOAuthCallback,
  forgotPassword,
  resetPassword,
} = require('../controllers/authController');

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  keyPrefix: 'auth',
  message: 'Too many authentication attempts. Please try again in a few minutes.',
});

router.post('/check-email', authLimiter, checkEmail);
router.post('/register', authLimiter, register);
router.post('/login', authLimiter, login);
router.get('/google-config', getGoogleConfig);
router.post('/google', authLimiter, googleAuth);
router.get('/google/login', googleOAuthLogin);
router.get('/google/callback', googleOAuthCallback);
router.post('/forgot-password', authLimiter, forgotPassword);
router.post('/reset-password/:token', authLimiter, resetPassword);

module.exports = router;
