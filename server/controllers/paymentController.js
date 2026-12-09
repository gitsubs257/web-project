const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const Order = require('../models/Order');
const {
  prepareOrderCheckout,
  reserveOrderStock,
  rollbackStockDeductions,
  removeOrderedItemsFromCart,
} = require('../utils/orderCheckout');
const {
  getRazorpayCredentials,
  createRazorpayOrder,
  refundRazorpayPayment,
  verifyRazorpaySignature,
} = require('../utils/razorpay');

/** Deterministic hash binding cart items + coupon to a Razorpay payment intent token. */
const computeCheckoutSignatureHash = (items, couponCode = '') => {
  const normalizedItems = (Array.isArray(items) ? items : []).map((i) => ({
    productId: String(i.productId || ''),
    variantWeight: String(i.variantWeight || ''),
    quantity: Number(i.quantity),
  }));
  const payload = JSON.stringify({
    items: normalizedItems,
    couponCode: String(couponCode || '').toUpperCase().trim(),
  });
  return crypto.createHash('sha256').update(payload).digest('hex');
};

// ─── GET /api/payments/config ─────────────────────────────────────────────────
const getPaymentConfig = (req, res) => {
  const { keyId, enabled, isTestMode } = getRazorpayCredentials();
  res.json({
    razorpayEnabled: enabled,
    keyId: enabled ? keyId : '',
    isTestMode,
  });
};

// ─── POST /api/payments/razorpay/create-order ─────────────────────────────────
const createRazorpayCheckoutOrder = async (req, res) => {
  try {
    const { items, shippingAddress, couponCode } = req.body;
    const { keyId, enabled, isTestMode } = getRazorpayCredentials();

    if (!enabled) {
      return res.status(503).json({
        message: 'Razorpay is not configured on the server (missing RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET).',
      });
    }
    if (!shippingAddress) {
      return res.status(400).json({ message: 'Shipping address is required' });
    }

    const { appliedCoupon, totalAmount } = await prepareOrderCheckout({
      items,
      userId: req.user._id,
      couponCode,
    });

    const amountPaise = Math.round(totalAmount * 100);
    if (amountPaise < 100) {
      return res.status(400).json({
        message: 'Online payment requires an order total of at least ₹1. Please use Cash on Delivery.',
      });
    }

    const receipt = `ntc_${Date.now()}_${req.user._id.toString().slice(-6)}`;
    const rzpOrder = await createRazorpayOrder({
      amountPaise,
      currency: 'INR',
      receipt,
      notes: {
        userId: req.user._id.toString(),
        couponCode: appliedCoupon || '',
      },
    });

    const paymentIntentToken = jwt.sign(
      {
        userId: req.user._id.toString(),
        razorpayOrderId: rzpOrder.id,
        amountPaise,
        itemsHash: computeCheckoutSignatureHash(items, couponCode),
      },
      process.env.JWT_SECRET,
      { expiresIn: '30m' }
    );

    res.status(201).json({
      keyId,
      isTestMode,
      order: rzpOrder,
      amount: totalAmount,
      paymentIntentToken,
    });
  } catch (error) {
    res.status(error.status || 500).json({
      message: error.message || 'Failed to initiate Razorpay payment',
      error: error.message,
    });
  }
};

// ─── POST /api/payments/razorpay/verify ───────────────────────────────────────
const verifyRazorpayPayment = async (req, res) => {
  try {
    const {
      razorpay_order_id: razorpayOrderId,
      razorpay_payment_id: razorpayPaymentId,
      razorpay_signature: razorpaySignature,
      paymentIntentToken,
      items,
      shippingAddress,
      billingAddress,
      couponCode,
    } = req.body;

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature || !paymentIntentToken) {
      return res.status(400).json({ message: 'Missing Razorpay payment verification parameters' });
    }
    if (!shippingAddress) {
      return res.status(400).json({ message: 'Shipping address is required' });
    }

    let intent;
    try {
      intent = jwt.verify(paymentIntentToken, process.env.JWT_SECRET);
    } catch {
      return res.status(400).json({ message: 'Payment session expired or invalid. Please try again.' });
    }

    if (
      intent.userId !== req.user._id.toString() ||
      intent.razorpayOrderId !== razorpayOrderId ||
      intent.itemsHash !== computeCheckoutSignatureHash(items, couponCode)
    ) {
      return res.status(400).json({ message: 'Payment details do not match your checkout session' });
    }

    // Idempotency guard: avoid duplicate orders if verify is retried
    const existingOrder = await Order.findOne({
      user: req.user._id,
      'paymentDetails.razorpayPaymentId': razorpayPaymentId,
    });
    if (existingOrder) {
      return res.json({ message: 'Payment already verified', order: existingOrder });
    }

    const isSignatureValid = verifyRazorpaySignature({
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    });
    if (!isSignatureValid) {
      return res.status(400).json({ message: 'Razorpay payment signature verification failed' });
    }

    const { isTestMode } = getRazorpayCredentials();

    let checkout;
    let decrementedEntries = [];
    try {
      checkout = await prepareOrderCheckout({ items, userId: req.user._id, couponCode });
      if (Math.round(checkout.totalAmount * 100) !== intent.amountPaise) {
        return res.status(400).json({ message: 'Order total changed during payment. Please contact support.' });
      }
      decrementedEntries = await reserveOrderStock(checkout.aggregatedQuantities);
    } catch (stockOrPricingErr) {
      if (stockOrPricingErr.status === 400) {
        let refundTriggered = false;
        try {
          await refundRazorpayPayment({
            paymentId: razorpayPaymentId,
            amountPaise: intent.amountPaise,
          });
          refundTriggered = true;
        } catch (refundErr) {
          console.error('Auto-refund after stock exhaustion failed:', refundErr.message);
        }

        const suffix = refundTriggered
          ? `Your payment (${razorpayPaymentId}) has been queued for an automatic refund.`
          : `Please contact support with payment ID ${razorpayPaymentId} for a refund.`;

        return res.status(409).json({
          message: `${stockOrPricingErr.message}. ${suffix}`,
        });
      }
      throw stockOrPricingErr;
    }

    let order;
    try {
      order = await Order.create({
        user: req.user._id,
        items: checkout.orderItems,
        shippingAddress,
        billingAddress: billingAddress || shippingAddress,
        paymentMethod: 'Razorpay',
        paymentStatus: 'Paid',
        paymentDetails: {
          provider: 'razorpay',
          razorpayOrderId,
          razorpayPaymentId,
          razorpaySignature,
          isTestMode,
        },
        couponCode: checkout.appliedCoupon,
        discount: checkout.discount,
        subtotal: checkout.subtotal,
        deliveryCharge: checkout.deliveryCharge,
        totalAmount: checkout.totalAmount,
        status: 'Processing',
        statusHistory: [{ status: 'Processing', updatedAt: new Date() }],
      });
    } catch (createErr) {
      await rollbackStockDeductions(decrementedEntries);
      throw createErr;
    }

    await removeOrderedItemsFromCart(req.user._id, items);

    res.status(201).json({ message: 'Payment verified and order placed successfully', order });
  } catch (error) {
    res.status(error.status || 500).json({
      message: error.message || 'Payment verification failed',
      error: error.message,
    });
  }
};

module.exports = {
  getPaymentConfig,
  createRazorpayCheckoutOrder,
  verifyRazorpayPayment,
};
