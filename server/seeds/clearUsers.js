/**
 * clearUsers.js
 * Run: npm run clear:users
 * Removes all non-admin user accounts along with their carts, orders, and reviews,
 * and resets product review stats. Keeps admin accounts, products, and coupons intact.
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const dns = require('dns');
const mongoose = require('mongoose');
const User = require('../models/User');
const Cart = require('../models/Cart');
const Order = require('../models/Order');
const Review = require('../models/Review');
const Product = require('../models/Product');

try {
  dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1']);
} catch (e) {}

const clearUsers = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('✅ Connected to MongoDB');

    const nonAdminUsers = await User.find({ role: { $ne: 'admin' } }, '_id email');
    const userIds = nonAdminUsers.map((u) => u._id);

    if (userIds.length === 0) {
      console.log('ℹ️  No non-admin user accounts found to clear.');
    } else {
      const deletedCarts = await Cart.deleteMany({ user: { $in: userIds } });
      const deletedOrders = await Order.deleteMany({ user: { $in: userIds } });
      const deletedReviews = await Review.deleteMany({ user: { $in: userIds } });
      const deletedUsers = await User.deleteMany({ _id: { $in: userIds } });

      // Reset product ratings/numReviews if reviews were removed
      await Product.updateMany({}, { $set: { ratings: 0, numReviews: 0 } });

      console.log(`🧹 Cleared ${deletedUsers.deletedCount} user(s)`);
      console.log(`   - Carts deleted: ${deletedCarts.deletedCount}`);
      console.log(`   - Orders deleted: ${deletedOrders.deletedCount}`);
      console.log(`   - Reviews deleted: ${deletedReviews.deletedCount}`);
    }

    const remainingAdmins = await User.countDocuments({ role: 'admin' });
    console.log(`🛡️  Admin account(s) preserved: ${remainingAdmins}`);
    process.exit(0);
  } catch (error) {
    console.error('❌ Error clearing user data:', error.message);
    process.exit(1);
  }
};

clearUsers();
