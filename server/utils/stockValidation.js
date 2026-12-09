/**
 * Parse and validate a requested quantity as a positive integer.
 * @param {unknown} rawQuantity
 * @returns {number|null}
 */
const parsePositiveInt = (rawQuantity) => {
  const num = Number(rawQuantity);
  if (!Number.isInteger(num) || num < 1) return null;
  return num;
};

/**
 * Format a customer-facing stock error message without revealing exact stock counts > 1.
 * @param {string} productName
 * @param {string} variantWeight
 * @param {number} availableStock
 * @returns {string}
 */
const formatStockErrorMessage = (productName, variantWeight, availableStock) => {
  const label = `${productName} (${variantWeight})`;
  if (availableStock < 1) {
    return `${label} is out of stock`;
  }
  if (availableStock === 1) {
    return `Only 1 left in stock for ${label}`;
  }
  return `Requested quantity exceeds available stock for ${label}`;
};

module.exports = { parsePositiveInt, formatStockErrorMessage };
