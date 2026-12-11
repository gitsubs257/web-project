const Product = require('../models/Product');
const path = require('path');
const fs = require('fs');
const { assertValidObjectId, formatServerError } = require('../utils/validation');

/**
 * Mask exact variant stock (> 1) on public product endpoints while preserving 0 ("Out of Stock"),
 * 1 ("Only 1 left"), and >= 2 ("In Stock") semantics expected by the storefront.
 */
const sanitizePublicProduct = (product) => ({
  ...product,
  variants: Array.isArray(product.variants)
    ? product.variants.map((v) => ({
        ...v,
        inStock: (v.stock ?? 0) > 0,
        lowStock: v.stock === 1,
        stock: v.stock < 1 ? 0 : v.stock === 1 ? 1 : 2,
      }))
    : [],
});

// ─── GET /api/products ────────────────────────────────────────────────────────
const getProducts = async (req, res) => {
  try {
    const products = await Product.find({ isActive: true }).sort({ createdAt: -1 }).lean();
    res.json(products.map(sanitizePublicProduct));
  } catch (error) {
    formatServerError(res, error);
  }
};

// ─── GET /api/products/all (admin: includes inactive & exact stock) ───────────
const getAllProducts = async (req, res) => {
  try {
    const products = await Product.find().sort({ createdAt: -1 }).lean();
    res.json(products);
  } catch (error) {
    formatServerError(res, error);
  }
};

// ─── GET /api/products/:id ────────────────────────────────────────────────────
const getProductById = async (req, res) => {
  try {
    assertValidObjectId(req.params.id, 'product ID');
    const product = await Product.findById(req.params.id).lean();
    if (!product || !product.isActive) return res.status(404).json({ message: 'Product not found' });
    res.json(sanitizePublicProduct(product));
  } catch (error) {
    formatServerError(res, error);
  }
};

// ─── POST /api/products (admin) ───────────────────────────────────────────────
const createProduct = async (req, res) => {
  try {
    const { name, description, category, variants } = req.body;
    if (!name) return res.status(400).json({ message: 'Product name is required' });

    // Parse variants (sent as JSON string from multipart form)
    let parsedVariants = [];
    if (variants) {
      try {
        parsedVariants = typeof variants === 'string' ? JSON.parse(variants) : variants;
      } catch {
        return res.status(400).json({ message: 'Invalid variants format' });
      }
    }

    const imagePath = req.file ? `uploads/${req.file.filename}` : '';

    const product = await Product.create({
      name,
      description: description || '',
      image: imagePath,
      category: category || 'Tea',
      variants: parsedVariants,
    });

    res.status(201).json({ message: 'Product created', product });
  } catch (error) {
    formatServerError(res, error);
  }
};

// ─── PUT /api/products/:id (admin) ────────────────────────────────────────────
const updateProduct = async (req, res) => {
  try {
    assertValidObjectId(req.params.id, 'product ID');
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ message: 'Product not found' });

    const { name, description, category, variants, isActive } = req.body;

    if (name !== undefined)        product.name = name;
    if (description !== undefined) product.description = description;
    if (category !== undefined)    product.category = category;
    if (isActive !== undefined)    product.isActive = isActive === 'true' || isActive === true;

    if (variants) {
      try {
        product.variants = typeof variants === 'string' ? JSON.parse(variants) : variants;
      } catch {
        return res.status(400).json({ message: 'Invalid variants format' });
      }
    }

    // Update image if new file uploaded
    if (req.file) {
      // Remove old image file
      if (product.image) {
        const oldPath = path.join(__dirname, '..', product.image);
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      }
      product.image = `uploads/${req.file.filename}`;
    }

    await product.save();
    res.json({ message: 'Product updated', product });
  } catch (error) {
    formatServerError(res, error);
  }
};

// ─── DELETE /api/products/:id (admin) ─────────────────────────────────────────
const deleteProduct = async (req, res) => {
  try {
    assertValidObjectId(req.params.id, 'product ID');
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ message: 'Product not found' });

    // Remove associated image
    if (product.image) {
      const imgPath = path.join(__dirname, '..', product.image);
      if (fs.existsSync(imgPath)) fs.unlinkSync(imgPath);
    }

    await product.deleteOne();
    res.json({ message: 'Product deleted' });
  } catch (error) {
    formatServerError(res, error);
  }
};

module.exports = { getProducts, getAllProducts, getProductById, createProduct, updateProduct, deleteProduct };
