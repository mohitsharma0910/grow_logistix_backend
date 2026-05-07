const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../utils/prisma');
const { success, error } = require('../utils/response');

const SALT_ROUNDS = 10;

const generateToken = (payload) => {
  return jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
};

const sanitizeUser = (user) => {
  const { password, ...rest } = user;
  return rest;
};

// POST /api/auth/register
const register = async (req, res) => {
  try {
    const { name, username, mobile, password } = req.body;

    // Check uniqueness
    const existing = await prisma.user.findFirst({
      where: {
        OR: [
          username ? { username } : undefined,
          mobile ? { mobile } : undefined,
        ].filter(Boolean),
      },
    });

    if (existing) {
      const field = existing.username === username ? 'Username' : 'Mobile number';
      return error(res, `${field} is already registered`, 409);
    }

    const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);

    const user = await prisma.user.create({
      data: {
        name: name.trim(),
        username: username ? username.trim().toLowerCase() : null,
        mobile: mobile ? mobile.trim() : null,
        password: hashedPassword,
      },
    });

    const token = generateToken({ id: user.id, role: user.role });

    return success(
      res,
      { token, user: sanitizeUser(user) },
      'Registration successful',
      201
    );
  } catch (err) {
    // P2002 = unique constraint — DB-level safety net (race condition or missed findFirst)
    if (err.code === 'P2002') {
      const field = err.meta?.target?.includes('username') ? 'Username' : 'Mobile number';
      return error(res, `${field} is already registered`, 409);
    }
    console.error('[register]', err);
    return error(res, 'Registration failed. Please try again.');
  }
};

// POST /api/auth/login
const login = async (req, res) => {
  try {
    const { identifier, password } = req.body;

    const trimmed = identifier.trim().toLowerCase();
    const isMobile = /^\d{10}$/.test(identifier.trim());

    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { username: trimmed },
          { mobile: identifier.trim() },
        ],
        isActive: true,
      },
    });

    if (!user) {
      return error(res, 'Invalid credentials', 401);
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return error(res, 'Invalid credentials', 401);
    }

    const token = generateToken({ id: user.id, role: user.role });

    return success(res, { token, user: sanitizeUser(user) }, 'Login successful');
  } catch (err) {
    console.error('[login]', err);
    return error(res, 'Login failed. Please try again.');
  }
};

module.exports = { register, login };
