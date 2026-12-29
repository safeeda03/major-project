const express = require('express');
const router = express.Router();
const { authenticate, requireRoles } = require('../middleware/auth');
const { assessMeasurement, getBeneficiaryRisk, getRiskSummary } = require('../controllers/aiController');

router.use(authenticate);

router.post('/assess', requireRoles('worker', 'supervisor'), assessMeasurement);
router.get('/summary', requireRoles('worker', 'supervisor'), getRiskSummary);
router.get('/risk/:beneficiaryId', getBeneficiaryRisk);

module.exports = router;
