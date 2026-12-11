const Order = require('../models/Order');
const User = require('../models/User');
const { assertValidObjectId, formatServerError } = require('../utils/validation');
const {
  prepareOrderCheckout,
  aggregateOrderItemQuantities,
  reserveOrderStock,
  restockOrderItems,
  rollbackStockDeductions,
  removeOrderedItemsFromCart,
} = require('../utils/orderCheckout');

const INACTIVE_ORDER_STATUSES = ['Cancelled', 'Failed'];

// ─── POST /api/orders ─────────────────────────────────────────────────────────
const createOrder = async (req, res) => {
  try {
    const {
      items,           // Array of { productId, variantWeight, quantity }
      shippingAddress,
      billingAddress,
      paymentMethod,
      couponCode,
    } = req.body;

    if (!shippingAddress) {
      return res.status(400).json({ message: 'Shipping address is required' });
    }
    if (paymentMethod && paymentMethod !== 'COD') {
      return res.status(400).json({ message: 'Online payments must be verified via /api/payments/razorpay/verify' });
    }

    const {
      orderItems,
      aggregatedQuantities,
      subtotal,
      discount,
      appliedCoupon,
      deliveryCharge,
      totalAmount,
    } = await prepareOrderCheckout({ items, userId: req.user._id, couponCode });

    const decrementedEntries = await reserveOrderStock(aggregatedQuantities);

    // Create order (roll back stock if persistence fails)
    let order;
    try {
      order = await Order.create({
        user: req.user._id,
        items: orderItems,
        shippingAddress,
        billingAddress: billingAddress || shippingAddress,
        paymentMethod: 'COD',
        paymentStatus: 'Pending',
        couponCode: appliedCoupon,
        discount,
        subtotal,
        deliveryCharge,
        totalAmount,
        status: 'Processing',
        statusHistory: [{ status: 'Processing', updatedAt: new Date() }],
      });
    } catch (createErr) {
      await rollbackStockDeductions(decrementedEntries);
      throw createErr;
    }

    await removeOrderedItemsFromCart(req.user._id, items);

    res.status(201).json({ message: 'Order placed successfully', order });
  } catch (error) {
    formatServerError(res, error);
  }
};

// ─── GET /api/orders/my ───────────────────────────────────────────────────────
const getMyOrders = async (req, res) => {
  try {
    const orders = await Order.find({ user: req.user._id }).sort({ createdAt: -1 }).lean();
    res.json(orders);
  } catch (error) {
    formatServerError(res, error);
  }
};

// ─── GET /api/orders/:id ──────────────────────────────────────────────────────
const getOrderById = async (req, res) => {
  try {
    assertValidObjectId(req.params.id, 'order ID');
    const order = await Order.findById(req.params.id).populate('user', 'firstName lastName email').lean();
    if (!order) return res.status(404).json({ message: 'Order not found' });
    // Only owner or admin can view
    if (order.user._id.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Forbidden' });
    }
    res.json(order);
  } catch (error) {
    formatServerError(res, error);
  }
};

// ─── GET /api/orders (admin) ──────────────────────────────────────────────────
const getAllOrders = async (req, res) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 200, 1), 500);
    const page = Math.max(Number(req.query.page) || 1, 1);
    const orders = await Order.find()
      .populate('user', 'firstName lastName email phone')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();
    res.json(orders);
  } catch (error) {
    formatServerError(res, error);
  }
};

