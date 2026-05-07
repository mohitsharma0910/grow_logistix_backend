const express = require('express');
const cors = require('cors');
require('dotenv').config();

const authRoutes   = require('./routes/auth.routes');
const parcelRoutes = require('./routes/parcel.routes');
const { error } = require('./utils/response');

const app = express();

app.use(cors());
app.use(express.json());

// Health check
app.get('/', (req, res) => {
  res.json({ success: true, message: 'grow-logistix-backend is running' });
});

// API routes
app.use('/api/auth',    authRoutes);
app.use('/api/parcels', parcelRoutes);

// 404 handler
app.use((req, res) => {
  return error(res, `Route ${req.method} ${req.originalUrl} not found`, 404);
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('[unhandled]', err);
  return error(res, 'Internal server error', 500);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT} [${process.env.NODE_ENV || 'development'}]`);
});
