const Cart = require('../models/Cart');
const Coupon = require('../models/Coupon');
const Order = require('../models/Order');
const Product = require('../models/Product');
const { parsePositiveInt, formatStockErrorMessage } = require('./stockValidation');

const createHttpError = (status, message) => {
  const err = new Error(message);
  err.status = status;
  return err;
};

/**
 * Validate items, verify live variant stock, compute subtotal/discount/total, and return checkout snapshot.
 * @param {{ items: Array, userId: string|object, couponCode?: string }} params
 */
const prepareOrderCheckout = async ({ items, userId, couponCode }) => {
  if (!Array.isArray(items) || items.length === 0) {
    throw createHttpError(400, 'No items in order');
  }

  let subtotal = 0;
  const orderItems = [];
  const aggregatedQuantities = new Map();

  for (const item of items) {
    const qty = parsePositiveInt(item.quantity);
    if (!qty) {
      throw createHttpError(400, 'Item quantity must be at least 1');
    }

    const product = await Product.findById(item.productId);
    if (!product) {
      throw createHttpError(404, `Product ${item.productId} not found`);
    }

    const variant = product.variants.find((v) => v.weight === item.variantWeight);
    if (!variant) {
      throw createHttpError(404, `Variant ${item.variantWeight} not found`);
    }

    const key = `${product._id.toString()}:${item.variantWeight}`;
    const existing = aggregatedQuantities.get(key) || {
      productId: product._id,
      productName: product.name,
      variantWeight: item.variantWeight,
      quantity: 0,
    };
    existing.quantity += qty;
    aggregatedQuantities.set(key, existing);

    if (variant.stock < existing.quantity) {
      throw createHttpError(
        400,
        formatStockErrorMessage(product.name, item.variantWeight, variant.stock)
      );
    }

    subtotal += variant.price * qty;

    orderItems.push({
      product: product._id,
      name: product.name,
      image: product.image,
      variantWeight: item.variantWeight,
      price: variant.price,
      quantity: qty,
    });
  }

  let discount = 0;
  let appliedCoupon = '';
  if (couponCode) {
    const coupon = await Coupon.findOne({ code: couponCode.toUpperCase().trim(), isActive: true });
    if (coupon && new Date(coupon.expiryDate) >= new Date() && subtotal >= coupon.minOrderValue) {
      let isEligible = true;
      if (coupon.firstOrderOnly) {
        const previousOrdersCount = await Order.countDocuments({
          user: userId,
          status: { $ne: 'Cancelled' },
        });
        if (previousOrdersCount > 0) {
          isEligible = false;
        }
      }

      if (isEligible) {
        appliedCoupon = coupon.code;
        discount =
          coupon.discountType === 'percent'
            ? (subtotal * coupon.discountValue) / 100
            : coupon.discountValue;
        discount = Math.min(discount, subtotal);
      }
    }
  }

  const deliveryCharge = 0;
  const totalAmount = Math.max(0, subtotal - discount + deliveryCharge);

  return {
    orderItems,
    aggregatedQuantities,
    subtotal,
    discount,
    appliedCoupon,
    deliveryCharge,
    totalAmount,
  };
};

/** Roll back previously decremented variant stock counts if checkout fails mid-order. */
const rollbackStockDeductions = async (entries) => {
  for (const entry of entries) {
    await Product.findOneAndUpdate(
      { _id: entry.productId, 'variants.weight': entry.variantWeight },
      { $inc: { 'variants.$.stock': entry.quantity } }
    );
  }
};

/**
 * Atomically reserve/decrement stock for all aggregated order items before persisting an order.
 * Rolls back partial decrements on failure and throws a 400 error if stock is exhausted.
 */
const reserveOrderStock = async (aggregatedQuantities) => {
  const decrementedEntries = [];
  for (const entry of aggregatedQuantities.values()) {
    const updatedProduct = await Product.findOneAndUpdate(
      {
        _id: entry.productId,
        variants: { $elemMatch: { weight: entry.variantWeight, stock: { $gte: entry.quantity } } },
      },
      { $inc: { 'variants.$.stock': -entry.quantity } },
      { new: true }
    );

    if (!updatedProduct) {
      await rollbackStockDeductions(decrementedEntries);
      const latestProduct = await Product.findById(entry.productId);
      const latestVariant = latestProduct?.variants?.find((v) => v.weight === entry.variantWeight);
      throw createHttpError(
        400,
        formatStockErrorMessage(entry.productName, entry.variantWeight, latestVariant?.stock ?? 0)
      );
    }

    decrementedEntries.push(entry);
  }
  return decrementedEntries;
};

/** Remove ordered items from the user's cart after order creation. */
const removeOrderedItemsFromCart = async (userId, items) => {
  const cart = await Cart.findOne({ user: userId });
  if (!cart) return;

  cart.items = cart.items.filter((cartItem) => {
    return !items.some(
      (orderedItem) =>
        cartItem.product.toString() === String(orderedItem.productId) &&
        cartItem.variantWeight === orderedItem.variantWeight
    );
  });
  await cart.save();
};

module.exports = {
  prepareOrderCheckout,
  reserveOrderStock,
  rollbackStockDeductions,
  removeOrderedItemsFromCart,
};