// ─── PUT /api/orders/:id/status (admin) ───────────────────────────────────────
const updateOrderStatus = async (req, res) => {
  try {
    assertValidObjectId(req.params.id, 'order ID');
    const { status } = req.body;
    const validStatuses = ['Processing', 'Packed', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled', 'Failed'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }

    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });

    const prevStatus = order.status;
    if (prevStatus === status) {
      return res.json({ message: 'Order status updated', order });
    }

    const wasInactive = INACTIVE_ORDER_STATUSES.includes(prevStatus);
    const willBeInactive = INACTIVE_ORDER_STATUSES.includes(status);

    // Active -> Cancelled/Failed: atomically claim restock once and return items to inventory
    if (!wasInactive && willBeInactive) {
      const setFields = { status, stockRestored: true };
      if (status === 'Cancelled' && order.cancellationRequest?.status === 'Pending') {
        setFields['cancellationRequest.status'] = 'Approved';
        setFields['cancellationRequest.adminComment'] = 'Cancelled by admin';
        setFields['cancellationRequest.reviewedAt'] = new Date();
      }

      const claimed = await Order.findOneAndUpdate(
        {
          _id: req.params.id,
          status: { $nin: INACTIVE_ORDER_STATUSES },
          stockRestored: { $ne: true },
        },
        {
          $set: setFields,
          $push: { statusHistory: { status, updatedAt: new Date() } },
        },
        { new: true }
      );

      if (claimed) {
        await restockOrderItems(claimed.items);
        return res.json({ message: 'Order status updated and stock restored', order: claimed });
      }

      // Already marked inactive/restored concurrently; just reflect requested inactive status
      const latest = await Order.findById(req.params.id);
      if (latest && latest.status !== status) {
        latest.status = status;
        latest.statusHistory.push({ status, updatedAt: new Date() });
        await latest.save();
      }
      return res.json({ message: 'Order status updated', order: latest || order });
    }

    // Cancelled/Failed -> Active: re-reserve stock if it had previously been restored
    if (wasInactive && !willBeInactive && order.stockRestored) {
      await reserveOrderStock(aggregateOrderItemQuantities(order.items));
      order.stockRestored = false;
    }

    order.status = status;
    order.statusHistory.push({ status, updatedAt: new Date() });
    await order.save();

    res.json({ message: 'Order status updated', order });
  } catch (error) {
    formatServerError(res, error);
  }
};

// ─── POST /api/orders/:id/cancel-request (customer) ─────────────────────────
const requestOrderCancellation = async (req, res) => {
  try {
    assertValidObjectId(req.params.id, 'order ID');
    const { reason, otherReason } = req.body;
    if (!reason || !reason.trim()) {
      return res.status(400).json({ message: 'Please select a reason for cancellation' });
    }

    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });

    // Verify ownership
    if (order.user.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Forbidden' });
    }

    // Check if order is in a cancellable state
    if (['Out for Delivery', 'Delivered', 'Cancelled', 'Failed'].includes(order.status)) {
      return res.status(400).json({
        message: `Order cannot be cancelled because it is already "${order.status}".`,
      });
    }

    if (order.cancellationRequest?.status === 'Pending') {
      return res.status(400).json({ message: 'A cancellation request is already pending review for this order' });
    }

    order.cancellationRequest = {
      isRequested: true,
      reason: reason.trim(),
      otherReason: otherReason ? otherReason.trim() : '',
      requestedAt: new Date(),
      status: 'Pending',
      adminComment: '',
      reviewedAt: null,
    };

    order.statusHistory.push({
      status: `Cancellation Requested (${reason.trim()})`,
      updatedAt: new Date(),
    });

    await order.save();
    res.json({ message: 'Cancellation request submitted to admin', order });
  } catch (error) {
    formatServerError(res, error);
  }
};

// ─── GET /api/orders/cancellations (admin: separated cancellation space) ────────
const getCancellationRequests = async (req, res) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 200, 1), 500);
    const page = Math.max(Number(req.query.page) || 1, 1);
    const orders = await Order.find({ 'cancellationRequest.isRequested': true })
      .populate('user', 'firstName lastName email phone')
      .sort({ 'cancellationRequest.requestedAt': -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();
    res.json(orders);
  } catch (error) {
    formatServerError(res, error);
  }
};

