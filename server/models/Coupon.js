const mongoose = require('mongoose');

const couponSchema = new mongoose.Schema(
  {
    code:          { type: String, required: true, unique: true, uppercase: true, trim: true },
    discountType:  { type: String, enum: ['percent', 'flat'], required: true },
    discountValue: { type: Number, required: true, min: 0 },
    minOrderValue: { type: Number, default: 0 },
    expiryDate:    { type: Date, required: true },
    firstOrderOnly:{ type: Boolean, default: false },
    isActive:      { type: Boolean, default: true },
  },
  { timestamps: true }
);

couponSchema.index({ isActive: 1, firstOrderOnly: 1, expiryDate: 1 });

module.exports = mongoose.model('Coupon', couponSchema);
