/**
 * Determine customer-facing stock badge status and label.
 * Exact stock counts > 1 are hidden from customers; only "Only 1 left" and "Out of Stock" are shown.
 * @param {object|null} variant
 * @param {string} [inStockLabel]
 */
export function getStockBadge(variant, inStockLabel = 'In Stock') {
  const stock = variant?.stock ?? 0
  if (!variant || stock < 1) {
    return {
      statusClass: 'out-of-stock',
      label: 'Out of Stock',
      isOutOfStock: true,
      isOnlyOneLeft: false,
    }
  }
  if (stock === 1) {
    return {
      statusClass: 'low-stock',
      label: 'Only 1 left',
      isOutOfStock: false,
      isOnlyOneLeft: true,
    }
  }
  return {
    statusClass: 'in-stock',
    label: inStockLabel,
    isOutOfStock: false,
    isOnlyOneLeft: false,
  }
}

/**
 * Inspect a cart item against live product variant stock.
 * Returns null if the requested quantity can be fulfilled, or an issue descriptor for Cart/Payment UI.
 * @param {object} item
 */
export function getCartItemStockIssue(item) {
  const name = item?.product?.name || 'Product'
  const variant = item?.product?.variants?.find((v) => v.weight === item.variantWeight)

  if (!item?.product || !variant) {
    return {
      type: 'unavailable',
      availableStock: 0,
      message: `${name} (${item.variantWeight}) is no longer available.`,
    }
  }

  const available = variant.stock ?? 0
  if (available < 1) {
    return {
      type: 'out_of_stock',
      availableStock: 0,
      message: `${name} (${item.variantWeight}) is currently out of stock.`,
    }
  }

  if (item.quantity > available) {
    return {
      type: 'exceeds_stock',
      availableStock: available,
      message:
        available === 1
          ? `Only 1 left in stock for ${name} (${item.variantWeight}), but you selected ${item.quantity}.`
          : `You selected ${item.quantity} of ${name} (${item.variantWeight}), which exceeds available stock.`,
    }
  }

  return null
}
