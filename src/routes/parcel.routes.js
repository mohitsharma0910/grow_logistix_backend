const { Router } = require('express');
const { authenticate } = require('../middleware/auth');
const {
  createParcel,
  getAllParcels,
  getParcelByTracking,
  updateParcel,
  updateStatus,
  deleteParcel,
} = require('../controllers/parcel.controller');

const router = Router();

// All routes require authentication
router.use(authenticate);

router.post('/',                         createParcel);
router.get('/',                          getAllParcels);
router.get('/:trackingNumber',           getParcelByTracking);
router.put('/:id',                       updateParcel);
router.patch('/:id/status',              updateStatus);
router.delete('/:id',                    deleteParcel);

module.exports = router;
