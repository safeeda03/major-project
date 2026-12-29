const express = require('express');
const router = express.Router();
const { authenticate, requireRoles } = require('../middleware/auth');
const {
  getAllMaternalRecords,
  getMaternalRecordsByBeneficiary,
  createMaternalRecord,
  updateMaternalRecord,
  deleteMaternalRecord,
} = require('../controllers/maternalController');

router.use(authenticate, requireRoles('worker', 'supervisor'));

router.get('/', getAllMaternalRecords);
router.get('/beneficiary/:beneficiaryId', getMaternalRecordsByBeneficiary);
router.post('/', requireRoles('worker'), createMaternalRecord);
router.put('/:id', requireRoles('worker', 'supervisor'), updateMaternalRecord);
router.delete('/:id', requireRoles('worker', 'supervisor'), deleteMaternalRecord);

module.exports = router;
