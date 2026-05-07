const prisma = require('../utils/prisma');
const { success, error } = require('../utils/response');
const { calculatePrice, validatePromoCode } = require('../utils/pricing');
const { generateTrackingNumber } = require('../utils/tracking');

// Valid status transitions — enforces business rules
const STATUS_TRANSITIONS = {
  PENDING:          ['PICKED_UP', 'CANCELLED'],
  PICKED_UP:        ['IN_TRANSIT', 'CANCELLED'],
  IN_TRANSIT:       ['OUT_FOR_DELIVERY', 'CANCELLED'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'CANCELLED'],
  DELIVERED:        [],
  CANCELLED:        [],
};

const parcelSelect = {
  id: true, trackingNumber: true,
  receiverName: true, receiverMobile: true, receiverAddress: true,
  pickupAddress: true, deliveryAddress: true,
  weight: true, length: true, width: true, height: true, description: true,
  baseRate: true, perKgCharge: true, taxRate: true, taxAmount: true,
  promoCode: true, promoDiscount: true, totalAmount: true,
  status: true, isDeleted: true, deletedAt: true,
  createdAt: true, updatedAt: true,
  sender: { select: { id: true, name: true, username: true, mobile: true } },
  statusHistory: { orderBy: { createdAt: 'asc' } },
};

// POST /api/parcels
const createParcel = async (req, res) => {
  try {
    const {
      receiverName, receiverMobile, receiverAddress,
      pickupAddress, deliveryAddress,
      weight, length, width, height,
      description, promoCode,
    } = req.body;

    if (!receiverName || !receiverMobile || !receiverAddress || !pickupAddress || !deliveryAddress || !weight) {
      return error(res, 'Validation failed', 422, [
        'receiverName, receiverMobile, receiverAddress, pickupAddress, deliveryAddress, weight are required',
      ]);
    }

    if (isNaN(weight) || weight <= 0) {
      return error(res, 'Weight must be a positive number', 422);
    }

    if (promoCode && !validatePromoCode(promoCode)) {
      return error(res, `Invalid promo code: ${promoCode}`, 400);
    }

    const pricing = calculatePrice({ weight: parseFloat(weight), promoCode });
    const trackingNumber = generateTrackingNumber();

    const parcel = await prisma.parcel.create({
      data: {
        trackingNumber,
        senderId:       req.user.id,
        receiverName:   receiverName.trim(),
        receiverMobile: receiverMobile.trim(),
        receiverAddress: receiverAddress.trim(),
        pickupAddress:  pickupAddress.trim(),
        deliveryAddress: deliveryAddress.trim(),
        weight:         parseFloat(weight),
        length:         length ? parseFloat(length) : null,
        width:          width  ? parseFloat(width)  : null,
        height:         height ? parseFloat(height) : null,
        description:    description?.trim() || null,
        ...pricing,
        statusHistory: {
          create: {
            status:    'PENDING',
            changedBy: req.user.id,
            note:      'Parcel booking created',
          },
        },
      },
      select: parcelSelect,
    });

    return success(res, parcel, 'Parcel booked successfully', 201);
  } catch (err) {
    console.error('[createParcel]', err);
    return error(res, 'Failed to create parcel booking');
  }
};

// GET /api/parcels
const getAllParcels = async (req, res) => {
  try {
    const { status, page = 1, limit = 10, search } = req.query;

    const pageNum  = parseInt(page);
    const limitNum = parseInt(limit);
    const skip     = (pageNum - 1) * limitNum;

    const where = {
      isDeleted: false,
      ...(status && { status }),
      ...(search && {
        OR: [
          { trackingNumber:  { contains: search, mode: 'insensitive' } },
          { receiverName:    { contains: search, mode: 'insensitive' } },
          { receiverMobile:  { contains: search } },
        ],
      }),
    };

    const [parcels, total] = await Promise.all([
      prisma.parcel.findMany({
        where,
        select:  parcelSelect,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limitNum,
      }),
      prisma.parcel.count({ where }),
    ]);

    return success(res, {   
      parcels,
      pagination: {
        total,
        page:       pageNum,
        limit:      limitNum,
        totalPages: Math.ceil(total / limitNum),
      }, 
    });
  } catch (err) {
    console.error('[getAllParcels]', err);
    return error(res, 'Failed to fetch parcels');
  }
};

