const mongoose = require('mongoose');

const createHttpError = (status, message) => {
  const err = new Error(message);
  err.status = status;
  return err;
};

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(String(id || ''));

const assertValidObjectId = (id, label = 'ID') => {
  if (!isValidObjectId(id)) {
    throw createHttpError(400, `Invalid ${label}`);
  }
};

const isValidEmail = (email) =>
  typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

const escapeHtml = (str = '') =>
  String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const stripCrlf = (str = '') => String(str).replace(/[\r\n]+/g, ' ').trim();

const formatServerError = (res, error, fallbackMessage = 'Server error') => {
  let status = error?.status || 500;
  let message = error?.message || fallbackMessage;

  if (error?.name === 'CastError' || error?.name === 'ValidationError' || error?.type === 'entity.parse.failed') {
    status = 400;
  } else if (error?.code === 11000) {
    status = 409;
    message = 'Duplicate record already exists';
  }

  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);

  if (status >= 500) {
    console.error('Server Error:', error?.stack || error?.message || error);
    return res.status(status).json({
      message: error?.status ? error.message : fallbackMessage,
      ...(isProd ? {} : { error: error?.message }),
    });
  }

  return res.status(status).json({ message });
};

module.exports = {
  createHttpError,
  isValidObjectId,
  assertValidObjectId,
  isValidEmail,
  escapeHtml,
  stripCrlf,
  formatServerError,
};
