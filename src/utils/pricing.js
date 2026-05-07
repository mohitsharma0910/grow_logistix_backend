const RATES = {
  baseRate: 50,      // flat base charge (INR)
  perKgRate: 20,     // per kg charge (INR)
  taxRate: 18,       // GST percentage
};

// Promo codes — move to DB later for dynamic pricing
const PROMO_CODES = {
  FIRST10: { type: 'percent', value: 10, description: '10% off for first booking' },
  FLAT50:  { type: 'flat',    value: 50, description: 'Flat ₹50 off'              },
  GROW20:  { type: 'percent', value: 20, description: '20% off with GROW20'       },
};

const calculatePrice = ({ weight, promoCode }) => {
  const baseRate     = RATES.baseRate;
  const perKgCharge  = parseFloat((weight * RATES.perKgRate).toFixed(2));
  const subtotal     = baseRate + perKgCharge;

  let promoDiscount = 0;
  let appliedPromo  = null;

  if (promoCode) {
    const promo = PROMO_CODES[promoCode.toUpperCase()];
    if (promo) {
      appliedPromo  = promoCode.toUpperCase();
      promoDiscount = promo.type === 'percent'
        ? parseFloat(((subtotal * promo.value) / 100).toFixed(2))
        : parseFloat(Math.min(promo.value, subtotal).toFixed(2));
    }
  }

  const afterDiscount = subtotal - promoDiscount;
  const taxAmount     = parseFloat(((afterDiscount * RATES.taxRate) / 100).toFixed(2));
  const totalAmount   = parseFloat((afterDiscount + taxAmount).toFixed(2));

  return {
    baseRate,
    perKgCharge,
    taxRate:      RATES.taxRate,
    taxAmount,
    promoCode:    appliedPromo,
    promoDiscount,
    totalAmount,
  };
};

const validatePromoCode = (code) => !!PROMO_CODES[code?.toUpperCase()];

module.exports = { calculatePrice, validatePromoCode, PROMO_CODES };
