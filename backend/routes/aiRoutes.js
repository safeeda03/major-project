const express = require('express');
const router = express.Router();
const { authenticate, requireRoles } = require('../middleware/auth');
const { assessMeasurement, getBeneficiaryRisk, getRiskSummary } = require('../controllers/aiController');

router.use(authenticate);

router.get('/dashboard', async (req, res) => {
  try {
    res.json(await require('../services/dashboardService')(req.user));
  } catch (error) {
    res.status(500).json({ message: 'Could not load dashboard records.' });
  }
});

router.post('/assess', requireRoles('worker', 'supervisor'), assessMeasurement);
router.get('/summary', requireRoles('worker', 'supervisor'), getRiskSummary);
router.get('/growth-demo', requireRoles('supervisor'), (req, res) => {
  res.json(require('../services/growthForecast').forecastDemo());
});
router.get('/risk/:beneficiaryId', getBeneficiaryRisk);

module.exports = router;
