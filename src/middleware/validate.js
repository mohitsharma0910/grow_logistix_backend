const { error } = require('../utils/response');

const MOBILE_REGEX = /^[6-9]\d{9}$/;

const validateLogin = (req, res, next) => {
  const { identifier, password } = req.body;

  const errors = [];

  if (!identifier || !identifier.trim()) {
    errors.push('Username or mobile number is required');
  }

  if (!password || !password.trim()) {
    errors.push('Password is required');
  } else if (password.length < 6) {
    errors.push('Password must be at least 6 characters');
  }

  if (errors.length > 0) {
    return error(res, 'Validation failed', 422, errors);
  }

  next();
};

const validateRegister = (req, res, next) => {
  const { name, username, mobile, password } = req.body;

  const errors = [];

  if (!name || !name.trim()) {
    errors.push('Name is required');
  }

  if (!username && !mobile) {
    errors.push('Either username or mobile number is required');
  }

  if (mobile && !MOBILE_REGEX.test(mobile)) {
    errors.push('Invalid mobile number (must be 10 digits starting with 6-9)');
  }

  if (!password || !password.trim()) {
    errors.push('Password is required');
  } else if (password.length < 6) {
    errors.push('Password must be at least 6 characters');
  }

  if (errors.length > 0) {
    return error(res, 'Validation failed', 422, errors);
  }

  next();
};

module.exports = { validateLogin, validateRegister };