// ─── PUT /api/orders/:id/review-cancellation (admin) ──────────────────────────
const reviewCancellationRequest = async (req, res) => {
  try {
    assertValidObjectId(req.params.id, 'order ID');
    const { action, comment } = req.body; // action: 'approve' or 'reject'
    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({ message: 'Action must be "approve" or "reject"' });
    }

    const order = await Order.findById(req.params.id).populate('user', 'firstName lastName email');
    if (!order) return res.status(404).json({ message: 'Order not found' });

    if (!order.cancellationRequest || !order.cancellationRequest.isRequested) {
      return res.status(400).json({ message: 'No cancellation request found for this order' });
    }

    if (order.cancellationRequest.status !== 'Pending') {
      return res.status(400).json({
        message: `Cancellation request has already been ${order.cancellationRequest.status.toLowerCase()}`,
      });
    }

    const shouldRestock = !order.stockRestored && !INACTIVE_ORDER_STATUSES.includes(order.status);

    if (action === 'approve') {
      const updatedOrder = await Order.findOneAndUpdate(
        {
          _id: req.params.id,
          'cancellationRequest.status': 'Pending',
        },
        {
          $set: {
            status: 'Cancelled',
            stockRestored: true,
            'cancellationRequest.status': 'Approved',
            'cancellationRequest.adminComment': comment ? comment.trim() : 'Approved by admin',
            'cancellationRequest.reviewedAt': new Date(),
          },
          $push: {
            statusHistory: { status: 'Cancelled (Request Approved)', updatedAt: new Date() },
          },
        },
        { new: true }
      ).populate('user', 'firstName lastName email');

      if (!updatedOrder) {
        return res.status(400).json({ message: 'Cancellation request has already been reviewed' });
      }

      if (shouldRestock) {
        await restockOrderItems(updatedOrder.items);
      }

      return res.json({
        message: 'Cancellation request approved and order cancelled',
        order: updatedOrder,
      });
    }

    const rejectedOrder = await Order.findOneAndUpdate(
      {
        _id: req.params.id,
        'cancellationRequest.status': 'Pending',
      },
      {
        $set: {
          'cancellationRequest.status': 'Rejected',
          'cancellationRequest.adminComment': comment ? comment.trim() : 'Rejected by admin',
          'cancellationRequest.reviewedAt': new Date(),
        },
        $push: {
          statusHistory: { status: 'Cancellation Request Rejected', updatedAt: new Date() },
        },
      },
      { new: true }
    ).populate('user', 'firstName lastName email');

    if (!rejectedOrder) {
      return res.status(400).json({ message: 'Cancellation request has already been reviewed' });
    }

    res.json({
      message: 'Cancellation request rejected',
      order: rejectedOrder,
    });
  } catch (error) {
    formatServerError(res, error);
  }
};

// ─── GET /api/orders/stats (admin dashboard) ──────────────────────────────────
const getOrderStats = async (req, res) => {
  try {
    const [totalOrders, pendingCancellations, totalUsers, revenueAgg, recentOrders] = await Promise.all([
      Order.countDocuments(),
      Order.countDocuments({ 'cancellationRequest.status': 'Pending' }),
      User.countDocuments({ role: 'user' }),
      Order.aggregate([
        { $match: { status: { $nin: ['Cancelled', 'Failed'] } } },
        { $group: { _id: null, total: { $sum: '$totalAmount' } } },
      ]),
      Order.find()
        .populate('user', 'firstName lastName email')
        .sort({ createdAt: -1 })
        .limit(6)
        .lean(),
    ]);
    const totalRevenue = revenueAgg[0]?.total || 0;

    res.json({ totalOrders, pendingCancellations, totalUsers, totalRevenue, recentOrders });
  } catch (error) {
    formatServerError(res, error);
  }
};

module.exports = {
  createOrder,
  getMyOrders,
  getOrderById,
  getAllOrders,
  updateOrderStatus,
  getOrderStats,
  requestOrderCancellation,
  getCancellationRequests,
  reviewCancellationRequest,
};
