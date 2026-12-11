const User = require('../models/User');
const { assertValidObjectId, formatServerError } = require('../utils/validation');

const REQUIRED_ADDRESS_FIELDS = ['fullName', 'phone', 'doorNo', 'street', 'city', 'state', 'pincode'];

// ─── GET /api/user/profile ────────────────────────────────────────────────────
const getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password').lean();
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(user);
  } catch (error) {
    formatServerError(res, error);
  }
};

// ─── PUT /api/user/profile ────────────────────────────────────────────────────
const updateProfile = async (req, res) => {
  try {
    const { firstName, lastName, phone } = req.body;
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    if (firstName !== undefined) {
      if (!String(firstName).trim()) return res.status(400).json({ message: 'First name cannot be empty' });
      user.firstName = String(firstName).trim();
    }
    if (lastName !== undefined) user.lastName = String(lastName).trim();
    if (phone !== undefined)    user.phone = String(phone).trim();

    await user.save();
    const updated = user.toObject();
    delete updated.password;
    res.json({ message: 'Profile updated', user: updated });
  } catch (error) {
    formatServerError(res, error);
  }
};

// ─── GET /api/user/addresses ──────────────────────────────────────────────────
const getAddresses = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('addresses').lean();
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(user.addresses || []);
  } catch (error) {
    formatServerError(res, error);
  }
};

// ─── POST /api/user/addresses ─────────────────────────────────────────────────
const addAddress = async (req, res) => {
  try {
    const { fullName, phone, doorNo, street, area, city, state, pincode, isDefault } = req.body;
    const missing = REQUIRED_ADDRESS_FIELDS.filter((f) => !req.body[f] || !String(req.body[f]).trim());
    if (missing.length > 0) {
      return res.status(400).json({ message: `Missing required address fields: ${missing.join(', ')}` });
    }

    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    // If new address is default, unset all others
    if (isDefault) {
      user.addresses.forEach((addr) => { addr.isDefault = false; });
    }

    user.addresses.push({
      fullName: String(fullName).trim(),
      phone: String(phone).trim(),
      doorNo: String(doorNo).trim(),
      street: String(street).trim(),
      area: area ? String(area).trim() : '',
      city: String(city).trim(),
      state: String(state).trim(),
      pincode: String(pincode).trim(),
      isDefault: !!isDefault,
    });
    await user.save();
    res.status(201).json({ message: 'Address added', addresses: user.addresses });
  } catch (error) {
    formatServerError(res, error);
  }
};

// ─── PUT /api/user/addresses/:addressId ───────────────────────────────────────
const updateAddress = async (req, res) => {
  try {
    assertValidObjectId(req.params.addressId, 'address ID');
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const addr = user.addresses.id(req.params.addressId);
    if (!addr) return res.status(404).json({ message: 'Address not found' });

    const { fullName, phone, doorNo, street, area, city, state, pincode, isDefault } = req.body;

    if (isDefault) {
      user.addresses.forEach((a) => { a.isDefault = false; });
    }

    if (fullName !== undefined) addr.fullName = String(fullName).trim();
    if (phone !== undefined)    addr.phone = String(phone).trim();
    if (doorNo !== undefined)   addr.doorNo = String(doorNo).trim();
    if (street !== undefined)   addr.street = String(street).trim();
    if (area !== undefined)     addr.area = String(area).trim();
    if (city !== undefined)     addr.city = String(city).trim();
    if (state !== undefined)    addr.state = String(state).trim();
    if (pincode !== undefined)  addr.pincode = String(pincode).trim();
    if (isDefault !== undefined) addr.isDefault = !!isDefault;

    await user.save();
    res.json({ message: 'Address updated', addresses: user.addresses });
  } catch (error) {
    formatServerError(res, error);
  }
};

// ─── DELETE /api/user/addresses/:addressId ────────────────────────────────────
const deleteAddress = async (req, res) => {
  try {
    assertValidObjectId(req.params.addressId, 'address ID');
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const addr = user.addresses.id(req.params.addressId);
    if (!addr) return res.status(404).json({ message: 'Address not found' });

    addr.deleteOne();
    await user.save();
    res.json({ message: 'Address removed', addresses: user.addresses });
  } catch (error) {
    formatServerError(res, error);
  }
};

// ─── PATCH /api/user/addresses/:addressId/default ─────────────────────────────
const setDefaultAddress = async (req, res) => {
  try {
    assertValidObjectId(req.params.addressId, 'address ID');
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const target = user.addresses.id(req.params.addressId);
    if (!target) return res.status(404).json({ message: 'Address not found' });

    user.addresses.forEach((a) => {
      a.isDefault = a._id.toString() === req.params.addressId;
    });
    await user.save();
    res.json({ message: 'Default address updated', addresses: user.addresses });
  } catch (error) {
    formatServerError(res, error);
  }
};

module.exports = { getProfile, updateProfile, getAddresses, addAddress, updateAddress, deleteAddress, setDefaultAddress };
