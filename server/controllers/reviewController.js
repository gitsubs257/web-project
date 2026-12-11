const mongoose = require('mongoose');
const Review = require('../models/Review');
const Order = require('../models/Order');
const Product = require('../models/Product');
const { assertValidObjectId, formatServerError } = require('../utils/validation');

/**
 * Recomputes average rating and review count for a product
 */
const updateProductReviewStats = async (productId) => {
  try {
    const stats = await Review.aggregate([
      { $match: { product: new mongoose.Types.ObjectId(productId) } },
      {
        $group: {
          _id: '$product',
          numReviews: { $sum: 1 },
          avgRating: { $avg: '$rating' },
        },
      },
    ]);

    if (stats.length > 0) {
      await Product.findByIdAndUpdate(productId, {
        ratings: Math.round(stats[0].avgRating * 10) / 10,
        numReviews: stats[0].numReviews,
      });
    } else {
      await Product.findByIdAndUpdate(productId, {
        ratings: 0,
        numReviews: 0,
      });
    }
  } catch (error) {
    console.error('Error updating product review stats:', error);
  }
};

// ─── POST /api/products/:productId/reviews (Customer: Delivered Order Only) ─
const createOrUpdateReview = async (req, res) => {
  try {
    const { productId } = req.params;
    assertValidObjectId(productId, 'product ID');
    const { rating, title, comment, orderId } = req.body;

    const product = await Product.findById(productId);
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    // 1. Strict verification: Customer must have this product in an order with status 'Delivered'
    const deliveredQuery = {
      user: req.user._id,
      status: 'Delivered',
      'items.product': productId,
    };
    if (orderId) {
      deliveredQuery._id = orderId;
    }

    const deliveredOrder = await Order.findOne(deliveredQuery);

    if (!deliveredOrder) {
      return res.status(403).json({
        message: 'You can only review products from orders that have been successfully delivered to you.',
      });
    }

    // 2. Validate input
    const parsedRating = Number(rating);
    if (!parsedRating || parsedRating < 1 || parsedRating > 5) {
      return res.status(400).json({ message: 'Please select a valid rating between 1 and 5 stars' });
    }
    if (!comment || !comment.trim()) {
      return res.status(400).json({ message: 'Please write a brief comment describing your experience' });
    }

    // 3. Check for existing review by this user on this product
    let review = await Review.findOne({ user: req.user._id, product: productId });
    let isUpdate = false;

    if (review) {
      isUpdate = true;
      review.rating = parsedRating;
      review.title = title ? title.trim() : '';
      review.comment = comment.trim();
      review.order = deliveredOrder._id;
      review.isVerifiedPurchase = true;
      await review.save();
    } else {
      review = await Review.create({
        user: req.user._id,
        product: productId,
        order: deliveredOrder._id,
        rating: parsedRating,
        title: title ? title.trim() : '',
        comment: comment.trim(),
        isVerifiedPurchase: true,
      });
    }

    await updateProductReviewStats(productId);

    // Return populated review
    const populated = await Review.findById(review._id).populate('user', 'firstName lastName');

    res.status(isUpdate ? 200 : 201).json({
      message: isUpdate ? 'Review updated successfully!' : 'Thank you for your review!',
      review: populated,
    });
  } catch (error) {
    formatServerError(res, error);
  }
};

// ─── GET /api/products/:productId/reviews (Public) ───────────────────────────
const getProductReviews = async (req, res) => {
  try {
    const { productId } = req.params;
    assertValidObjectId(productId, 'product ID');

    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);
    const page = Math.max(Number(req.query.page) || 1, 1);

    const [reviews, aggStats] = await Promise.all([
      Review.find({ product: productId })
        .populate('user', 'firstName lastName')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Review.aggregate([
        { $match: { product: new mongoose.Types.ObjectId(productId) } },
        { $group: { _id: '$rating', count: { $sum: 1 } } },
      ]),
    ]);

    const ratingCounts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    let totalReviews = 0;
    let sum = 0;

    aggStats.forEach((entry) => {
      if (ratingCounts[entry._id] !== undefined) {
        ratingCounts[entry._id] = entry.count;
        totalReviews += entry.count;
        sum += entry._id * entry.count;
      }
    });

    const averageRating = totalReviews > 0 ? Math.round((sum / totalReviews) * 10) / 10 : 0;

    res.json({
      reviews,
      totalReviews,
      averageRating,
      ratingCounts,
    });
  } catch (error) {
    formatServerError(res, error);
  }
};

// ─── GET /api/products/:productId/review-eligibility (Customer) ──────────────
const checkReviewEligibility = async (req, res) => {
  try {
    const { productId } = req.params;
    assertValidObjectId(productId, 'product ID');

    const [deliveredOrder, existingReview] = await Promise.all([
      Order.findOne({
        user: req.user._id,
        status: 'Delivered',
        'items.product': productId,
      })
        .select('_id')
        .sort({ createdAt: -1 })
        .lean(),
      Review.findOne({
        user: req.user._id,
        product: productId,
      }).lean(),
    ]);

    res.json({
      canReview: Boolean(deliveredOrder),
      hasDeliveredOrder: Boolean(deliveredOrder),
      deliveredOrderId: deliveredOrder ? deliveredOrder._id : null,
      existingReview,
    });
  } catch (error) {
    formatServerError(res, error);
  }
};

// ─── GET /api/products/reviews/my (Customer: All my submitted reviews) ────────
const getMyReviews = async (req, res) => {
  try {
    const reviews = await Review.find({ user: req.user._id })
      .populate('product', 'name image category')
      .sort({ updatedAt: -1 })
      .lean();
    res.json(reviews);
  } catch (error) {
    formatServerError(res, error);
  }
};

// ─── DELETE /api/products/:productId/reviews/:reviewId (Owner / Admin) ───────
const deleteReview = async (req, res) => {
  try {
    const { reviewId, productId } = req.params;
    assertValidObjectId(reviewId, 'review ID');
    const review = await Review.findById(reviewId);

    if (!review) {
      return res.status(404).json({ message: 'Review not found' });
    }

    if (review.user.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'You do not have permission to delete this review' });
    }

    await review.deleteOne();
    await updateProductReviewStats(productId || review.product);

    res.json({ message: 'Review removed successfully' });
  } catch (error) {
    formatServerError(res, error);
  }
};

module.exports = {
  createOrUpdateReview,
  getProductReviews,
  checkReviewEligibility,
  getMyReviews,
  deleteReview,
};
