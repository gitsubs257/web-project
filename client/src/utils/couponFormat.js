export const DEFAULT_FIRST_ORDER_COUPON = {
  code: 'FIRST_ORDER',
  discountType: 'flat',
  discountValue: 50,
  minOrderValue: 300,
  firstOrderOnly: true,
}

/** Format coupon discount phrase, e.g. "Flat ₹50 OFF" or "15% OFF". */
export function formatCouponDiscountText(coupon) {
  if (!coupon) return ''
  return coupon.discountType === 'flat'
    ? `Flat ₹${coupon.discountValue} OFF`
    : `${coupon.discountValue}% OFF`
}

/** Format minimum order phrase, e.g. "on ₹300+" or "on orders ₹300 and above". */
export function formatCouponMinOrderText(coupon, longForm = false) {
  if (!coupon || !coupon.minOrderValue || coupon.minOrderValue <= 0) return ''
  return longForm
    ? ` on orders ₹${coupon.minOrderValue} & above`
    : ` on ₹${coupon.minOrderValue}+`
}
