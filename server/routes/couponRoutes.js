const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const adminMiddleware = require('../middleware/adminMiddleware');
const { createRateLimiter } = require('../middleware/securityMiddleware');
const {
  getFeaturedCoupon,
  applyCoupon,
  getAllCoupons,
  createCoupon,
  updateCoupon,
  deleteCoupon,
  toggleCoupon,
} = require('../controllers/couponController');

// Public: featured first-purchase offer banner
router.get('/featured', getFeaturedCoupon);

const couponApplyLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  keyPrefix: 'coupon-apply',
  message: 'Too many coupon attempts. Please wait a few minutes before retrying.',
});

// User: apply coupon (requires login)
router.post('/apply', couponApplyLimiter, authMiddleware, applyCoupon);

// Admin CRUD
router.get('/', authMiddleware, adminMiddleware, getAllCoupons);
router.post('/', authMiddleware, adminMiddleware, createCoupon);
router.put('/:id', authMiddleware, adminMiddleware, updateCoupon);
router.delete('/:id', authMiddleware, adminMiddleware, deleteCoupon);
router.patch('/:id/toggle', authMiddleware, adminMiddleware, toggleCoupon);

module.exports = router;
