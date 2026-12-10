import { useCart } from '../../context/CartContext.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { getImageUrl } from '../../utils/imageUrl.js'
import { getCartItemStockIssue } from '../../utils/stockDisplay.js'

/**
 * CartItem — single row in the Cart page.
 * Includes: checkbox (for "Buy Now" selection), image, name, weight, qty controls, price, remove.
 */
export default function CartItem({ item, selected, onToggleSelect }) {
  const { updateItem, removeItem } = useCart()
  const { showToast } = useToast()

  const product = item.product
  const imageUrl = getImageUrl(product?.image)
  const variant = product?.variants?.find((v) => v.weight === item.variantWeight)
  const price = variant?.price ?? 0
  const availableStock = variant?.stock ?? 0
  const stockIssue = getCartItemStockIssue(item)
  const atStockLimit = !variant || availableStock < 1 || item.quantity >= availableStock

  const handleQtyChange = async (newQty) => {
    if (newQty < 1) return
    const targetQty =
      newQty < item.quantity && availableStock >= 1 && newQty > availableStock
        ? availableStock
        : newQty

    if (targetQty > item.quantity && atStockLimit) {
      showToast(
        availableStock === 1
          ? `Only 1 left in stock for ${product?.name} (${item.variantWeight})`
          : `Cannot add more than available stock for ${product?.name} (${item.variantWeight})`,
        'warning'
      )
      return
    }
    try {
      await updateItem(item._id, targetQty)
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update quantity', 'error')
    }
  }

  const handleRemove = async () => {
    try {
      await removeItem(item._id)
      showToast('Item removed from cart', 'info')
    } catch {
      showToast('Failed to remove item', 'error')
    }
  }

  return (
    <div className="cart-item">
      {/* Selection checkbox */}
      <input
        type="checkbox"
        className="checkbox-custom"
        id={`select-item-${item._id}`}
        checked={selected}
        onChange={() => onToggleSelect(item._id)}
        aria-label={`Select ${product?.name}`}
      />

      {/* Product image */}
      <div style={{ width: 70, height: 70, flexShrink: 0 }}>
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={product?.name}
            loading="lazy"
            decoding="async"
            style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 8 }}
            onError={(e) => { e.target.style.display = 'none' }}
          />
        ) : (
          <div className="product-image-placeholder" style={{ width: 70, height: 70, borderRadius: 8, fontSize: '0.7rem' }}>
            <span style={{ fontSize: '1.5rem' }}>🍃</span>
          </div>
        )}
      </div>

      {/* Details */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="font-600 truncate" style={{ fontSize: '0.9375rem', marginBottom: 2 }}>
          {product?.name}
        </div>
        <div className="text-gray" style={{ fontSize: '0.8125rem', marginBottom: 6, display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <span>{item.variantWeight}</span>
          {availableStock === 1 && !stockIssue && (
            <span className="stock-badge low-stock">Only 1 left</span>
          )}
        </div>
        {/* Qty controls */}
        <div className="qty-controls">
          <button
            className="qty-btn"
            onClick={() => handleQtyChange(item.quantity - 1)}
            disabled={item.quantity <= 1}
            aria-label="Decrease quantity"
          >
            −
          </button>
          <span className="qty-display">{item.quantity}</span>
          <button
            className="qty-btn"
            onClick={() => handleQtyChange(item.quantity + 1)}
            disabled={atStockLimit}
            aria-label="Increase quantity"
            title={atStockLimit ? (availableStock === 1 ? 'Only 1 left in stock' : 'Stock limit reached') : 'Increase quantity'}
          >
            +
          </button>
        </div>
        {stockIssue && (
          <div style={{ marginTop: 6, fontSize: '0.78125rem', color: 'var(--error)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span>⚠️ {stockIssue.message}</span>
            {stockIssue.availableStock >= 1 && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ padding: '0.1rem 0.45rem', height: 'auto', fontSize: '0.75rem', color: 'var(--tea-green-dark)', textDecoration: 'underline' }}
                onClick={() => handleQtyChange(stockIssue.availableStock)}
              >
                {stockIssue.availableStock === 1 ? 'Adjust to 1' : 'Adjust to available'}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Price + Remove */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8, flexShrink: 0 }}>
        <span className="product-price" style={{ fontSize: '1rem' }}>
          ₹{(price * item.quantity).toFixed(0)}
        </span>
        <button
          className="btn btn-ghost btn-sm"
          style={{ color: 'var(--error)', padding: '0.25rem 0.5rem', fontSize: '0.8125rem' }}
          onClick={handleRemove}
          aria-label={`Remove ${product?.name}`}
        >
          Remove
        </button>
      </div>
    </div>
  )
}
