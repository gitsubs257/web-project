const Coupon = require('../models/Coupon');
const Order = require('../models/Order');

const createHttpError = (status, message) => {
  const err = new Error(message);
  err.status = status;
  return err;
};

/**
 * Validate a coupon against order amount and user eligibility, and compute its discount.
 * Throws an error with `.status` when invalid or ineligible.
 * @param {{ code: string, userId?: string|object, orderAmount: number }} params
 */
const validateAndCalculateCoupon = async ({ code, userId, orderAmount }) => {
  const normalizedCode = String(code || '').toUpperCase().trim();
  if (!normalizedCode) {
    throw createHttpError(400, 'Coupon code is required');
  }

  const coupon = await Coupon.findOne({ code: normalizedCode });
  if (!coupon) {
    throw createHttpError(404, 'Invalid coupon code');
  }
  if (!coupon.isActive) {
    throw createHttpError(400, 'This coupon is no longer active');
  }
  if (new Date(coupon.expiryDate) < new Date()) {
    throw createHttpError(400, 'This coupon has expired');
  }
  if (orderAmount < coupon.minOrderValue) {
    throw createHttpError(
      400,
      `Minimum order value of ₹${coupon.minOrderValue} required for this coupon`
    );
  }

  if (coupon.firstOrderOnly) {
    if (!userId) {
      throw createHttpError(401, 'Please login to use this coupon');
    }
    const previousOrdersCount = await Order.countDocuments({
      user: userId,
      status: { $nin: ['Cancelled', 'Failed'] },
    });
    if (previousOrdersCount > 0) {
      throw createHttpError(400, 'This coupon is valid only on your 1st purchase');
    }
  }

  const discount =
    coupon.discountType === 'percent'
      ? Math.min((orderAmount * coupon.discountValue) / 100, orderAmount)
      : Math.min(coupon.discountValue, orderAmount);

  return { coupon, discount };
};

module.exports = { validateAndCalculateCoupon };
