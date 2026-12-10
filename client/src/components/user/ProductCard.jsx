import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext.jsx'
import { useCart } from '../../context/CartContext.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { getImageUrl } from '../../utils/imageUrl.js'
import { getStockBadge } from '../../utils/stockDisplay.js'

/**
 * ProductCard — shown on the home page grid.
 * Includes: image, category, name, variant dropdown, price, stock badge, Add to Cart.
 */
export default function ProductCard({ product }) {
  const navigate = useNavigate()
  const { isAuthenticated } = useAuth()
  const { addItem } = useCart()
  const { showToast } = useToast()

  // Default to first variant
  const [selectedVariant, setSelectedVariant] = useState(product.variants?.[0] || null)
  const [adding, setAdding] = useState(false)

  const imageUrl = getImageUrl(product.image)

  const handleVariantChange = (e) => {
    const variant = product.variants.find((v) => v.weight === e.target.value)
    setSelectedVariant(variant)
  }

  const handleAddToCart = async (e) => {
    e.stopPropagation()
    if (!isAuthenticated) {
      showToast('Please login to add items to your cart', 'warning')
      navigate('/login')
      return
    }
    if (!selectedVariant || selectedVariant.stock < 1) return
    try {
      setAdding(true)
      await addItem(product._id, selectedVariant.weight)
      showToast(`${product.name} (${selectedVariant.weight}) added to cart!`, 'success')
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to add to cart', 'error')
    } finally {
      setAdding(false)
    }
  }

  const stockBadge = getStockBadge(selectedVariant, 'In Stock')
  const isOutOfStock = stockBadge.isOutOfStock

  const getBadgeText = (name = '') => {
    if (name.includes('Varam')) return '👑 Signature Reserve'
    if (name.includes('Rose')) return '🌹 Floral Infused'
    if (name.includes('Masala')) return '🌶️ Spiced Malty'
    if (name.includes('Green')) return '🍃 100% Whole Leaf'
    if (name.includes('Subash')) return '🏆 Estate Heritage'
    return '🍃 Artisanal Blend'
  }

  return (
    <article className="product-card">
      <span className="product-card-badge">{getBadgeText(product.name)}</span>
      {/* Image */}
      <div
        className="product-card-image-wrap"
        onClick={() => navigate(`/products/${product._id}`)}
        aria-label={`View ${product.name} details`}
      >
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={`${product.name} — Best Tea in Tamil Nadu, Oddanchatram`}
            className="product-image"
            loading="lazy"
            decoding="async"
            onError={(e) => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'flex'; }}
          />
        ) : null}
        <div
          className="product-image-placeholder"
          style={{ display: imageUrl ? 'none' : 'flex' }}
        >
          <span className="placeholder-icon">🍃</span>
          <span>Product Image</span>
        </div>
      </div>

      {/* Body */}
      <div className="product-card-body">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span className="product-card-category">{product.category}</span>
          {product.numReviews > 0 ? (
            <div style={{ fontSize: '0.72rem', color: '#eab308', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
              <span>★</span>
              <span style={{ color: 'var(--gray-800)', fontSize: '0.72rem', fontWeight: 700 }}>
                {(product.ratings || 0).toFixed(1)}
              </span>
              <span style={{ color: 'var(--gray-400)', fontSize: '0.68rem', fontWeight: 500 }}>
                ({product.numReviews})
              </span>
            </div>
          ) : (
            <div style={{ fontSize: '0.72rem', color: 'var(--gray-400)', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
              <span style={{ color: '#eab308' }}>★</span>
              <span style={{ fontSize: '0.68rem', fontWeight: 500 }}>New Arrival</span>
            </div>
          )}
        </div>
        <h3
          className="product-card-name"
          onClick={() => navigate(`/products/${product._id}`)}
        >
          {product.name}
        </h3>

        {/* Variant selector + price */}
        <div className="variant-select-row">
          <select
            id={`variant-${product._id}`}
            className="variant-select"
            value={selectedVariant?.weight || ''}
            onChange={handleVariantChange}
            aria-label="Select weight"
          >
            {product.variants.map((v) => (
              <option key={v.weight} value={v.weight} disabled={v.stock < 1}>
                {v.weight}{v.stock < 1 ? ' (Out of stock)' : ''}
              </option>
            ))}
          </select>
          <span className="product-price">
            ₹{selectedVariant?.price ?? '—'}
          </span>
        </div>

        {/* Stock badge */}
        <span className={`stock-badge ${stockBadge.statusClass}`}>
          {stockBadge.label}
        </span>

        {/* Add to Cart */}
        <button
          id={`add-to-cart-${product._id}`}
          className="add-to-cart-btn"
          onClick={handleAddToCart}
          disabled={isOutOfStock || adding}
        >
          {adding ? 'Adding...' : isOutOfStock ? 'Out of Stock' : '🛒 Add to Cart'}
        </button>
      </div>
    </article>
  )
}
