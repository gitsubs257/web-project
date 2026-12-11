import { useState, useEffect, useRef } from 'react'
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
  const [menuOpen, setMenuOpen] = useState(false)
  const dropdownRef = useRef(null)

  const imageUrl = getImageUrl(product.image)

  useEffect(() => {
    if (!menuOpen) return
    const handleOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setMenuOpen(false)
      }
    }
    const handleEscape = (e) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('pointerdown', handleOutside)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('pointerdown', handleOutside)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [menuOpen])

  const handleVariantSelect = (variant) => {
    if (!variant || variant.stock < 1) return
    setSelectedVariant(variant)
    setMenuOpen(false)
  }

  const handleDropdownKeyDown = (e) => {
    const enabledVariants = product.variants.filter((v) => v.stock >= 1)
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!menuOpen) {
        setMenuOpen(true)
        return
      }
      if (enabledVariants.length === 0) return
      const currentIdx = enabledVariants.findIndex((v) => v.weight === selectedVariant?.weight)
      const nextIdx =
        e.key === 'ArrowDown'
          ? (currentIdx + 1) % enabledVariants.length
          : (currentIdx - 1 + enabledVariants.length) % enabledVariants.length
      setSelectedVariant(enabledVariants[nextIdx])
    } else if (e.key === 'Tab') {
      setMenuOpen(false)
    }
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
    <article className={`product-card${menuOpen ? ' dropdown-open' : ''}`}>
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
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.35rem' }}>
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
          <div className="variant-dropdown" ref={dropdownRef}>
            <button
              type="button"
              id={`variant-${product._id}`}
              className={`variant-select variant-dropdown-trigger${menuOpen ? ' open' : ''}`}
              aria-haspopup="listbox"
              aria-expanded={menuOpen}
              aria-label="Select weight"
              onClick={() => setMenuOpen((o) => !o)}
              onKeyDown={handleDropdownKeyDown}
            >
              <span className="truncate">{selectedVariant?.weight || ''}</span>
              <svg
                className="variant-dropdown-chevron"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path d="M6 8l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>

            {menuOpen && (
              <ul
                role="listbox"
                className="variant-dropdown-menu"
                aria-label={`${product.name} package weights`}
              >
                {product.variants.map((v) => {
                  const isSelected = selectedVariant?.weight === v.weight
                  const disabled = v.stock < 1
                  return (
                    <li
                      key={v.weight}
                      role="option"
                      aria-selected={isSelected}
                      aria-disabled={disabled}
                      className={`variant-dropdown-option${isSelected ? ' selected' : ''}${disabled ? ' disabled' : ''}`}
                      onClick={() => handleVariantSelect(v)}
                    >
                      <span>{v.weight}</span>
                      {disabled && <span className="variant-option-tag">Out of stock</span>}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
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
