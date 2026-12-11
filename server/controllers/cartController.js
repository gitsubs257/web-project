const Cart = require('../models/Cart');
const Product = require('../models/Product');
const { parsePositiveInt, formatStockErrorMessage } = require('../utils/stockValidation');
const { assertValidObjectId, formatServerError } = require('../utils/validation');

// ─── GET /api/cart ────────────────────────────────────────────────────────────
const getCart = async (req, res) => {
  try {
    const cart = await Cart.findOne({ user: req.user._id }).populate('items.product').lean();
    if (!cart) return res.json({ items: [] });
    res.json(cart);
  } catch (error) {
    formatServerError(res, error);
  }
};

// ─── POST /api/cart ───────────────────────────────────────────────────────────
// Add item or increase quantity if already in cart
const addToCart = async (req, res) => {
  try {
    const { productId, variantWeight, quantity = 1 } = req.body;
    if (!productId || !variantWeight) {
      return res.status(400).json({ message: 'productId and variantWeight are required' });
    }
    assertValidObjectId(productId, 'product ID');

    const qty = parsePositiveInt(quantity);
    if (!qty) {
      return res.status(400).json({ message: 'Quantity must be at least 1' });
    }

    // Verify product and variant exist
    const product = await Product.findById(productId);
    if (!product) return res.status(404).json({ message: 'Product not found' });

    const variant = product.variants.find((v) => v.weight === variantWeight);
    if (!variant) return res.status(404).json({ message: 'Variant not found' });
    if (variant.stock < 1) {
      return res.status(400).json({ message: formatStockErrorMessage(product.name, variantWeight, 0) });
    }

    let cart = await Cart.findOne({ user: req.user._id });
    if (!cart) {
      cart = new Cart({ user: req.user._id, items: [] });
    }

    // Check if same product + variant already in cart
    const existingIdx = cart.items.findIndex(
      (i) => i.product.toString() === productId && i.variantWeight === variantWeight
    );

    const newQuantity = existingIdx > -1 ? cart.items[existingIdx].quantity + qty : qty;
    if (newQuantity > variant.stock) {
      return res.status(400).json({
        message: formatStockErrorMessage(product.name, variantWeight, variant.stock),
      });
    }

    if (existingIdx > -1) {
      cart.items[existingIdx].quantity = newQuantity;
    } else {
      cart.items.push({ product: productId, variantWeight, quantity: newQuantity });
    }

    await cart.save();
    const populated = await cart.populate('items.product');
    res.json({ message: 'Item added to cart', cart: populated });
  } catch (error) {
    formatServerError(res, error);
  }
};

// ─── PUT /api/cart/:itemId ────────────────────────────────────────────────────
// Update quantity of a specific cart item
const updateCartItem = async (req, res) => {
  try {
    assertValidObjectId(req.params.itemId, 'cart item ID');
    const qty = parsePositiveInt(req.body.quantity);
    if (!qty) {
      return res.status(400).json({ message: 'Quantity must be at least 1' });
    }

    const cart = await Cart.findOne({ user: req.user._id });
    if (!cart) return res.status(404).json({ message: 'Cart not found' });

    const item = cart.items.id(req.params.itemId);
    if (!item) return res.status(404).json({ message: 'Cart item not found' });

    const product = await Product.findById(item.product);
    const variant = product?.variants?.find((v) => v.weight === item.variantWeight);
    if (!product || !variant) {
      return res.status(404).json({ message: 'Product variant not found' });
    }

    if (variant.stock < 1 || qty > variant.stock) {
      return res.status(400).json({
        message: formatStockErrorMessage(product.name, item.variantWeight, variant.stock),
      });
    }

    item.quantity = qty;
    await cart.save();
    const populated = await cart.populate('items.product');
    res.json({ message: 'Cart updated', cart: populated });
  } catch (error) {
    formatServerError(res, error);
  }
};

// ─── DELETE /api/cart/:itemId ─────────────────────────────────────────────────
const removeCartItem = async (req, res) => {
  try {
    assertValidObjectId(req.params.itemId, 'cart item ID');
    const cart = await Cart.findOne({ user: req.user._id });
    if (!cart) return res.status(404).json({ message: 'Cart not found' });

    const item = cart.items.id(req.params.itemId);
    if (!item) return res.status(404).json({ message: 'Cart item not found' });

    item.deleteOne();
    await cart.save();
    const populated = await cart.populate('items.product');
    res.json({ message: 'Item removed', cart: populated });
  } catch (error) {
    formatServerError(res, error);
  }
};

// ─── DELETE /api/cart ─────────────────────────────────────────────────────────
// Clear entire cart (used after checkout)
const clearCart = async (req, res) => {
  try {
    await Cart.findOneAndUpdate({ user: req.user._id }, { items: [] });
    res.json({ message: 'Cart cleared' });
  } catch (error) {
    formatServerError(res, error);
  }
};

module.exports = { getCart, addToCart, updateCartItem, removeCartItem, clearCart };
