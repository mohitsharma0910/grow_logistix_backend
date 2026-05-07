const generateTrackingNumber = () => {
  const timestamp = Date.now();
  const random    = Math.random().toString(36).substring(2, 7).toUpperCase();
  return `GLX-${timestamp}-${random}`;
};

module.exports = { generateTrackingNumber };
