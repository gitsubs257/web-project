const express = require('express');
const router = express.Router();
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

router.post('/check-email', checkEmail);
router.post('/register', register);
router.post('/login', login);
router.get('/google-config', getGoogleConfig);
router.post('/google', googleAuth);
router.get('/google/login', googleOAuthLogin);
router.get('/google/callback', googleOAuthCallback);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password/:token', resetPassword);

module.exports = router;
