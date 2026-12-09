const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const {
  getPaymentConfig,
  createRazorpayCheckoutOrder,
  verifyRazorpayPayment,
} = require('../controllers/paymentController');

router.get('/config', getPaymentConfig);
router.post('/razorpay/create-order', authMiddleware, createRazorpayCheckoutOrder);
router.post('/razorpay/verify', authMiddleware, verifyRazorpayPayment);

module.exports = router;