// GET /api/parcels/:trackingNumber
const getParcelByTracking = async (req, res) => {
  try {
    const parcel = await prisma.parcel.findFirst({
      where:  { trackingNumber: req.params.trackingNumber, isDeleted: false },
      select: parcelSelect,
    });

    if (!parcel) return error(res, 'Parcel not found', 404);

    return success(res, parcel);
  } catch (err) {
    console.error('[getParcelByTracking]', err);
    return error(res, 'Failed to fetch parcel');
  }
};

// PUT /api/parcels/:id
const updateParcel = async (req, res) => {
  try {
    const { id } = req.params;
    const { receiverName, receiverMobile, receiverAddress, pickupAddress, deliveryAddress, description } = req.body || {};

    const existing = await prisma.parcel.findFirst({ where: { id, isDeleted: false } });
    if (!existing) return error(res, 'Parcel not found', 404);

    if (!['PENDING'].includes(existing.status)) {
      return error(res, `Cannot edit a parcel with status: ${existing.status}`, 400);
    } 

    const parcel = await prisma.parcel.update({ 
      where: { id },
      data: {  
        ...(receiverName    && { receiverName:    receiverName.trim()    }),
        ...(receiverMobile  && { receiverMobile:  receiverMobile.trim()  }),
        ...(receiverAddress && { receiverAddress: receiverAddress.trim() }),
        ...(pickupAddress   && { pickupAddress:   pickupAddress.trim()   }),
        ...(deliveryAddress && { deliveryAddress: deliveryAddress.trim() }),
        ...(description !== undefined && { description: description?.trim() || null }),
      },
      select: parcelSelect,
    });

    return success(res, parcel, 'Parcel updated successfully');
  } catch (err) {
    console.error('[updateParcel]', err);
    return error(res, 'Failed to update parcel');
  }
};

// PATCH /api/parcels/:id/status
const updateStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, note } = req.body;

    if (!status) return error(res, 'Status is required', 422);

    const existing = await prisma.parcel.findFirst({ where: { id, isDeleted: false } });
    if (!existing) return error(res, 'Parcel not found', 404);

    const allowed = STATUS_TRANSITIONS[existing.status];
    if (!allowed.includes(status)) {
      return error(
        res,
        `Cannot move from ${existing.status} → ${status}. Allowed: [${allowed.join(', ') || 'none'}]`,
        400
      );
    } 

    const parcel = await prisma.parcel.update({ 
      where: { id },
      data: {
        status,
        statusHistory: { 
          create: { status, changedBy: req.user.id, note: note?.trim() || null },
        },
      },
      select: parcelSelect,
    });

    return success(res, parcel, `Status updated to ${status}`);
  } catch (err) {
    console.error('[updateStatus]', err);
    return error(res, 'Failed to update parcel status');
  } 
};

// DELETE /api/parcels/:id  (soft delete)
const deleteParcel = async (req, res) => {
  try {
    const { id } = req.params;

    const existing = await prisma.parcel.findFirst({ where: { id, isDeleted: false } });
    if (!existing) return error(res, 'Parcel not found', 404);

    if (existing.status === 'DELIVERED') {
      return error(res, 'Delivered parcels cannot be deleted', 400);
    }

    await prisma.parcel.update({
      where: { id },
      data: {
        isDeleted: true,
        deletedAt: new Date(),
        status:    'CANCELLED',
        statusHistory: {
          create: { status: 'CANCELLED', changedBy: req.user.id, note: 'Parcel deleted by user' },
        },
      },
    });

    return success(res, null, 'Parcel cancelled and removed successfully');
  } catch (err) {
    console.error('[deleteParcel]', err);
    return error(res, 'Failed to delete parcel');
  }
};

module.exports = { createParcel, getAllParcels, getParcelByTracking, updateParcel, updateStatus, deleteParcel };
